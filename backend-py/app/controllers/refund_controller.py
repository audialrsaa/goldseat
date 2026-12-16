import re
from datetime import datetime, timezone
from decimal import Decimal

from flask import request, jsonify, current_app
from flask_jwt_extended import get_jwt, jwt_required
from midtransclient import JSONDecodeError as MidtransJSONDecodeError
from midtransclient import MidtransAPIError
from requests.exceptions import ConnectionError as RequestsConnectionError
from requests.exceptions import Timeout as RequestsTimeout
from sqlalchemy import or_

from app.extensions import db

from app.models.refund import Refund
from app.models.order import Order
from app.models.payment import Payment
from app.models.ticket import Ticket
from app.models.order_item import OrderItem
from app.models.ticket_category import TicketCategory
from app.models.checkin import Checkin

from app.utils.auth import get_current_user_id

from app.services.payment_service import (
    MidtransConfigurationError,
    refund_transaction,
    should_simulate_refund,
)
from app.services.notification_service import (
    notify_refund_processed,
    safe_notify,
)


MIDTRANS_REFUND_PAYMENT_METHODS = frozenset({
    "credit_card",
    "ewallet",
    "qris",
    "dana",
    "ovo",
    "kredivo",
    "akulaku",
})


def _safe_provider_code(value):
    if value is None:
        return None

    text = str(value).strip()
    if len(text) > 40 or not re.fullmatch(r"[A-Za-z0-9._-]+", text):
        return None
    return text


def _midtrans_diagnostics(error):
    response = getattr(error, "api_response_dict", None)
    if not isinstance(response, dict):
        response = {}

    http_status = getattr(error, "http_status_code", None)
    if http_status is None:
        http_response = getattr(error, "response", None)
        http_status = getattr(http_response, "status_code", None)
    try:
        http_status = int(http_status) if http_status is not None else None
    except (TypeError, ValueError):
        http_status = None

    provider_code = _safe_provider_code(
        response.get("error_code")
        or response.get("code")
        or response.get("status_code")
    )

    if isinstance(error, MidtransConfigurationError):
        category = "configuration_error"
        ambiguous = False
    elif isinstance(error, MidtransAPIError):
        category = "provider_rejected"
        api_status = response.get("status_code")
        try:
            api_status = int(api_status) if api_status is not None else None
        except (TypeError, ValueError):
            api_status = None
        ambiguous = (
            (api_status is None and http_status is None)
            or (api_status is not None and api_status >= 500)
            or (http_status is not None and http_status >= 500)
        )
    elif isinstance(error, RequestsTimeout):
        category = "timeout"
        ambiguous = True
    elif isinstance(error, RequestsConnectionError):
        category = "connection_error"
        ambiguous = True
    elif isinstance(error, MidtransJSONDecodeError):
        category = "invalid_provider_response"
        ambiguous = True
    else:
        category = "unexpected_error"
        ambiguous = True

    return category, http_status, provider_code, ambiguous


