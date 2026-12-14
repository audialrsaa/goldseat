from collections import defaultdict
from datetime import datetime

from sqlalchemy import func, or_, update

from app.extensions import db
from app.models.order_item import OrderItem
from app.models.order_voucher import OrderVoucher
from app.models.ticket_category import TicketCategory
from app.models.ticket_reservation import TicketReservation
from app.models.voucher import Voucher
from app.models.voucher_claim import VoucherClaim


def _order_items(order):
    items = (
        OrderItem.query
        .filter_by(order_id=order.id)
        .order_by(OrderItem.id.asc())
        .all()
    )
    if not items:
        raise ValueError("Order tidak memiliki item tiket")
    if any(item.qty is None or item.qty <= 0 for item in items):
        raise ValueError("Quantity order item tidak valid")
    return items


def _new_voucher_snapshots(order):
    snapshots = (
        OrderVoucher.query
        .filter_by(order_id=order.id)
        .order_by(OrderVoucher.voucher_id.asc())
        .all()
    )
    if any(snapshot.is_legacy_snapshot for snapshot in snapshots):
        if len(snapshots) != 1:
            raise ValueError("Voucher lama tidak dapat digabung")
        return []
    if len(snapshots) > 1 and not all(
        snapshot.allow_combination for snapshot in snapshots
    ):
        raise ValueError("Voucher tidak dapat digabung")
    return snapshots


def reserve_payment_inventory(order, payment):
    items = _order_items(order)
    item_quantities = defaultdict(int)
    for item in items:
        item_quantities[item.ticket_category_id] += item.qty

    categories = (
        TicketCategory.query
        .filter(TicketCategory.id.in_(sorted(item_quantities)))
        .order_by(TicketCategory.id.asc())
        .with_for_update()
        .populate_existing()
        .all()
    )
    categories_by_id = {category.id: category for category in categories}
    if len(categories_by_id) != len(item_quantities):
        raise ValueError("Kategori tiket order tidak ditemukan")

    now = datetime.utcnow()
    for category_id, qty in item_quantities.items():
        category = categories_by_id[category_id]
        if not category.active:
            raise ValueError(f"Tiket {category.name} sedang tidak aktif")
        if category.sale_start_at and category.sale_start_at > now:
            raise ValueError(f"Penjualan tiket {category.name} belum dimulai")
        if category.sale_end_at and category.sale_end_at < now:
            raise ValueError(f"Penjualan tiket {category.name} sudah berakhir")

        result = db.session.execute(
            update(TicketCategory)
            .where(
                TicketCategory.id == category_id,
                TicketCategory.active.is_(True),
                (
                    TicketCategory.stock
                    - TicketCategory.sold
                    - TicketCategory.reserved
                ) >= qty,
            )
            .values(
                reserved=TicketCategory.reserved + qty,
            )
            .execution_options(synchronize_session=False)
        )
        if result.rowcount != 1:
            raise ValueError(f"Kuota tiket {category.name} sudah habis")
        db.session.expire(category, ["reserved"])

    snapshots = _new_voucher_snapshots(order)
    vouchers = (
        Voucher.query
        .filter(Voucher.id.in_([s.voucher_id for s in snapshots]))
        .order_by(Voucher.id.asc())
        .with_for_update()
        .populate_existing()
        .all()
    )
    vouchers_by_id = {voucher.id: voucher for voucher in vouchers}
    if len(vouchers_by_id) != len(snapshots):
        raise ValueError("Voucher order tidak ditemukan")

    existing_claims = {}
    for snapshot in snapshots:
        voucher = vouchers_by_id[snapshot.voucher_id]
        if voucher.status != "active":
            raise ValueError("Voucher tidak aktif")
        today = now.date()
        if today < voucher.start_date or today > voucher.end_date:
            raise ValueError("Voucher sudah tidak berlaku")
        if voucher.quota <= 0:
            raise ValueError("Quota voucher sudah habis")

        claim = (
            VoucherClaim.query
            .filter_by(voucher_id=voucher.id, order_id=order.id)
            .with_for_update()
            .first()
        )
        existing_claims[voucher.id] = claim
        if claim and claim.status not in ("released", "reserved"):
            raise ValueError("Voucher order ini sudah pernah digunakan")
        if claim and claim.status == "reserved" and claim.payment_id != payment.id:
            raise ValueError("Voucher sedang direservasi oleh sesi pembayaran lain")

        active_claim_count = (
            db.session.query(func.count(VoucherClaim.id))
            .filter(
                VoucherClaim.voucher_id == voucher.id,
                VoucherClaim.status.in_(("reserved", "redeemed", "legacy")),
                or_(
                    VoucherClaim.order_id.is_(None),
                    VoucherClaim.order_id != order.id,
                ),
            )
            .scalar()
        )
        if active_claim_count >= voucher.quota:
            raise ValueError("Quota voucher sudah habis")

    for item in items:
        db.session.add(TicketReservation(
            payment_id=payment.id,
            order_id=order.id,
            order_item_id=item.id,
            ticket_category_id=item.ticket_category_id,
            qty=item.qty,
            status="reserved",
        ))

    for snapshot in snapshots:
        claim = existing_claims[snapshot.voucher_id]
        if claim is None:
            claim = VoucherClaim(
                voucher_id=snapshot.voucher_id,
                user_id=order.user_id,
                order_id=order.id,
            )
            db.session.add(claim)
        claim.payment_id = payment.id
        claim.status = "reserved"
        claim.used_at = None

    db.session.flush()


