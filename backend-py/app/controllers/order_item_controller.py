from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_DOWN, ROUND_HALF_UP

from flask import request, jsonify

from flask_jwt_extended import jwt_required

from app.extensions import db

from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.order_voucher import OrderVoucher
from app.models.payment import Payment
from app.models.ticket_category import TicketCategory
from app.models.voucher import Voucher

from app.utils.auth import get_current_user_id


RUPIAH = Decimal("1")


def _round_rupiah(amount, rounding=ROUND_HALF_UP):
    return Decimal(str(amount)).quantize(RUPIAH, rounding=rounding)


def get_order_voucher_snapshots(order):
    snapshots = (
        OrderVoucher.query
        .filter_by(order_id=order.id)
        .order_by(OrderVoucher.voucher_id.asc())
        .all()
    )

    if not snapshots and order.voucher_id is not None:
        voucher = db.session.get(Voucher, order.voucher_id)
        if not voucher:
            raise ValueError("Voucher order tidak ditemukan")

        snapshot = OrderVoucher(
            order_id=order.id,
            voucher_id=voucher.id,
            voucher_code=voucher.code,
            discount_type=voucher.type,
            discount_value=voucher.discount,
            min_transaction=voucher.min_transaction or 0,
            max_discount=voucher.max_discount,
            event_id=voucher.event_id,
            allow_combination=voucher.allow_combination,
            discount_amount=order.discount_amount or 0,
            is_legacy_snapshot=True,
            applied_at=order.created_at,
        )
        db.session.add(snapshot)
        db.session.flush()
        snapshots = [snapshot]

    if snapshots:
        snapshot_ids = {snapshot.voucher_id for snapshot in snapshots}
        if (
            order.voucher_id is not None
            and order.voucher_id not in snapshot_ids
        ):
            raise ValueError("Voucher order tidak sesuai dengan snapshot")
        order.voucher_id = snapshots[0].voucher_id

    return snapshots


def order_can_be_modified(order):
    now = datetime.utcnow()
    if order.status == "pending" and order.expired_at and order.expired_at <= now:
        return False

    payments = Payment.query.filter_by(order_id=order.id).all()
    if order.status == "paid" or any(
        payment.status == "success" or payment.paid_at is not None
        for payment in payments
    ):
        return False

    midtrans_payments = [
        payment for payment in payments
        if payment.provider == "midtrans"
    ]
    if any(payment.status == "pending" for payment in midtrans_payments):
        return False

    snapshots = OrderVoucher.query.filter_by(order_id=order.id).all()
    has_legacy_pricing = (
        getattr(order, "legacy_pricing", False)
        or any(snapshot.is_legacy_snapshot for snapshot in snapshots)
        or (order.voucher_id is not None and not snapshots)
    )
    if has_legacy_pricing and payments:
        return False

    if order.status == "pending":
        return True

    if order.status == "cancelled":
        latest_payment = max(
            midtrans_payments,
            key=lambda payment: payment.id or 0,
            default=None,
        )
        return bool(
            latest_payment
            and latest_payment.status in ("failed", "expired")
        )

    return False


def reopen_order_for_edit(order):
    now = datetime.utcnow()
    if order.status == "cancelled":
        order.status = "pending"
        order.expired_at = now + timedelta(minutes=15)


def _allocate_general_discount(discount, balances):
    total_remaining = sum(balances.values(), Decimal("0"))
    discount = min(discount, total_remaining)
    if discount <= 0 or total_remaining <= 0:
        return {}

    allocations = {}
    allocated = Decimal("0")
    event_ids = sorted(balances)

    for event_id in event_ids:
        share = _round_rupiah(
            discount * balances[event_id] / total_remaining,
            rounding=ROUND_DOWN,
        )
        share = min(share, balances[event_id])
        allocations[event_id] = share
        allocated += share

    remainder = discount - allocated
    for event_id in event_ids:
        if remainder <= 0:
            break
        available = balances[event_id] - allocations[event_id]
        extra = min(available, remainder)
        allocations[event_id] += extra
        remainder -= extra

    return allocations


