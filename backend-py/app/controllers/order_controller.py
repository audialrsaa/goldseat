from datetime import datetime, timedelta
from decimal import Decimal

from flask import request, jsonify, current_app

from flask_jwt_extended import (
    jwt_required,
    get_jwt_identity,
    get_jwt,
)
from sqlalchemy import func

from app.extensions import db
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.order_voucher import OrderVoucher
from app.models.payment import Payment
from app.models.refund import Refund
from app.models.checkin import Checkin
from app.models.ticket import Ticket
from app.models.ticket_category import TicketCategory
from app.models.event import Event
from app.models.voucher import Voucher
from app.models.voucher_claim import VoucherClaim
from app.controllers.order_item_controller import (
    calculate_order_event_subtotals,
    order_can_be_modified,
    reopen_order_for_edit,
    recalculate_order_total,
)
from app.services.reservation_service import release_payment_reservations
from app.services.expiration_service import expire_pending_orders
from app.controllers.payment.payment_controller import sync_payment_with_gateway


# =========================================================
# GET ALL ORDERS - ADMIN
# =========================================================

@jwt_required()
def get_orders():
    claims = get_jwt()

    # Pastikan role admin ikut disimpan di token saat login.
    role = claims.get("role")

    allowed_roles = {
        "admin",
        "super_admin",
        "superadmin",
    }

    if role not in allowed_roles:
        return jsonify({
            "status": "error",
            "message": "Akses ditolak. Hanya admin yang dapat melihat semua pesanan.",
        }), 403

    orders = (
        Order.query
        .order_by(Order.id.desc())
        .all()
    )

    return jsonify({
        "status": "success",
        "data": [
            order.to_dict()
            for order in orders
        ],
    }), 200


# =========================================================
# GET MY ORDERS
# =========================================================

