from datetime import datetime
from decimal import Decimal

from flask import request, jsonify, current_app
from flask_jwt_extended import get_jwt, jwt_required

from app.extensions import db
from app.models.refund import Refund
from app.models.order import Order
from app.models.payment import Payment
from app.models.ticket import Ticket
from app.models.order_item import OrderItem
from app.models.ticket_category import TicketCategory
from app.models.checkin import Checkin
from app.utils.auth import get_current_user_id
from app.services.notification_service import notify_refund_processed, safe_notify


def _error(message, code, **extra):
    db.session.rollback()  # lepaskan row lock
    return jsonify({"status": "error", "message": message, **extra}), code


def _successful_payments(order_id):
    return (
        Payment.query
        .filter_by(order_id=order_id, provider="midtrans", status="success")
        .order_by(Payment.id.asc())
        .with_for_update()
        .all()
    )


def _refunded_total(order_id, payment_id, payment_count):
    query = Refund.query.filter(Refund.order_id == order_id, Refund.status == "processed")
    total = Decimal("0")
    for item in query.all():
        if item.payment_id == payment_id:
            total += Decimal(str(item.amount))
        elif item.payment_id is None:
            if payment_count != 1:
                return None  # data lama tidak jelas milik payment mana
            total += Decimal(str(item.amount))
    return total


def _needs_reconciliation(payment, refund_id):
    # Sisa percobaan lama: Midtrans mungkin sudah mengembalikan dana.
    raw = payment.raw_response if isinstance(payment.raw_response, dict) else {}
    marker = (raw.get("refund_reconciliation") or {}).get(str(refund_id))
    return isinstance(marker, dict) and marker.get("status") == "required"


def _simulated_refund_ids(refunds):
    # Hanya untuk memberi label data simulasi lama.
    ids = {r.payment_id for r in refunds if r.payment_id is not None}
    result = set()
    if not ids:
        return result
    for payment in Payment.query.filter(Payment.id.in_(ids)).all():
        raw = payment.raw_response if isinstance(payment.raw_response, dict) else {}
        for event in raw.get("refund_simulations") or []:
            if isinstance(event, dict) and event.get("is_simulated") is True:
                result.add(str(event.get("refund_id")))
    return result


@jwt_required()
def create_refund():
    data = request.get_json() or {}
    reason = data.get("reason")
    requested_by = get_current_user_id()

    if not isinstance(reason, str) or not reason.strip():
        return _error("Alasan refund wajib diisi", 400)
    if len(reason) > 255:
        return _error("Alasan refund maksimal 255 karakter", 400)
    try:
        order_id = int(data.get("order_id"))
        payment_id = data.get("payment_id")
        payment_id = int(payment_id) if payment_id is not None else None
    except (TypeError, ValueError):
        return _error("Order atau Payment ID tidak valid", 400)

    order = Order.query.filter_by(id=order_id).with_for_update().first()
    if not order:
        return _error("Order tidak ditemukan", 404)
    if order.user_id != requested_by:
        return _error("Anda bukan pemilik order ini", 403)

    payments = _successful_payments(order.id)
    if payment_id is not None:
        payment = next((p for p in payments if p.id == payment_id), None)
    else:
        payment = payments[0] if len(payments) == 1 else None
    if not payment or payment.paid_at is None:
        return _error("Payment sukses tidak ditemukan atau payment_id belum dipilih", 409)

    if (order.status not in ("paid", "partially_refunded")
            and payment.late_settlement_at is None):
        return _error("Order belum dapat direfund", 400, order_status=order.status)

    active = Refund.query.filter(
        Refund.order_id == order.id,
        db.or_(Refund.payment_id == payment.id, Refund.payment_id.is_(None)),
        Refund.status.in_(["requested", "approved"]),
    ).first()
    if active:
        return _error("Order sudah memiliki refund yang sedang diproses", 400)

    refunded = _refunded_total(order.id, payment.id, len(payments))
    if refunded is None:
        return _error("Refund lama perlu rekonsiliasi terlebih dahulu", 409)
    amount = Decimal(str(payment.amount)) - refunded
    if amount <= 0:
        return _error("Pembayaran ini sudah direfund", 400)

    # Selalu refund penuh (sisa), dana ditransfer manual oleh admin.
    refund = Refund(
        order_id=order.id,
        payment_id=payment.id,
        requested_by=requested_by,
        reason=reason.strip(),
        amount=amount,
        status="requested",
        refund_method="bank_transfer",
    )
    db.session.add(refund)
    db.session.commit()
    return jsonify({"status": "success", "message": "Permintaan refund berhasil dibuat",
                    "data": refund.to_dict()}), 201