def _snapshot_discount(snapshot, remaining):
    value = Decimal(str(snapshot.discount_value))
    if value <= 0:
        raise ValueError("Nilai diskon voucher tidak valid")

    if snapshot.discount_type == "percentage":
        if value > 100:
            raise ValueError("Diskon persentase tidak boleh lebih dari 100%")
        discount = _round_rupiah(remaining * value / Decimal("100"))
    elif snapshot.discount_type == "fixed":
        discount = _round_rupiah(value)
    else:
        raise ValueError("Tipe voucher tidak valid")

    if snapshot.max_discount is not None:
        maximum = _round_rupiah(
            snapshot.max_discount,
            rounding=ROUND_DOWN,
        )
        discount = min(discount, maximum)

    return min(max(discount, Decimal("0")), remaining)


def calculate_order_event_subtotals(items):
    event_subtotals = defaultdict(lambda: Decimal("0"))
    for item in items:
        if item.price is None:
            raise ValueError("Harga order item tidak tersedia")
        if item.qty <= 0:
            raise ValueError("Quantity order item harus lebih dari 0")
        if Decimal(str(item.price)) < 0:
            raise ValueError("Harga order item tidak boleh negatif")

        category = db.session.get(TicketCategory, item.ticket_category_id)
        if not category:
            raise ValueError("Kategori tiket order tidak ditemukan")

        event_subtotals[category.event_id] += (
            Decimal(str(item.price)) * item.qty
        )

    return {
        event_id: _round_rupiah(amount)
        for event_id, amount in event_subtotals.items()
    }


# =========================================================
# HELPER
# HITUNG ULANG TOTAL ORDER
# =========================================================

def recalculate_order_total(order):

    db.session.query(Order.id).filter_by(
        id=order.id
    ).with_for_update().first()

    payment_history = Payment.query.filter_by(
        order_id=order.id
    ).all()

    if any(
        payment.provider == "midtrans" and payment.status == "pending"
        for payment in payment_history
    ):
        raise ValueError(
            "Order tidak dapat diubah setelah sesi pembayaran Midtrans dibuat"
        )

    if order.status == "paid" or any(
        payment.status == "success" or payment.paid_at is not None
        for payment in payment_history
    ):
        raise ValueError(
            "Order tidak dapat dihitung ulang setelah pembayaran berhasil"
        )

    existing_snapshots = OrderVoucher.query.filter_by(
        order_id=order.id
    ).all()
    has_legacy_voucher = (
        getattr(order, "legacy_pricing", False)
        or
        any(snapshot.is_legacy_snapshot for snapshot in existing_snapshots)
        or (
            order.voucher_id is not None
            and not existing_snapshots
        )
    )
    if has_legacy_voucher and payment_history:
        raise ValueError(
            "Order lama dengan riwayat pembayaran tidak dapat dihitung ulang"
        )

    snapshots = get_order_voucher_snapshots(order)
    items = OrderItem.query.filter_by(order_id=order.id).all()

    event_subtotals = calculate_order_event_subtotals(items)
    subtotal = sum(event_subtotals.values(), Decimal("0"))
    balances = dict(event_subtotals)

    if not items:
        for snapshot in snapshots:
            snapshot.discount_amount = Decimal("0")
        order.total = Decimal("0")
        order.discount_amount = Decimal("0")
        return {
            "subtotal": Decimal("0"),
            "discount_amount": Decimal("0"),
            "total": Decimal("0"),
            "vouchers": snapshots,
        }

    if len(snapshots) > 1 and not all(
        snapshot.allow_combination for snapshot in snapshots
    ):
        raise ValueError("Voucher tidak dapat digabung dengan voucher lain")

    legacy_snapshots = [
        snapshot for snapshot in snapshots if snapshot.is_legacy_snapshot
    ]
    if legacy_snapshots and (
        len(snapshots) != 1 or len(legacy_snapshots) != 1
    ):
        raise ValueError("Voucher lama tidak dapat digabung dengan voucher lain")

    today = datetime.utcnow().date()
    for snapshot in snapshots:
        if snapshot.is_legacy_snapshot:
            continue

        voucher = db.session.get(Voucher, snapshot.voucher_id)
        if not voucher:
            raise ValueError("Voucher order tidak ditemukan")
        if voucher.status != "active":
            raise ValueError("Voucher tidak aktif")
        if today < voucher.start_date:
            raise ValueError("Voucher belum dapat digunakan")
        if today > voucher.end_date:
            raise ValueError("Voucher sudah tidak berlaku")
        if voucher.quota <= 0:
            raise ValueError("Quota voucher sudah habis")

        eligible_subtotal = (
            event_subtotals.get(snapshot.event_id, Decimal("0"))
            if snapshot.event_id is not None
            else subtotal
        )
        if (
            snapshot.event_id is not None
            and snapshot.event_id not in event_subtotals
        ):
            raise ValueError("Voucher tidak berlaku untuk event ini")
        if eligible_subtotal < Decimal(str(snapshot.min_transaction or 0)):
            raise ValueError(
                "Minimum transaksi untuk voucher "
                f"adalah {snapshot.min_transaction}"
            )

    ordered_snapshots = sorted(
        snapshots,
        key=lambda snapshot: (
            0 if snapshot.discount_type == "percentage" else 1,
            snapshot.voucher_id,
        ),
    )
    for snapshot in ordered_snapshots:
        if snapshot.is_legacy_snapshot:
            remaining = sum(balances.values(), Decimal("0"))
            discount = min(
                _round_rupiah(snapshot.discount_amount or 0),
                remaining,
            )
            allocations = _allocate_general_discount(discount, balances)
        else:
            if snapshot.event_id is None:
                remaining = sum(balances.values(), Decimal("0"))
                discount = _snapshot_discount(snapshot, remaining)
                allocations = _allocate_general_discount(discount, balances)
            else:
                remaining = balances.get(snapshot.event_id, Decimal("0"))
                discount = _snapshot_discount(snapshot, remaining)
                allocations = {
                    snapshot.event_id: discount
                } if discount > 0 else {}

        for event_id, amount in allocations.items():
            balances[event_id] -= amount
        snapshot.discount_amount = sum(
            allocations.values(),
            Decimal("0"),
        )

    final_total = max(
        sum(balances.values(), Decimal("0")),
        Decimal("0"),
    )
    discount_amount = subtotal - final_total
    order.voucher_id = snapshots[0].voucher_id if snapshots else None
    order.discount_amount = discount_amount
    order.total = final_total

    return {
        "subtotal": subtotal,
        "discount_amount": discount_amount,
        "total": final_total,
        "vouchers": snapshots,
    }