@jwt_required()
def get_my_orders():

    user_id = get_jwt_identity()

    try:
        expire_pending_orders(user_id=user_id)
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Gagal meng-expire order user sebelum menampilkan pesanan"
        )
        return jsonify({
            "status": "error",
            "message": "Gagal memeriksa status kedaluwarsa pesanan",
        }), 500

    orders = (
        Order.query
        .filter_by(
            user_id=user_id
        )
        .order_by(
            Order.id.desc()
        )
        .all()
    )

    if not orders:
        return jsonify({
            "status": "success",
            "data": [],
        }), 200

    order_ids = [order.id for order in orders]
    payments = Payment.query.filter(
        Payment.order_id.in_(order_ids)
    ).order_by(
        Payment.id.asc()
    ).all()
    refunds = Refund.query.filter(
        Refund.order_id.in_(order_ids),
        Refund.requested_by == user_id,
    ).order_by(
        Refund.id.desc()
    ).all()
    event_items = db.session.query(
        OrderItem.order_id,
        TicketCategory.name,
        Event.title,
        Event.event_date,
        OrderItem.qty,
    ).join(
        TicketCategory,
        TicketCategory.id == OrderItem.ticket_category_id,
    ).join(
        Event,
        Event.id == TicketCategory.event_id,
    ).filter(
        OrderItem.order_id.in_(order_ids)
    ).all()
    ticket_statuses = db.session.query(
        OrderItem.order_id,
        Ticket.status,
    ).join(
        Ticket,
        Ticket.order_item_id == OrderItem.id,
    ).filter(
        OrderItem.order_id.in_(order_ids)
    ).all()
    checked_in_order_ids = {
        order_id
        for (order_id,) in db.session.query(
            OrderItem.order_id
        ).join(
            Ticket,
            Ticket.order_item_id == OrderItem.id,
        ).join(
            Checkin,
            Checkin.ticket_id == Ticket.id,
        ).filter(
            OrderItem.order_id.in_(order_ids)
        ).distinct().all()
    }
    used_ticket_order_ids = checked_in_order_ids | {
        order_id
        for order_id, ticket_status in ticket_statuses
        if ticket_status == "used"
    }

    payments_by_order = {}
    refunds_by_order = {}
    event_items_by_order = {}
    ticket_statuses_by_order = {}
    simulated_refund_ids = set()

    for payment in payments:
        payments_by_order.setdefault(payment.order_id, []).append(payment)
        raw_response = payment.raw_response
        if not isinstance(raw_response, dict):
            continue
        simulations = raw_response.get("refund_simulations")
        if not isinstance(simulations, list):
            continue
        simulated_refund_ids.update(
            str(event["refund_id"])
            for event in simulations
            if (
                isinstance(event, dict)
                and event.get("is_simulated") is True
                and event.get("refund_id") is not None
            )
        )

    for refund in refunds:
        refunds_by_order.setdefault(refund.order_id, []).append(refund)

    for order_id, category_name, event_title, event_date, quantity in event_items:
        event_items_by_order.setdefault(order_id, []).append({
            "event_title": event_title,
            "event_date": event_date.isoformat() if event_date else None,
            "ticket_category_name": category_name,
            "quantity": quantity,
        })

    for order_id, ticket_status in ticket_statuses:
        status_counts = ticket_statuses_by_order.setdefault(order_id, {})
        status_counts[ticket_status] = status_counts.get(ticket_status, 0) + 1

    orders_data = []
    for order in orders:
        order_payments = payments_by_order.get(order.id, [])
        order_refunds = refunds_by_order.get(order.id, [])
        successful_midtrans = [
            payment
            for payment in order_payments
            if payment.provider == "midtrans" and payment.status == "success"
        ]
        processed_refunds = [
            refund for refund in order_refunds
            if refund.status == "processed"
        ]
        legacy_processed_refunds = [
            refund for refund in processed_refunds
            if refund.payment_id is None
        ]
        has_legacy_refund_conflict = bool(
            legacy_processed_refunds and len(successful_midtrans) != 1
        )
        has_used_tickets = order.id in used_ticket_order_ids
        order_refundable = order.status in ("paid", "partially_refunded")
        order_data = order.to_dict()
        order_data["event_items"] = event_items_by_order.get(order.id, [])
        order_data["payments"] = [
            {
                "id": payment.id,
                "provider": payment.provider,
                "status": payment.status,
                "amount": float(payment.amount),
                "payment_method": payment.payment_method,
                "paid_at": (
                    payment.paid_at.isoformat()
                    if payment.paid_at
                    else None
                ),
            }
            for payment in order_payments
        ]
        order_data["ticket_status_counts"] = ticket_statuses_by_order.get(
            order.id,
            {},
        )
        order_data["refunds"] = [
            {
                "id": refund.id,
                "payment_id": refund.payment_id,
                "reason": refund.reason,
                "amount": float(refund.amount),
                "status": refund.status,
                "refund_method": refund.refund_method,
                "is_simulated": str(refund.id) in simulated_refund_ids,
                "created_at": (
                    refund.created_at.isoformat()
                    if refund.created_at
                    else None
                ),
                "processed_at": (
                    refund.processed_at.isoformat()
                    if refund.processed_at
                    else None
                ),
            }
            for refund in order_refunds
            if refund.status in ("requested", "processed", "rejected")
        ]
        order_data["refund_payments"] = []

        for payment in order_payments:
            payment_refunds = [
                refund for refund in processed_refunds
                if refund.payment_id == payment.id
            ]
            if len(successful_midtrans) == 1:
                payment_refunds.extend(legacy_processed_refunds)

            refunded_amount = sum(
                (Decimal(str(refund.amount)) for refund in payment_refunds),
                Decimal("0"),
            )
            payment_amount = Decimal(str(payment.amount))
            remaining_amount = max(payment_amount - refunded_amount, Decimal("0"))
            active_refund = any(
                refund.status in ("requested", "approved")
                and (
                    refund.payment_id is None
                    or refund.payment_id == payment.id
                )
                for refund in order_refunds
            )
            is_late_payment = payment.late_settlement_at is not None
            payment_is_valid = (
                payment.provider == "midtrans"
                and payment.status == "success"
                and payment.paid_at is not None
                and bool(payment.transaction_id)
            )
            max_request_amount = max(
                remaining_amount - (Decimal("1") if has_used_tickets else Decimal("0")),
                Decimal("0"),
            )
            max_request_amount = int(max_request_amount)
            can_request = (
                payment_is_valid
                and (order_refundable or is_late_payment)
                and remaining_amount > 0
                and not active_refund
                and not has_legacy_refund_conflict
                and max_request_amount > 0
            )

            order_data["refund_payments"].append({
                "id": payment.id,
                "provider": payment.provider,
                "status": payment.status,
                "amount": float(payment.amount),
                "payment_method": payment.payment_method,
                "paid_at": (
                    payment.paid_at.isoformat()
                    if payment.paid_at
                    else None
                ),
                "late_settlement_at": (
                    payment.late_settlement_at.isoformat()
                    if payment.late_settlement_at
                    else None
                ),
                "remaining_amount": float(remaining_amount),
                "max_request_amount": max_request_amount,
                "has_active_refund": active_refund,
                "has_legacy_refund_conflict": has_legacy_refund_conflict,
                "has_used_tickets": has_used_tickets,
                "can_request": can_request,
            })

        orders_data.append(order_data)

    return jsonify({
        "status": "success",
        "data": orders_data,
    }), 200