def _record_refund_reconciliation(payment_id, refund_id, reason):
    db.session.rollback()
    try:
        payment = db.session.get(Payment, payment_id)
        if payment is None:
            current_app.logger.error(
                "Could not record refund reconciliation marker: payment missing; refund_id=%s",
                refund_id,
            )
            return False

        raw_response = payment.raw_response
        if not isinstance(raw_response, dict):
            raw_response = {}
        markers = raw_response.get("refund_reconciliation")
        if not isinstance(markers, dict):
            markers = {}

        markers = dict(markers)
        markers[str(refund_id)] = {
            "status": "required",
            "reason": reason,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
        payment.raw_response = {
            **raw_response,
            "refund_reconciliation": markers,
        }
        db.session.commit()
        return True
    except Exception as error:
        db.session.rollback()
        current_app.logger.error(
            "Could not persist refund reconciliation marker; refund_id=%s category=%s",
            refund_id,
            type(error).__name__,
        )
        return False


def _refund_needs_reconciliation(payment, refund_id):
    raw_response = payment.raw_response
    if not isinstance(raw_response, dict):
        return False
    markers = raw_response.get("refund_reconciliation")
    return (
        isinstance(markers, dict)
        and isinstance(markers.get(str(refund_id)), dict)
        and markers[str(refund_id)].get("status") == "required"
    )


def _simulated_refund_ids(refunds):
    payment_ids = sorted({
        refund.payment_id
        for refund in refunds
        if refund.payment_id is not None
    })
    if not payment_ids:
        return set()

    simulated_ids = set()
    payments = Payment.query.filter(Payment.id.in_(payment_ids)).all()
    for payment in payments:
        raw_response = payment.raw_response
        if not isinstance(raw_response, dict):
            continue
        simulations = raw_response.get("refund_simulations")
        if not isinstance(simulations, list):
            continue
        for event in simulations:
            if (
                isinstance(event, dict)
                and event.get("is_simulated") is True
                and event.get("refund_id") is not None
            ):
                simulated_ids.add(str(event["refund_id"]))
    return simulated_ids


# =========================================================
# CREATE REFUND REQUEST
# =========================================================

@jwt_required()
def create_refund():

    data = request.get_json() or {}

    order_id = data.get("order_id")
    payment_id = data.get("payment_id")
    reason = data.get("reason")
    amount = data.get("amount")
    refund_method = data.get("refund_method")

    # =====================================================
    # USER DARI JWT
    # =====================================================

    requested_by = get_current_user_id()

    # =====================================================
    # VALIDASI
    # =====================================================

    if not order_id:

        return jsonify({
            "status": "error",
            "message": "Order ID wajib diisi"
        }), 400

    if not isinstance(reason, str) or not reason.strip():

        return jsonify({
            "status": "error",
            "message": "Alasan refund wajib diisi"
        }), 400
    if len(reason) > 255:
        return jsonify({
            "status": "error",
            "message": "Alasan refund maksimal 255 karakter",
        }), 400

    if amount is None:

        return jsonify({
            "status": "error",
            "message": "Amount refund wajib diisi"
        }), 400

    if not refund_method:

        return jsonify({
            "status": "error",
            "message": "Refund method wajib diisi"
        }), 400

    # =====================================================
    # VALIDASI REFUND METHOD
    # =====================================================

    allowed_methods = [
        "original_payment",
        "bank_transfer",
        "wallet_credit"
    ]

    if refund_method not in allowed_methods:

        return jsonify({
            "status": "error",
            "message": "Refund method tidak valid",
            "allowed": allowed_methods
        }), 400

    # =====================================================
    # VALIDASI AMOUNT
    # =====================================================

    try:

        amount = Decimal(str(amount))

    except Exception:

        return jsonify({
            "status": "error",
            "message": "Amount harus berupa angka"
        }), 400

    if amount <= 0:

        return jsonify({
            "status": "error",
            "message": "Amount refund harus lebih dari 0"
        }), 400

    # =====================================================
    # CARI ORDER
    # =====================================================

    try:
        order_id = int(order_id)
        if payment_id is not None:
            payment_id = int(payment_id)
    except (TypeError, ValueError):
        return jsonify({
            "status": "error",
            "message": "Order atau Payment ID tidak valid",
        }), 400

    order = (
        Order.query
        .filter_by(id=order_id)
        .with_for_update()
        .first()
    )

    if not order:

        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    # =====================================================
    # CEK PEMILIK ORDER
    # =====================================================

    if order.user_id != requested_by:

        return jsonify({
            "status": "error",
            "message": "Anda bukan pemilik order ini"
        }), 403

    # =====================================================
    # CEK STATUS ORDER
    # =====================================================

    successful_payments = (
        Payment.query
        .filter_by(
            order_id=order.id,
            provider="midtrans",
            status="success",
        )
        .order_by(Payment.id.asc())
        .with_for_update()
        .all()
    )
    if payment_id is not None:
        payment = next(
            (item for item in successful_payments if item.id == payment_id),
            None,
        )
        if payment is None:
            return jsonify({
                "status": "error",
                "message": "Payment tidak berhasil atau bukan milik order ini",
            }), 404
    elif len(successful_payments) == 1:
        payment = successful_payments[0]
    elif len(successful_payments) > 1:
        return jsonify({
            "status": "error",
            "message": "Order memiliki beberapa Payment sukses; payment_id wajib dipilih",
            "payment_ids": [item.id for item in successful_payments],
        }), 409
    else:
        payment = None

    is_late_payment = bool(
        payment and payment.late_settlement_at is not None
    )
    if order.status not in ("paid", "partially_refunded") and not is_late_payment:

        return jsonify({
            "status": "error",
            "message": "Order belum dapat direfund",
            "order_status": order.status
        }), 400

    if is_late_payment and refund_method != "original_payment":
        return jsonify({
            "status": "error",
            "message": (
                "Settlement terlambat hanya dapat direkonsiliasi "
                "melalui payment asli"
            ),
        }), 400

    if not payment:
        return jsonify({
            "status": "error",
            "message": "Payment Midtrans sukses tidak ditemukan",
        }), 404
    if payment.paid_at is None or not payment.transaction_id:
        return jsonify({
            "status": "error",
            "message": "Payment belum memiliki transaksi sukses yang dapat direfund",
        }), 409

    refundable_total = Decimal(str(payment.amount))
    if amount != amount.to_integral_value():
        return jsonify({
            "status": "error",
            "message": "Nominal refund harus dalam rupiah bulat",
        }), 400

    if amount > refundable_total:

        return jsonify({
            "status": "error",
            "message": "Amount refund melebihi nominal payment",
            "order_total": float(refundable_total)
        }), 400

    # =====================================================
    # CEK REFUND YANG MASIH AKTIF
    # =====================================================

    existing_refund = Refund.query.filter(
        Refund.order_id == order.id,
        or_(
            Refund.payment_id == payment.id,
            Refund.payment_id.is_(None),
        ),
        Refund.status.in_([
            "requested",
            "approved"
        ])
    ).with_for_update().first()

    if existing_refund:

        return jsonify({
            "status": "error",
            "message": "Order sudah memiliki refund yang sedang diproses",
            "refund": existing_refund.to_dict()
        }), 400

    # =====================================================
    # HITUNG TOTAL REFUND SEBELUMNYA
    # =====================================================

    legacy_refunds = Refund.query.filter(
        Refund.order_id == order.id,
        Refund.payment_id.is_(None),
        Refund.status == "processed",
    ).all()
    if legacy_refunds and len(successful_payments) != 1:
        return jsonify({
            "status": "error",
            "message": (
                "Refund historis belum tertaut ke Payment; "
                "perlu rekonsiliasi sebelum refund baru"
            ),
        }), 409
    previous_refunds = Refund.query.filter(
        Refund.payment_id == payment.id,
        Refund.status == "processed",
    ).all()
    if len(successful_payments) == 1:
        previous_refunds.extend(legacy_refunds)

    previous_refund_amount = sum(
        Decimal(str(refund.amount))
        for refund in previous_refunds
    )

    remaining_amount = (
        refundable_total
        - previous_refund_amount
    )

    if amount > remaining_amount:

        return jsonify({
            "status": "error",
            "message": "Amount refund melebihi sisa nominal yang dapat direfund",
            "remaining_amount": float(remaining_amount)
        }), 400

    # =====================================================
    # BUAT REFUND REQUEST
    # =====================================================

    refund = Refund(
        order_id=order.id,
        payment_id=payment.id,
        requested_by=requested_by,
        reason=reason,
        amount=amount,
        status="requested",
        refund_method=refund_method
    )

    db.session.add(refund)

    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Permintaan refund berhasil dibuat",
        "data": refund.to_dict()
    }), 201