# =========================================================
# CREATE ORDER ITEM
# =========================================================

@jwt_required()
def create_order_item():

    user_id = get_current_user_id()

    data = request.get_json() or {}

    order_id = data.get(
        "order_id"
    )

    ticket_category_id = data.get(
        "ticket_category_id"
    )

    qty = data.get(
        "qty"
    )

    # =====================================================
    # VALIDASI
    # =====================================================

    if not order_id:

        return jsonify({
            "status": "error",
            "message": "Order ID wajib diisi"
        }), 400

    if not ticket_category_id:

        return jsonify({
            "status": "error",
            "message": (
                "Ticket category ID wajib diisi"
            )
        }), 400

    if qty is None:

        return jsonify({
            "status": "error",
            "message": "Quantity wajib diisi"
        }), 400

    # =====================================================
    # PARSE QTY
    # =====================================================

    try:

        qty = int(qty)

    except (
        TypeError,
        ValueError
    ):

        return jsonify({
            "status": "error",
            "message": (
                "Quantity harus berupa angka"
            )
        }), 400

    if qty <= 0:

        return jsonify({
            "status": "error",
            "message": (
                "Quantity minimal 1"
            )
        }), 400

    # =====================================================
    # CEK ORDER
    # =====================================================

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
    # CEK OWNER
    # =====================================================

    if str(order.user_id) != str(user_id):

        return jsonify({
            "status": "error",
            "message": (
                "Anda tidak memiliki order ini"
            )
        }), 403

    # =====================================================
    # ORDER HARUS PENDING
    # =====================================================

    if not order_can_be_modified(order):

        return jsonify({
            "status": "error",
            "message": (
                "Order sudah tidak dapat diubah"
            ),
            "order_status": order.status
        }), 400

    # =====================================================
    # CEK TICKET CATEGORY
    # =====================================================

    ticket_category = (
        TicketCategory.query
        .filter_by(id=ticket_category_id)
        .with_for_update()
        .populate_existing()
        .first()
    )

    if not ticket_category:

        return jsonify({
            "status": "error",
            "message": (
                "Ticket category tidak ditemukan"
            )
        }), 404

    # =====================================================
    # CEK ACTIVE
    # =====================================================

    if not ticket_category.active:

        return jsonify({
            "status": "error",
            "message": (
                f"Tiket {ticket_category.name} "
                "sedang tidak aktif"
            )
        }), 400

    # =====================================================
    # CEK STOCK
    # =====================================================

    available_stock = (
        ticket_category.stock
        - ticket_category.sold
        - ticket_category.reserved
    )
    existing_qty = sum(
        item.qty
        for item in OrderItem.query.filter_by(
            order_id=order.id,
            ticket_category_id=ticket_category.id,
        ).all()
    )
    available_stock -= existing_qty

    if qty > available_stock:

        return jsonify({
            "status": "error",
            "message": (
                f"Stok {ticket_category.name} "
                "tidak mencukupi"
            ),
            "available_stock": available_stock
        }), 400

    # =====================================================
    # AMBIL HARGA DARI DATABASE
    # =====================================================

    price = ticket_category.price

    if price is None:

        return jsonify({
            "status": "error",
            "message": (
                "Harga ticket category "
                "tidak tersedia"
            )
        }), 400

    # =====================================================
    # CREATE ORDER ITEM
    # =====================================================

    order_item = OrderItem(

        order_id=order.id,

        ticket_category_id=(
            ticket_category.id
        ),

        qty=qty,

        # SNAPSHOT HARGA
        price=price
    )

    db.session.add(
        order_item
    )

    # =====================================================
    # FLUSH
    # Supaya item tersedia saat
    # menghitung ulang order.
    # =====================================================

    db.session.flush()

    # =====================================================
    # HITUNG ULANG TOTAL
    # =====================================================

    try:

        reopen_order_for_edit(order)
        totals = recalculate_order_total(
            order
        )

    except ValueError as e:

        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": str(e)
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
            "message": (
                "Gagal membuat order item"
            ),
            "error": str(e)
        }), 500

    # =====================================================
    # RESPONSE
    # =====================================================

    return jsonify({

        "status": "success",

        "message": (
            "Order item berhasil dibuat"
        ),

        "data": {

            "order_item":
                order_item.to_dict(),

            "order": {
                "id": order.id,
                "subtotal": float(
                    totals["subtotal"]
                ),
                "discount_amount": float(
                    totals["discount_amount"]
                ),
                "total": float(
                    totals["total"]
                )
            }
        }

    }), 201