# =========================================================
# GET ORDER DETAIL
# =========================================================

@jwt_required()
def get_order(id):

    user_id = get_jwt_identity()

    try:
        expire_pending_orders(order_id=id, user_id=user_id)
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Gagal meng-expire order sebelum menampilkan detail"
        )
        return jsonify({
            "status": "error",
            "message": "Gagal memeriksa status kedaluwarsa pesanan",
        }), 500

    order = db.session.get(
        Order,
        id
    )

    if not order:

        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    # =====================================================
    # CEK PEMILIK
    # =====================================================

    if str(order.user_id) != str(user_id):

        return jsonify({
            "status": "error",
            "message": "Anda tidak memiliki akses ke order ini"
        }), 403

    try:
        event_subtotals = calculate_order_event_subtotals(order.items)
    except ValueError as error:
        return jsonify({
            "status": "error",
            "message": str(error),
        }), 409

    order_data = order.to_dict()
    order_data["subtotal"] = float(
        sum(event_subtotals.values(), Decimal("0"))
    )
    order_data["payments"] = [
        {
            "id": payment.id,
            "provider": payment.provider,
            "status": payment.status,
            "amount": float(payment.amount),
            "payment_method": payment.payment_method,
            "paid_at": payment.paid_at.isoformat() if payment.paid_at else None,
            "redirect_url": (
                (
                    payment.raw_response.get("redirect_url")
                    or payment.raw_response.get("payment_url")
                    or payment.raw_response.get("snap_redirect_url")
                    or payment.raw_response.get("snap_url")
                )
                if payment.status == "pending"
                and isinstance(payment.raw_response, dict)
                else None
            ),
        }
        for payment in Payment.query
        .filter_by(order_id=order.id)
        .order_by(Payment.id.asc())
        .all()
    ]
    return jsonify({
        "status": "success",
        "data": order_data
    }), 200


# =========================================================
# ORDER VOUCHER
# =========================================================

def _get_order_for_voucher_change(order_id):
    user_id = get_jwt_identity()
    order = (
        Order.query
        .filter_by(id=order_id)
        .with_for_update()
        .first()
    )

    if not order:
        return None, (jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404)

    if str(order.user_id) != str(user_id):
        return None, (jsonify({
            "status": "error",
            "message": "Anda tidak memiliki akses ke order ini"
        }), 403)

    if not order_can_be_modified(order):
        return None, (jsonify({
            "status": "error",
            "message": "Order sudah tidak dapat diubah"
        }), 409)

    if not OrderItem.query.filter_by(order_id=order.id).first():
        return None, (jsonify({
            "status": "error",
            "message": "Order belum memiliki item tiket"
        }), 400)

    return order, None