@jwt_required()
def get_refunds():
    refunds = Refund.query.order_by(Refund.id.desc()).all()
    simulated = _simulated_refund_ids(refunds)
    data = [{**r.to_dict(), "is_simulated": str(r.id) in simulated} for r in refunds]
    return jsonify({"status": "success", "data": data}), 200


@jwt_required()
def get_refund(id):
    refund = db.session.get(Refund, id)
    if not refund or (get_jwt().get("role") == "user"
                      and refund.requested_by != get_current_user_id()):
        return _error("Refund tidak ditemukan", 404)
    data = refund.to_dict()
    data["is_simulated"] = str(refund.id) in _simulated_refund_ids([refund])
    return jsonify({"status": "success", "data": data}), 200


@jwt_required()
def approve_refund(id):
    reference = db.session.get(Refund, id)
    if not reference:
        return _error("Refund tidak ditemukan", 404)

    order = Order.query.filter_by(id=reference.order_id).with_for_update().first()
    refund = Refund.query.filter_by(id=id).with_for_update().populate_existing().first()
    if not order or not refund:
        return _error("Order atau refund tidak ditemukan", 404)
    if refund.status != "requested":
        return _error("Refund tidak dapat disetujui", 400, refund_status=refund.status)

    payments = _successful_payments(order.id)
    if refund.payment_id is not None:
        payment = next((p for p in payments if p.id == refund.payment_id), None)
    else:
        payment = payments[0] if len(payments) == 1 else None
    if not payment:
        return _error("Payment refund tidak pasti; cek manual", 409)
    if _needs_reconciliation(payment, refund.id):
        return _error("Cek dashboard Midtrans dulu: refund lama mungkin sudah terkirim", 409)

    before = _refunded_total(order.id, payment.id, len(payments))
    if before is None:
        return _error("Refund lama perlu rekonsiliasi terlebih dahulu", 409)
    if before + Decimal(str(refund.amount)) != Decimal(str(payment.amount)):
        return _error("Hanya refund penuh yang bisa disetujui. Tolak lalu ajukan ulang.", 400)

    tickets, quantities, categories = [], {}, []
    if payment.late_settlement_at is None:
        all_tickets = (
            Ticket.query.join(Ticket.order_item)
            .filter(OrderItem.order_id == order.id)
            .order_by(Ticket.id.asc())
            .with_for_update()
            .all()
        )
        ticket_ids = [t.id for t in all_tickets]
        checked_in = ticket_ids and Checkin.query.filter(
            Checkin.ticket_id.in_(ticket_ids)).first()
        if checked_in or any(t.status == "used" for t in all_tickets):
            return _error("Refund ditolak karena tiket sudah digunakan", 409)

        tickets = [t for t in all_tickets if t.status in ("issued", "transferred")]
        for ticket in tickets:
            key = ticket.order_item.ticket_category_id
            quantities[key] = quantities.get(key, 0) + 1
        categories = (
            TicketCategory.query
            .filter(TicketCategory.id.in_(list(quantities)))
            .order_by(TicketCategory.id.asc())
            .with_for_update()
            .all()
        )
        if any(c.sold < quantities[c.id] for c in categories):
            return _error("Kuota tiket tidak konsisten", 409)

    try:
        refund.payment_id = payment.id
        refund.status = "processed"
        refund.processed_by = get_current_user_id()
        refund.processed_at = datetime.utcnow()
        for ticket in tickets:
            ticket.status = "refunded"
        for category in categories:
            category.sold -= quantities[category.id]

        # Payment duplikat yang telat tidak boleh mengubah order yang sah.
        other_valid = any(p.id != payment.id and p.late_settlement_at is None
                          for p in payments)
        if payment.late_settlement_at is None or not other_valid:
            order.status = "refunded"
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception("Gagal menyimpan refund; refund_id=%s", id)
        return _error("Refund gagal disimpan, silakan coba lagi", 500)

    safe_notify(notify_refund_processed, refund, is_simulated=False)
    return jsonify({
        "status": "success",
        "message": "Refund disetujui dan tiket dinonaktifkan",
        "data": {"refund": refund.to_dict(), "order_status": order.status},
    }), 200


@jwt_required()
def reject_refund(id):
    refund = Refund.query.filter_by(id=id).with_for_update().first()
    if not refund:
        return _error("Refund tidak ditemukan", 404)
    if refund.status != "requested":
        return _error("Refund tidak dapat ditolak", 400, refund_status=refund.status)
    refund.status = "rejected"
    refund.processed_by = get_current_user_id()
    refund.processed_at = datetime.utcnow()
    db.session.commit()
    return jsonify({"status": "success", "message": "Refund berhasil ditolak",
                    "data": refund.to_dict()}), 200