# =========================================================
# GET ALL ORDER ITEMS
# =========================================================

@jwt_required()
def get_order_items():

    user_id = get_current_user_id()

    order_items = (
        OrderItem.query
        .join(Order)
        .filter(
            Order.user_id == user_id
        )
        .order_by(
            OrderItem.id.desc()
        )
        .all()
    )

    return jsonify({

        "status": "success",

        "data": [
            item.to_dict()
            for item in order_items
        ]

    }), 200


# =========================================================
# GET ORDER ITEMS BY ORDER
# =========================================================

@jwt_required()
def get_order_items_by_order(
    order_id
):

    user_id = get_current_user_id()

    # =====================================================
    # CEK ORDER
    # =====================================================

    order = db.session.get(
        Order,
        order_id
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
            "message": (
                "Anda tidak memiliki order ini"
            )
        }), 403

    # =====================================================
    # AMBIL ITEMS
    # =====================================================

    items = (
        OrderItem.query
        .filter_by(
            order_id=order.id
        )
        .order_by(
            OrderItem.id.asc()
        )
        .all()
    )

    return jsonify({

        "status": "success",

        "data": [
            item.to_dict()
            for item in items
        ]

    }), 200


# =========================================================
# GET DETAIL
# =========================================================

@jwt_required()
def get_order_item(id):

    user_id = get_current_user_id()

    order_item = db.session.get(
        OrderItem,
        id
    )

    if not order_item:

        return jsonify({
            "status": "error",
            "message": (
                "Order item tidak ditemukan"
            )
        }), 404

    # =====================================================
    # CEK ORDER
    # =====================================================

    order = order_item.order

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
            "message": (
                "Anda tidak memiliki "
                "order item ini"
            )
        }), 403

    return jsonify({

        "status": "success",

        "data": order_item.to_dict()

    }), 200