def _order_voucher_response(order, totals):
    snapshots = (
        OrderVoucher.query
        .filter_by(order_id=order.id)
        .order_by(OrderVoucher.voucher_id.asc())
        .all()
    )
    voucher_details = [
        {
            "voucher_code": snapshot.voucher_code,
            "discount_type": snapshot.discount_type,
            "discount_value": float(snapshot.discount_value),
            "event_id": snapshot.event_id,
            "discount_amount": float(snapshot.discount_amount),
        }
        for snapshot in snapshots
    ]

    return {
        "order_id": order.id,
        "subtotal": float(totals["subtotal"]),
        "discount_amount": float(totals["discount_amount"]),
        "voucher_code": ", ".join(
            snapshot.voucher_code for snapshot in snapshots
        ) or None,
        "vouchers": voucher_details,
        "total": float(totals["total"])
    }


@jwt_required()
def apply_order_voucher(id):
    order, error_response = _get_order_for_voucher_change(id)
    if error_response:
        return error_response

    data = request.get_json(silent=True) or {}
    code = data.get("code")
    if not isinstance(code, str) or not code.strip():
        return jsonify({
            "status": "error",
            "message": "Kode voucher wajib diisi"
        }), 400

    voucher = Voucher.query.filter_by(code=code.strip()).first()
    if not voucher:
        return jsonify({
            "status": "error",
            "message": "Voucher tidak ditemukan"
        }), 404

    if voucher.status != "active":
        return jsonify({
            "status": "error",
            "message": "Voucher tidak aktif"
        }), 400

    try:
        snapshots = (
            OrderVoucher.query
            .filter_by(order_id=order.id)
            .order_by(OrderVoucher.voucher_id.asc())
            .all()
        )
        legacy_voucher = (
            db.session.get(Voucher, order.voucher_id)
            if order.voucher_id is not None and not snapshots
            else None
        )
        if (
            any(snapshot.voucher_id == voucher.id for snapshot in snapshots)
            or (legacy_voucher and legacy_voucher.id == voucher.id)
        ):
            return jsonify({
                "status": "error",
                "message": "Voucher sudah diterapkan pada order ini"
            }), 400

        if legacy_voucher or (snapshots and (
            any(snapshot.is_legacy_snapshot for snapshot in snapshots)
            or not voucher.allow_combination
            or not all(snapshot.allow_combination for snapshot in snapshots)
        )):
            return jsonify({
                "status": "error",
                "message": "Voucher tidak dapat digabung dengan voucher lain"
            }), 400

        today = datetime.utcnow().date()
        if today < voucher.start_date:
            return jsonify({
                "status": "error",
                "message": "Voucher belum dapat digunakan"
            }), 400
        if today > voucher.end_date:
            return jsonify({
                "status": "error",
                "message": "Voucher sudah tidak berlaku"
            }), 400
        active_claim_count = (
            db.session.query(func.count(VoucherClaim.id))
            .filter(
                VoucherClaim.voucher_id == voucher.id,
                VoucherClaim.status.in_(("reserved", "redeemed", "legacy")),
            )
            .scalar()
        )
        remaining_quota = max(voucher.quota - active_claim_count, 0)
        if remaining_quota <= 0:
            return jsonify({
                "status": "error",
                "message": "Kuota voucher sudah habis atau tidak mencukupi",
                "available_quota": 0,
            }), 409
        if voucher.type not in ("percentage", "fixed"):
            return jsonify({
                "status": "error",
                "message": "Tipe voucher tidak valid"
            }), 400
        if (
            Decimal(str(voucher.discount)) <= 0
            or (
                voucher.type == "percentage"
                and Decimal(str(voucher.discount)) > 100
            )
        ):
            return jsonify({
                "status": "error",
                "message": "Nilai diskon voucher tidak valid"
            }), 400

        db.session.add(OrderVoucher(
            order_id=order.id,
            voucher_id=voucher.id,
            voucher_code=voucher.code,
            discount_type=voucher.type,
            discount_value=voucher.discount,
            min_transaction=voucher.min_transaction or 0,
            max_discount=voucher.max_discount,
            event_id=voucher.event_id,
            allow_combination=voucher.allow_combination,
            discount_amount=0,
            is_legacy_snapshot=False,
            applied_at=datetime.utcnow(),
        ))
        db.session.flush()
        reopen_order_for_edit(order)
        totals = recalculate_order_total(order)
        db.session.commit()
    except ValueError as e:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": "Gagal menerapkan voucher",
            "error": str(e)
        }), 500

    return jsonify({
        "status": "success",
        "message": "Voucher berhasil diterapkan",
        "data": _order_voucher_response(order, totals)
    }), 200