# =========================================================
# GET ALL REFUNDS
# =========================================================

@jwt_required()
def get_refunds():

    refunds = Refund.query.order_by(
        Refund.id.desc()
    ).all()
    simulated_ids = _simulated_refund_ids(refunds)
    refunds_data = []
    for refund in refunds:
        refund_data = refund.to_dict()
        refund_data["is_simulated"] = str(refund.id) in simulated_ids
        refunds_data.append(refund_data)

    return jsonify({
        "status": "success",
        "data": refunds_data
    }), 200


# =========================================================
# GET REFUND DETAIL
# =========================================================

@jwt_required()
def get_refund(id):

    refund = db.session.get(
        Refund,
        id
    )

    if not refund:

        return jsonify({
            "status": "error",
            "message": "Refund tidak ditemukan"
        }), 404

    if (
        get_jwt().get("role") == "user"
        and refund.requested_by != get_current_user_id()
    ):
        return jsonify({
            "status": "error",
            "message": "Refund tidak ditemukan"
        }), 404

    refund_data = refund.to_dict()
    refund_data["is_simulated"] = (
        str(refund.id) in _simulated_refund_ids([refund])
    )
    return jsonify({
        "status": "success",
        "data": refund_data
    }), 200


# =========================================================
# APPROVE REFUND
# =========================================================

