from datetime import datetime
from decimal import Decimal

from flask import request, jsonify, current_app
from flask_jwt_extended import jwt_required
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
    refund_transaction
)
from app.services.notification_service import (
    notify_refund_processed,
    safe_notify,
)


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

    if not reason:

        return jsonify({
            "status": "error",
            "message": "Alasan refund wajib diisi"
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

    return jsonify({
        "status": "success",
        "data": [
            refund.to_dict()
            for refund in refunds
        ]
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

    return jsonify({
        "status": "success",
        "data": refund.to_dict()
    }), 200


# =========================================================
# APPROVE REFUND
# =========================================================

@jwt_required()
def approve_refund(id):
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
        refund.payment_id = payment.id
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
    if payment.status != "success" or not payment.transaction_id:
        return jsonify({
            "status": "error",
            "message": "Payment sukses dengan transaction ID tidak ditemukan",
        }), 409
    if refund.refund_method != "original_payment":
        return jsonify({
            "status": "error",
            "message": (
                "Metode ini tidak diproses melalui Midtrans; "
                "gunakan original_payment"
            ),
        }), 400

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

    try:
        midtrans_response = refund_transaction(
            transaction_id=payment.transaction_id,
            refund_key=f"refund-{refund.id}",
            amount=refund.amount,
            reason=refund.reason,
        )
    except Exception as error:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": "Gagal memproses refund melalui Midtrans",
            "error_type": type(error).__name__,
        }), 502

    refund_succeeded = (
        isinstance(midtrans_response, dict)
        and str(midtrans_response.get("status_code", "")).strip() == "200"
        and midtrans_response.get("transaction_status")
        in ("refund", "partial_refund")
    )
    if not refund_succeeded:
        return jsonify({
            "status": "error",
            "message": "Midtrans belum mengonfirmasi refund berhasil",
            "midtrans_status": (
                midtrans_response.get("transaction_status")
                if isinstance(midtrans_response, dict)
                else None
            ),
        }), 502

    refund.status = "processed"
    refund.processed_by = processed_by
    refund.processed_at = datetime.utcnow()
    for ticket in active_tickets:
        ticket.status = "cancelled"
    for category_id, quantity in category_quantities.items():
        category = next(item for item in categories if item.id == category_id)
        category.sold -= quantity

    if is_late_payment:
        another_fulfilled_payment = any(
            item.id != payment.id and item.late_settlement_at is None
            for item in successful_payments
        )
        if not another_fulfilled_payment:
            order.status = "refunded" if fully_refunded else "partially_refunded"
    else:
        order.status = "refunded" if fully_refunded else "partially_refunded"

    raw_response = payment.raw_response
    if not isinstance(raw_response, dict):
        raw_response = {}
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

    try:
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Midtrans mengonfirmasi refund tetapi penyimpanan lokal gagal: refund %s",
            refund.id,
        )
        return jsonify({
            "status": "pending",
            "message": (
                "Gateway menerima refund tetapi hasilnya belum tersimpan; "
                "gunakan kunci refund yang sama saat rekonsiliasi"
            ),
            "refund_id": refund.id,
        }), 202
    safe_notify(notify_refund_processed, refund)
    return jsonify({
        "status": "success",
        "message": "Refund berhasil diproses melalui Midtrans",
        "data": {
            "refund": refund.to_dict(),
            "order_status": order.status,
            "midtrans_response": midtrans_response,
        },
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