@jwt_required()
def remove_order_voucher(id):
    order, error_response = _get_order_for_voucher_change(id)
    if error_response:
        return error_response

    snapshots = (
        OrderVoucher.query
        .filter_by(order_id=order.id)
        .order_by(OrderVoucher.voucher_id.asc())
        .all()
    )
    legacy_voucher = (
        db.session.get(Voucher, order.voucher_id)
        if order.voucher_id is not None and not snapshots
        else None
    )
    try:
        data = request.get_json(silent=True) or {}
        code = data.get("code")

        if code is not None:
            if not isinstance(code, str) or not code.strip():
                return jsonify({
                    "status": "error",
                    "message": "Kode voucher tidak valid"
                }), 400
            snapshot = next(
                (item for item in snapshots if item.voucher_code == code.strip()),
                None,
            )
            if legacy_voucher and legacy_voucher.code == code.strip():
                order.voucher_id = None
            elif snapshot is None:
                return jsonify({
                    "status": "error",
                    "message": "Voucher tidak ditemukan pada order ini"
                }), 404
            else:
                db.session.delete(snapshot)
        else:
            for snapshot in snapshots:
                db.session.delete(snapshot)
            order.voucher_id = None

        db.session.flush()
        order.voucher_id = None
        reopen_order_for_edit(order)
        totals = recalculate_order_total(order)
        db.session.commit()
    except ValueError as e:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": "Gagal menghapus voucher",
            "error": str(e)
        }), 500

    return jsonify({
        "status": "success",
        "message": "Voucher berhasil dihapus",
        "data": _order_voucher_response(order, totals)
    }), 200


# =========================================================
# CREATE ORDER
# =========================================================