# =========================================================
# UPDATE ORDER ITEM
# =========================================================

@jwt_required()
def update_order_item(id):

    user_id = get_current_user_id()

    order_item = db.session.get(
        OrderItem,
        id
    )

    if not order_item:

        return jsonify({
            "status": "error",
            "message": (
                "Order item tidak ditemukan"
            )
        }), 404

    # =====================================================
    # CEK ORDER
    # =====================================================

    order = (
        Order.query
        .filter_by(id=order_item.order_id)
        .with_for_update()
        .first()
    )

    if not order:

        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    order_item = (
        OrderItem.query
        .filter_by(id=id)
        .with_for_update()
        .populate_existing()
        .first()
    )
    if not order_item:
        return jsonify({
            "status": "error",
            "message": "Order item tidak ditemukan",
        }), 404

    # =====================================================
    # CEK OWNER
    # =====================================================

    if str(order.user_id) != str(user_id):

        return jsonify({
            "status": "error",
            "message": (
                "Anda tidak memiliki "
                "order item ini"
            )
        }), 403

    # =====================================================
    # ORDER HARUS PENDING
    # =====================================================

    if not order_can_be_modified(order):

        return jsonify({
            "status": "error",
            "message": (
                "Order item tidak dapat diubah"
            ),
            "order_status": order.status
        }), 400

    data = request.get_json() or {}

    # =====================================================
    # PRICE TIDAK BOLEH DARI FRONTEND
    # =====================================================

    if "price" in data:

        return jsonify({
            "status": "error",
            "message": (
                "Price tidak dapat "
                "diubah langsung"
            )
        }), 400

    # =====================================================
    # UPDATE CATEGORY
    # =====================================================

    new_ticket_category = None

    if "ticket_category_id" in data:

        ticket_category_id = data.get(
            "ticket_category_id"
        )

        if not ticket_category_id:

            return jsonify({
                "status": "error",
                "message": (
                    "Ticket category ID "
                    "tidak boleh kosong"
                )
            }), 400

        new_ticket_category = (
            TicketCategory.query
            .filter_by(id=ticket_category_id)
            .with_for_update()
            .populate_existing()
            .first()
        )

        if not new_ticket_category:

            return jsonify({
                "status": "error",
                "message": (
                    "Ticket category "
                    "tidak ditemukan"
                )
            }), 404

        if not new_ticket_category.active:

            return jsonify({
                "status": "error",
                "message": (
                    f"Tiket "
                    f"{new_ticket_category.name} "
                    "sedang tidak aktif"
                )
            }), 400

    else:

        new_ticket_category = (
            TicketCategory.query
            .filter_by(id=order_item.ticket_category_id)
            .with_for_update()
            .populate_existing()
            .first()
        )

    # =====================================================
    # QTY
    # =====================================================

    new_qty = order_item.qty

    if "qty" in data:

        qty = data.get(
            "qty"
        )

        try:

            qty = int(qty)

        except (
            TypeError,
            ValueError
        ):

            return jsonify({
                "status": "error",
                "message": (
                    "Quantity harus "
                    "berupa angka"
                )
            }), 400

        if qty <= 0:

            return jsonify({
                "status": "error",
                "message": (
                    "Quantity minimal 1"
                )
            }), 400

        new_qty = qty

    # =====================================================
    # CEK CATEGORY
    # =====================================================

    if not new_ticket_category:

        return jsonify({
            "status": "error",
            "message": (
                "Ticket category "
                "tidak ditemukan"
            )
        }), 404

    # =====================================================
    # CEK STOCK
    # =====================================================

    available_stock = (
        new_ticket_category.stock
        - new_ticket_category.sold
        - new_ticket_category.reserved
    )
    if new_ticket_category.id == order_item.ticket_category_id:
        other_order_qty = sum(
            item.qty
            for item in OrderItem.query.filter(
                OrderItem.order_id == order.id,
                OrderItem.ticket_category_id == new_ticket_category.id,
                OrderItem.id != order_item.id,
            ).all()
        )
    else:
        other_order_qty = sum(
            item.qty
            for item in OrderItem.query.filter_by(
                order_id=order.id,
                ticket_category_id=new_ticket_category.id,
            ).all()
        )
    available_stock -= other_order_qty

    if new_qty > available_stock:

        return jsonify({
            "status": "error",
            "message": (
                f"Stok "
                f"{new_ticket_category.name} "
                "tidak mencukupi"
            ),
            "available_stock": available_stock
        }), 400

    # =====================================================
    # UPDATE
    # =====================================================

    order_item.ticket_category_id = (
        new_ticket_category.id
    )

    # SNAPSHOT HARGA TERBARU
    order_item.price = (
        new_ticket_category.price
    )

    order_item.qty = new_qty

    # =====================================================
    # FLUSH
    # =====================================================

    db.session.flush()

    # =====================================================
    # HITUNG ULANG ORDER
    # =====================================================

    try:

        reopen_order_for_edit(order)
        totals = recalculate_order_total(
            order
        )

    except ValueError as e:

        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": str(e)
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
            "message": (
                "Gagal mengupdate "
                "order item"
            ),
            "error": str(e)
        }), 500

    # =====================================================
    # RESPONSE
    # =====================================================

    return jsonify({

        "status": "success",

        "message": (
            "Order item berhasil diupdate"
        ),

        "data": {

            "order_item":
                order_item.to_dict(),

            "order": {
                "id": order.id,
                "subtotal": float(
                    totals["subtotal"]
                ),
                "discount_amount": float(
                    totals["discount_amount"]
                ),
                "total": float(
                    totals["total"]
                )
            }
        }

    }), 200