def payment_has_complete_reservations(order, payment):
    try:
        expected_items = {
            item.id: (item.ticket_category_id, item.qty)
            for item in _order_items(order)
        }
        expected_vouchers = {
            snapshot.voucher_id
            for snapshot in _new_voucher_snapshots(order)
        }
    except ValueError:
        return False

    reservations = (
        TicketReservation.query
        .filter_by(
            payment_id=payment.id,
            order_id=order.id,
            status="reserved",
        )
        .all()
    )
    actual_items = {
        row.order_item_id: (row.ticket_category_id, row.qty)
        for row in reservations
    }
    if actual_items != expected_items:
        return False

    claims = (
        VoucherClaim.query
        .filter_by(
            order_id=order.id,
            payment_id=payment.id,
            status="reserved",
        )
        .all()
    )
    return {claim.voucher_id for claim in claims} == expected_vouchers


def confirm_payment_reservations(order, payment):
    if order.status != "pending":
        return False, "order_not_pending"
    if order.expired_at and order.expired_at < datetime.utcnow():
        return False, "order_expired"

    expected_items = {
        item.id: (item.ticket_category_id, item.qty)
        for item in _order_items(order)
    }
    reservations = (
        TicketReservation.query
        .filter_by(
            payment_id=payment.id,
            order_id=order.id,
            status="reserved",
        )
        .order_by(TicketReservation.ticket_category_id.asc())
        .with_for_update()
        .all()
    )
    actual_items = {
        row.order_item_id: (row.ticket_category_id, row.qty)
        for row in reservations
    }
    if actual_items != expected_items:
        return False, "ticket_reservation_missing_or_mismatched"

    expected_vouchers = {
        snapshot.voucher_id
        for snapshot in _new_voucher_snapshots(order)
    }
    claims = (
        VoucherClaim.query
        .filter_by(
            order_id=order.id,
            payment_id=payment.id,
            status="reserved",
        )
        .order_by(VoucherClaim.voucher_id.asc())
        .with_for_update()
        .all()
    )
    if {claim.voucher_id for claim in claims} != expected_vouchers:
        return False, "voucher_reservation_missing_or_mismatched"

    quantities = defaultdict(int)
    for reservation in reservations:
        quantities[reservation.ticket_category_id] += reservation.qty

    categories = (
        TicketCategory.query
        .filter(TicketCategory.id.in_(sorted(quantities)))
        .order_by(TicketCategory.id.asc())
        .with_for_update()
        .populate_existing()
        .all()
    )
    for category in categories:
        qty = quantities[category.id]
        result = db.session.execute(
            update(TicketCategory)
            .where(
                TicketCategory.id == category.id,
                TicketCategory.reserved >= qty,
            )
            .values(
                reserved=TicketCategory.reserved - qty,
                sold=TicketCategory.sold + qty,
            )
            .execution_options(synchronize_session=False)
        )
        if result.rowcount != 1:
            raise RuntimeError(
                f"Counter reservasi tiket tidak konsisten: kategori {category.id}"
            )
        db.session.expire(category, ["reserved", "sold"])

    for reservation in reservations:
        reservation.status = "confirmed"
    for claim in claims:
        claim.status = "redeemed"
        claim.used_at = datetime.utcnow()

    return True, None


def release_payment_reservations(order_id, payment_id=None):
    query = TicketReservation.query.filter_by(
        order_id=order_id,
        status="reserved",
    )
    claim_query = VoucherClaim.query.filter_by(
        order_id=order_id,
        status="reserved",
    )
    if payment_id is not None:
        query = query.filter_by(payment_id=payment_id)
        claim_query = claim_query.filter_by(payment_id=payment_id)

    reservations = (
        query
        .order_by(
            TicketReservation.ticket_category_id.asc(),
            TicketReservation.id.asc(),
        )
        .with_for_update()
        .all()
    )
    claims = (
        claim_query
        .order_by(VoucherClaim.voucher_id.asc())
        .with_for_update()
        .all()
    )
    quantities = defaultdict(int)
    for reservation in reservations:
        quantities[reservation.ticket_category_id] += reservation.qty

    categories = (
        TicketCategory.query
        .filter(TicketCategory.id.in_(sorted(quantities)))
        .order_by(TicketCategory.id.asc())
        .with_for_update()
        .populate_existing()
        .all()
    )
    for category in categories:
        qty = quantities[category.id]
        result = db.session.execute(
            update(TicketCategory)
            .where(
                TicketCategory.id == category.id,
                TicketCategory.reserved >= qty,
            )
            .values(reserved=TicketCategory.reserved - qty)
            .execution_options(synchronize_session=False)
        )
        if result.rowcount != 1:
            raise RuntimeError(
                f"Counter reservasi tiket tidak konsisten: kategori {category.id}"
            )
        db.session.expire(category, ["reserved"])

    for reservation in reservations:
        reservation.status = "released"
    for claim in claims:
        claim.status = "released"

    return len(reservations), len(claims)