@jwt_required()
def create_order():

    user_id = get_jwt_identity()

    data = request.get_json() or {}

    total = data.get("total")
    voucher_id = data.get("voucher_id")
    channel = data.get(
        "channel",
        "online"
    )
    notes = data.get("notes")
    idempotency_key = data.get(
        "idempotency_key"
    )

    # =====================================================
    # VALIDASI TOTAL
    # =====================================================

    if total is None:

        return jsonify({
            "status": "error",
            "message": "Total wajib diisi"
        }), 400

    try:

        total = float(total)

    except (ValueError, TypeError):

        return jsonify({
            "status": "error",
            "message": "Total harus berupa angka"
        }), 400

    if total < 0:

        return jsonify({
            "status": "error",
            "message": "Total tidak boleh negatif"
        }), 400

    if voucher_id is not None:
        return jsonify({
            "status": "error",
            "message": (
                "Voucher hanya dapat diterapkan setelah item tiket "
                "tersedia pada order"
            )
        }), 400

    # =====================================================
    # VALIDASI CHANNEL
    # =====================================================

    allowed_channels = [
        "online",
        "offline"
    ]

    if channel not in allowed_channels:

        return jsonify({
            "status": "error",
            "message": "Channel harus online atau offline"
        }), 400

    # =====================================================
    # IDEMPOTENCY KEY
    # =====================================================
    #
    # Kalau request yang sama dikirim ulang,
    # jangan membuat order baru.
    #
    # Penting:
    # idempotency key harus dicek bersama user_id
    # agar user tidak bisa mengambil order milik user lain.
    # =====================================================

    if idempotency_key:

        existing_order = (
            Order.query
            .filter_by(
                user_id=user_id,
                idempotency_key=idempotency_key
            )
            .first()
        )

        if existing_order:

            return jsonify({
                "status": "success",
                "message": "Order sudah pernah dibuat",
                "data": existing_order.to_dict()
            }), 200

    # Harga baru dihitung dari item tiket yang ditambahkan dari database.
    final_total = Decimal("0")
    discount_amount = Decimal("0")

    # =====================================================
    # GENERATE ORDER NUMBER
    # =====================================================

    timestamp = datetime.utcnow().strftime(
        "%Y%m%d%H%M%S%f"
    )

    order_number = (
        f"ORD-{timestamp}"
    )

    # =====================================================
    # PASTIKAN ORDER NUMBER UNIK
    # =====================================================

    while Order.query.filter_by(
        order_number=order_number
    ).first():

        timestamp = datetime.utcnow().strftime(
            "%Y%m%d%H%M%S%f"
        )

        order_number = (
            f"ORD-{timestamp}"
        )

    # =====================================================
    # EXPIRED PAYMENT
    # =====================================================

    expired_at = (
        datetime.utcnow()
        + timedelta(minutes=15)
    )

    # =====================================================
    # CREATE ORDER
    # =====================================================

    order = Order(

        user_id=user_id,

        order_number=order_number,

        status="pending",

        total=final_total,

        voucher_id=None,

        discount_amount=discount_amount,

        expired_at=expired_at,

        channel=channel,

        idempotency_key=idempotency_key,

        notes=notes
    )

    db.session.add(
        order
    )

    # =====================================================
    # COMMIT
    # =====================================================

    try:

        db.session.commit()

    except Exception as e:

        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Gagal membuat order",
            "error": str(e)
        }), 500

    # =====================================================
    # RESPONSE
    # =====================================================

    return jsonify({

        "status": "success",

        "message": "Order berhasil dibuat",

        "data": order.to_dict()

    }), 201


# =========================================================
# CANCEL ORDER
# =========================================================

@jwt_required()
def cancel_order(id):

    user_id = get_jwt_identity()

    order = (
        Order.query
        .filter_by(id=id)
        .with_for_update()
        .first()
    )

    if not order:

        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    # =====================================================
    # CEK OWNER
    # =====================================================

    if str(order.user_id) != str(user_id):

        return jsonify({
            "status": "error",
            "message": "Anda tidak memiliki akses ke order ini"
        }), 403

    # =====================================================
    # HANYA PENDING
    # =====================================================

    if order.status != "pending":

        return jsonify({
            "status": "error",
            "message": (
                "Hanya order pending yang "
                "dapat dibatalkan"
            )
        }), 400

    pending_payments = (
        Payment.query
        .filter_by(
            order_id=order.id,
            provider="midtrans",
            status="pending",
        )
        .order_by(Payment.id.asc())
        .with_for_update()
        .all()
    )
    for payment in pending_payments:
        try:
            gateway_status = sync_payment_with_gateway(payment.id)
        except Exception:
            db.session.rollback()
            return jsonify({
                "status": "error",
                "message": (
                    "Status pembayaran belum dapat dipastikan; "
                    "reservasi tetap dipertahankan"
                ),
            }), 503
        if gateway_status.get("transaction_status") == "pending":
            return jsonify({
                "status": "error",
                "message": (
                    "Pembayaran masih aktif di gateway; order tidak "
                    "dibatalkan dan reservasi tidak dilepas"
                ),
                "payment_id": payment.id,
            }), 409
        db.session.refresh(order)
        if order.status not in ("pending", "cancelled"):
            return jsonify({
                "status": "error",
                "message": "Status order berubah setelah pemeriksaan gateway",
                "order_status": order.status,
            }), 409

    # =====================================================
    # CANCEL
    # =====================================================

    order.status = "cancelled"

    try:
        terminal_payments = (
            Payment.query
            .filter(
                Payment.order_id == order.id,
                Payment.provider == "midtrans",
                Payment.status.in_(("failed", "expired")),
            )
            .order_by(Payment.id.asc())
            .all()
        )
        for payment in terminal_payments:
            release_payment_reservations(order.id, payment.id)
        db.session.commit()

    except Exception as e:

        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Gagal membatalkan order",
            "error": str(e)
        }), 500

    return jsonify({

        "status": "success",

        "message": "Order berhasil dibatalkan",

        "data": order.to_dict()

    }), 200