@jwt_required()
def approve_refund(id):
    try:
        is_simulated = should_simulate_refund()
    except MidtransConfigurationError as error:
        diagnostics = getattr(error, "diagnostics", {})
        if not isinstance(diagnostics, dict):
            diagnostics = {}
        current_app.logger.error(
            "Refund simulation configuration rejected; reason=%s "
            "mock_refund_enabled=%s sdk_mode=%s",
            diagnostics.get("validation_reason"),
            diagnostics.get("mock_refund_enabled"),
            diagnostics.get("sdk_mode"),
        )
        return jsonify({
            "status": "error",
            "message": "Konfigurasi simulasi refund tidak diizinkan",
            "is_simulated": False,
        }), 503

    processed_by = get_current_user_id()
    refund_reference = db.session.get(Refund, id)
    if not refund_reference:
        return jsonify({
            "status": "error",
            "message": "Refund tidak ditemukan",
        }), 404

    order = (
        Order.query
        .filter_by(id=refund_reference.order_id)
        .with_for_update()
        .first()
    )
    refund = (
        Refund.query
        .filter_by(id=id)
        .with_for_update()
        .populate_existing()
        .first()
    )
    if not order or not refund:
        return jsonify({
            "status": "error",
            "message": "Order atau refund tidak ditemukan",
        }), 404
    if refund.status != "requested":
        return jsonify({
            "status": "error",
            "message": "Refund tidak dapat disetujui",
            "refund_status": refund.status,
        }), 400

    successful_payments = (
        Payment.query
        .filter_by(
            order_id=order.id,
            provider="midtrans",
            status="success",
        )
        .order_by(Payment.id.asc())
        .with_for_update()
        .all()
    )
    if refund.payment_id is not None:
        payment = next(
            (item for item in successful_payments if item.id == refund.payment_id),
            None,
        )
    elif len(successful_payments) == 1:
        payment = successful_payments[0]
    else:
        payment = None
    if not payment:
        return jsonify({
            "status": "error",
            "message": (
                "Refund tidak tertaut ke satu Payment yang pasti; "
                "rekonsiliasi manual diperlukan"
            ),
        }), 409
    if (
        payment.status != "success"
        or not isinstance(payment.transaction_id, str)
        or not payment.transaction_id.strip()
    ):
        return jsonify({
            "status": "error",
            "message": "Payment sukses dengan transaction ID tidak ditemukan",
        }), 409
    if not isinstance(refund.reason, str) or not refund.reason.strip():
        return jsonify({
            "status": "error",
            "message": "Alasan refund tidak valid",
        }), 400
    if len(refund.reason) > 255:
        return jsonify({
            "status": "error",
            "message": "Alasan refund maksimal 255 karakter",
        }), 400
    if _refund_needs_reconciliation(payment, refund.id):
        return jsonify({
            "status": "error",
            "message": (
                "Status refund belum direkonsiliasi; jangan kirim ulang "
                "sebelum hasil Midtrans diperiksa"
            ),
            "reconciliation_required": True,
        }), 409
    if refund.refund_method != "original_payment":
        return jsonify({
            "status": "error",
            "message": (
                "Metode ini tidak diproses melalui Midtrans; "
                "gunakan original_payment"
            ),
        }), 400
    if payment.payment_method not in MIDTRANS_REFUND_PAYMENT_METHODS:
        current_app.logger.warning(
            "Refund otomatis tidak didukung; payment_id=%s method=%s",
            payment.id,
            _safe_provider_code(payment.payment_method) or "unknown",
        )
        return jsonify({
            "status": "error",
            "message": (
                "Metode pembayaran ini tidak didukung untuk refund otomatis "
                "Midtrans; diperlukan pemeriksaan manual"
            ),
        }), 409

    payment_refunds = Refund.query.filter(
        Refund.payment_id == payment.id,
        Refund.status == "processed",
    ).all()
    legacy_refunds = Refund.query.filter(
        Refund.order_id == order.id,
        Refund.payment_id.is_(None),
        Refund.status == "processed",
    ).all()
    if legacy_refunds:
        if len(successful_payments) != 1:
            return jsonify({
                "status": "error",
                "message": "Refund historis belum tertaut dan perlu rekonsiliasi",
            }), 409
        payment_refunds.extend(legacy_refunds)
    refunded_before = sum(
        Decimal(str(item.amount))
        for item in payment_refunds
    )
    refund_amount = Decimal(str(refund.amount))
    payment_amount = Decimal(str(payment.amount))
    if (
        refund_amount <= 0
        or refund_amount != refund_amount.to_integral_value()
        or refunded_before + refund_amount > payment_amount
    ):
        return jsonify({
            "status": "error",
            "message": "Nominal refund tidak valid untuk Payment yang dituju",
            "remaining_amount": float(max(payment_amount - refunded_before, 0)),
        }), 400
    fully_refunded = refunded_before + refund_amount == payment_amount
    is_late_payment = payment.late_settlement_at is not None

    active_tickets = []
    category_quantities = {}
    if fully_refunded and not is_late_payment:
        tickets = (
            Ticket.query
            .join(Ticket.order_item)
            .filter(OrderItem.order_id == order.id)
            .order_by(Ticket.id.asc())
            .with_for_update()
            .all()
        )
        used_ticket_ids = {ticket.id for ticket in tickets if ticket.status == "used"}
        if tickets:
            checkins = Checkin.query.filter(
                Checkin.ticket_id.in_([ticket.id for ticket in tickets])
            ).all()
            used_ticket_ids.update(checkin.ticket_id for checkin in checkins)
        if used_ticket_ids:
            return jsonify({
                "status": "error",
                "message": "Refund penuh ditolak karena tiket sudah digunakan",
                "used_ticket_ids": sorted(used_ticket_ids),
            }), 409

        for ticket in tickets:
            if ticket.status not in ("issued", "transferred"):
                continue
            active_tickets.append(ticket)
            category_id = ticket.order_item.ticket_category_id
            category_quantities[category_id] = (
                category_quantities.get(category_id, 0) + 1
            )

        categories = (
            TicketCategory.query
            .filter(TicketCategory.id.in_(sorted(category_quantities)))
            .order_by(TicketCategory.id.asc())
            .with_for_update()
            .all()
        )
        if len(categories) != len(category_quantities) or any(
            category.sold < category_quantities[category.id]
            for category in categories
        ):
            return jsonify({
                "status": "error",
                "message": "Kuota tiket tidak konsisten; refund perlu rekonsiliasi",
            }), 409

    if is_simulated:
        midtrans_response = {
            "status_code": "200",
            "transaction_status": (
                "refund" if fully_refunded else "partial_refund"
            ),
            "refund_amount": f"{refund_amount:.2f}",
            "is_simulated": True,
            "provider_called": False,
        }
    else:
        try:
            midtrans_response = refund_transaction(
                transaction_id=payment.transaction_id,
                refund_key=f"refund-{refund.id}",
                amount=refund.amount,
                reason=refund.reason,
            )
        except Exception as error:
            category, provider_http_status, provider_code, ambiguous = (
                _midtrans_diagnostics(error)
            )
            reconciliation_recorded = False
            if ambiguous:
                reconciliation_recorded = _record_refund_reconciliation(
                    payment.id,
                    refund.id,
                    category,
                )
            else:
                db.session.rollback()
            configuration_diagnostics = getattr(error, "diagnostics", {})
            if not isinstance(configuration_diagnostics, dict):
                configuration_diagnostics = {}
            current_app.logger.error(
                "Midtrans refund call failed; refund_id=%s category=%s "
                "provider_http_status=%s provider_error_code=%s "
                "reconciliation_required=%s server_key_available=%s "
                "key_prefix_category=%s sdk_mode=%s configuration_matches=%s "
                "validation_reason=%s",
                refund.id,
                category,
                provider_http_status,
                provider_code,
                ambiguous,
                configuration_diagnostics.get("server_key_available"),
                configuration_diagnostics.get("key_prefix_category"),
                configuration_diagnostics.get("sdk_mode"),
                configuration_diagnostics.get("configuration_matches"),
                configuration_diagnostics.get("validation_reason"),
            )
            return jsonify({
                "status": "error",
                "message": (
                    "Status refund belum dapat dipastikan; rekonsiliasi diperlukan"
                    if ambiguous
                    else "Midtrans menolak permintaan refund"
                ),
                "reconciliation_required": ambiguous,
                "reconciliation_recorded": reconciliation_recorded,
            }), 503 if category == "configuration_error" else 502

    refund_succeeded = (
        isinstance(midtrans_response, dict)
        and str(midtrans_response.get("status_code", "")).strip() == "200"
        and str(midtrans_response.get("transaction_status", "")).strip().lower()
        in ("refund", "partial_refund")
    )
    if not refund_succeeded:
        response_code = (
            midtrans_response.get("error_code")
            or midtrans_response.get("code")
            or midtrans_response.get("status_code")
            if isinstance(midtrans_response, dict)
            else None
        )
        provider_code = _safe_provider_code(response_code)
        try:
            response_status = int(
                midtrans_response.get("status_code")
            ) if isinstance(midtrans_response, dict) else None
        except (TypeError, ValueError):
            response_status = None
        ambiguous = response_status is None or response_status < 400 or response_status >= 500
        reconciliation_recorded = False
        if ambiguous:
            reconciliation_recorded = _record_refund_reconciliation(
                payment.id,
                refund.id,
                "unconfirmed_provider_response",
            )
        else:
            db.session.rollback()
        current_app.logger.error(
            "Midtrans returned an unconfirmed refund response; refund_id=%s "
            "provider_error_code=%s reconciliation_required=%s",
            refund.id,
            provider_code,
            ambiguous,
        )
        return jsonify({
            "status": "error",
            "message": (
                "Status refund belum dapat dipastikan; rekonsiliasi diperlukan"
                if ambiguous
                else "Midtrans menolak permintaan refund"
            ),
            "reconciliation_required": ambiguous,
            "reconciliation_recorded": reconciliation_recorded,
        }), 502

    try:
        if refund.payment_id is None:
            refund.payment_id = payment.id
        refund.status = "processed"
        refund.processed_by = processed_by
        refund.processed_at = datetime.utcnow()
        for ticket in active_tickets:
            ticket.status = "cancelled"
        for category_id, quantity in category_quantities.items():
            category = next(
                item for item in categories if item.id == category_id
            )
            category.sold -= quantity

        if is_late_payment:
            another_fulfilled_payment = any(
                item.id != payment.id and item.late_settlement_at is None
                for item in successful_payments
            )
            if not another_fulfilled_payment:
                order.status = (
                    "refunded" if fully_refunded else "partially_refunded"
                )
        else:
            order.status = "refunded" if fully_refunded else "partially_refunded"

        raw_response = payment.raw_response
        if not isinstance(raw_response, dict):
            raw_response = {}
        if is_simulated:
            simulation_events = raw_response.get("refund_simulations")
            if not isinstance(simulation_events, list):
                simulation_events = []
            payment.raw_response = {
                **raw_response,
                "refund_simulations": [
                    *simulation_events,
                    {
                        "refund_id": refund.id,
                        "is_simulated": True,
                        "provider_called": False,
                        "status": "processed",
                        "recorded_at": datetime.utcnow().isoformat(),
                        "response": midtrans_response,
                    },
                ],
            }
        else:
            refunds_response = raw_response.get("refunds")
            if not isinstance(refunds_response, list):
                refunds_response = []
            payment.raw_response = {
                **raw_response,
                "refunds": [*refunds_response, {
                    "refund_id": refund.id,
                    "response": midtrans_response,
                }],
            }

        db.session.commit()
    except Exception as error:
        db.session.rollback()
        if is_simulated:
            current_app.logger.error(
                "Simulated refund transaction failed; refund_id=%s "
                "database_error_category=%s",
                refund.id,
                type(error).__name__,
            )
            return jsonify({
                "status": "error",
                "message": (
                    "Simulasi refund gagal disimpan; tidak ada refund "
                    "dikirim ke Midtrans"
                ),
                "is_simulated": True,
            }), 500

        reconciliation_recorded = _record_refund_reconciliation(
            payment.id,
            refund.id,
            "local_commit_failed_after_provider_success",
        )
        current_app.logger.error(
            "Midtrans confirmed refund but local commit failed; refund_id=%s "
            "database_error_category=%s reconciliation_recorded=%s",
            refund.id,
            type(error).__name__,
            reconciliation_recorded,
        )
        return jsonify({
            "status": "pending",
            "message": (
                "Midtrans mengonfirmasi refund, tetapi status lokal belum "
                "tersimpan. Jangan kirim ulang; rekonsiliasi diperlukan."
            ),
            "refund_id": refund.id,
            "reconciliation_required": True,
            "reconciliation_recorded": reconciliation_recorded,
        }), 202
    safe_notify(
        notify_refund_processed,
        refund,
        is_simulated=is_simulated,
    )
    refund_data = refund.to_dict()
    refund_data["is_simulated"] = is_simulated
    result_data = {
        "refund": refund_data,
        "order_status": order.status,
        "is_simulated": is_simulated,
        "provider_called": not is_simulated,
    }
    if is_simulated:
        result_data["simulation_response"] = midtrans_response
    else:
        result_data["midtrans_response"] = midtrans_response
    return jsonify({
        "status": "success",
        "message": (
            "Refund simulasi diproses; tidak ada dana yang dikembalikan"
            if is_simulated
            else "Refund berhasil diproses melalui Midtrans"
        ),
        "data": result_data,
    }), 200


# =========================================================
# REJECT REFUND
# =========================================================

@jwt_required()
def reject_refund(id):

    processed_by = get_current_user_id()

    # =====================================================
    # CARI REFUND
    # =====================================================

    refund = db.session.get(
        Refund,
        id
    )

    if not refund:

        return jsonify({
            "status": "error",
            "message": "Refund tidak ditemukan"
        }), 404

    # =====================================================
    # CEK STATUS
    # =====================================================

    if refund.status != "requested":

        return jsonify({
            "status": "error",
            "message": "Refund tidak dapat ditolak",
            "refund_status": refund.status
        }), 400

    # =====================================================
    # UPDATE
    # =====================================================

    refund.status = "rejected"

    refund.processed_by = processed_by

    refund.processed_at = datetime.utcnow()

    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Refund berhasil ditolak",
        "data": refund.to_dict()
    }), 200