# =========================================================
# DELETE ORDER ITEM
# =========================================================

@jwt_required()
def delete_order_item(id):

    user_id = get_current_user_id()

    order_item = db.session.get(
        OrderItem,
        id
    )

    if not order_item:

        return jsonify({
            "status": "error",
            "message": (
                "Order item tidak ditemukan"
            )
        }), 404

    # =====================================================
    # CEK ORDER
    # =====================================================

    order = (
        Order.query
        .filter_by(id=order_item.order_id)
        .with_for_update()
        .first()
    )

    if not order:

        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    order_item = (
        OrderItem.query
        .filter_by(id=id)
        .with_for_update()
        .populate_existing()
        .first()
    )
    if not order_item:
        return jsonify({
            "status": "error",
            "message": "Order item tidak ditemukan",
        }), 404

    # =====================================================
    # CEK OWNER
    # =====================================================

    if str(order.user_id) != str(user_id):

        return jsonify({
            "status": "error",
            "message": (
                "Anda tidak memiliki "
                "order item ini"
            )
        }), 403

    # =====================================================
    # ORDER HARUS PENDING
    # =====================================================

    if not order_can_be_modified(order):

        return jsonify({
            "status": "error",
            "message": (
                "Order item tidak dapat dihapus"
            ),
            "order_status": order.status
        }), 400

    # =====================================================
    # DELETE
    # =====================================================

    db.session.delete(
        order_item
    )

    # =====================================================
    # FLUSH
    # =====================================================

    db.session.flush()

    # =====================================================
    # HITUNG ULANG ORDER
    # =====================================================

    try:

        reopen_order_for_edit(order)
        totals = recalculate_order_total(
            order
        )

    except ValueError as e:

        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": str(e)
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
            "message": (
                "Gagal menghapus "
                "order item"
            ),
            "error": str(e)
        }), 500

    # =====================================================
    # RESPONSE
    # =====================================================

    return jsonify({

        "status": "success",

        "message": (
            "Order item berhasil dihapus"
        ),

        "data": {

            "order": {
                "id": order.id,
                "subtotal": float(
                    totals["subtotal"]
                ),
                "discount_amount": float(
                    totals["discount_amount"]
                ),
                "total": float(
                    totals["total"]
                )
            }
        }

    }), 200