# =========================================================
# UPDATE ORDER
# =========================================================

@jwt_required()
def update_order(id):

    user_id = get_jwt_identity()

    order = db.session.get(
        Order,
        id
    )

    if not order:

        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    # =====================================================
    # CEK OWNER
    # =====================================================

    if str(order.user_id) != str(user_id):

        return jsonify({
            "status": "error",
            "message": "Anda tidak memiliki akses ke order ini"
        }), 403

    # =====================================================
    # HANYA PENDING
    # =====================================================

    if order.status != "pending":

        return jsonify({
            "status": "error",
            "message": (
                "Hanya order pending yang "
                "dapat diupdate"
            )
        }), 400

    data = request.get_json() or {}

    # =====================================================
    # UNTUK SEKARANG HANYA NOTES
    # =====================================================

    if "notes" in data:

        order.notes = data.get(
            "notes"
        )

    # =====================================================
    # JANGAN IZINKAN USER MENGUBAH
    # TOTAL / VOUCHER / STATUS
    # =====================================================

    protected_fields = [
        "user_id",
        "order_number",
        "status",
        "total",
        "voucher_id",
        "discount_amount",
        "channel",
        "idempotency_key",
        "expired_at"
    ]

    attempted_protected_fields = [
        field
        for field in protected_fields
        if field in data
    ]

    if attempted_protected_fields:

        return jsonify({
            "status": "error",
            "message": (
                "Field berikut tidak dapat "
                "diubah: "
                + ", ".join(
                    attempted_protected_fields
                )
            )
        }), 400

    # =====================================================
    # COMMIT
    # =====================================================

    try:

        db.session.commit()

    except Exception as e:

        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Gagal mengupdate order",
            "error": str(e)
        }), 500

    return jsonify({

        "status": "success",

        "message": "Order berhasil diupdate",

        "data": order.to_dict()

    }), 200


# =========================================================
# DELETE ORDER
# =========================================================

@jwt_required()
def delete_order(id):

    user_id = get_jwt_identity()

    order = db.session.get(
        Order,
        id
    )

    if not order:

        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    # =====================================================
    # CEK OWNER
    # =====================================================

    if str(order.user_id) != str(user_id):

        return jsonify({
            "status": "error",
            "message": "Anda tidak memiliki akses ke order ini"
        }), 403

    # =====================================================
    # ORDER PAID TIDAK BOLEH DIHAPUS
    # =====================================================

    if order.status == "paid":

        return jsonify({
            "status": "error",
            "message": (
                "Order yang sudah dibayar "
                "tidak boleh dihapus"
            )
        }), 400

    # =====================================================
    # ORDER YANG SUDAH CANCELLED / EXPIRED
    # MASIH BOLEH DIHAPUS DARI DATABASE
    # =====================================================

    db.session.delete(
        order
    )

    try:

        db.session.commit()

    except Exception as e:

        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Gagal menghapus order",
            "error": str(e)
        }), 500

    return jsonify({

        "status": "success",

        "message": "Order berhasil dihapus"

    }), 200