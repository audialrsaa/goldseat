from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal

from flask import jsonify, request
from flask_jwt_extended import jwt_required, get_jwt
from sqlalchemy import func, select

from app.extensions import db

from app.models.event import Event
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.payment import Payment
from app.models.ticket import Ticket
from app.models.refund import Refund
from app.models.ticket_category import TicketCategory
from app.utils.auth import get_current_user_id


# =========================================================
# HELPER
# =========================================================

def _require_super_admin():
    """
    dashboard cuma boleh diakses super_admin.
    """

    claims = get_jwt()

    return claims.get("role") == "super_admin"


# =========================================================
# GET DASHBOARD STATS
# =========================================================
# endpoint: GET /api/admin/dashboard
#
# catatan:
# - controller order/ticket yang sudah ada di-scope per user,
#   jadi dashboard ini query langsung ke model, bukan lewat
#   fungsi controller lain.
# - kalau nanti butuh filter tanggal custom, tinggal terima
#   query param ?days=30 dan pakai itu buat range-nya.
# =========================================================

@jwt_required()
def get_dashboard_stats():

    if not _require_super_admin():

        return jsonify({
            "status": "error",
            "message": "Hanya super admin yang dapat mengakses dashboard ini"
        }), 403

    now = datetime.utcnow()

    last_30 = now - timedelta(days=30)
    prev_30 = now - timedelta(days=60)


    # =====================================================
    # TOTAL REVENUE (30 hari terakhir vs 30 hari sebelumnya)
    # =====================================================

    current_revenue = db.session.query(
        func.coalesce(func.sum(Order.total), 0)
    ).filter(
        Order.status == "paid",
        Order.created_at >= last_30
    ).scalar()

    previous_revenue = db.session.query(
        func.coalesce(func.sum(Order.total), 0)
    ).filter(
        Order.status == "paid",
        Order.created_at >= prev_30,
        Order.created_at < last_30
    ).scalar()

    if previous_revenue and previous_revenue > 0:
        revenue_growth = round(
            ((current_revenue - previous_revenue) / previous_revenue) * 100,
            1
        )
    else:
        revenue_growth = 0


    # =====================================================
    # EVENT AKTIF
    # =====================================================

    event_aktif = Event.query.filter_by(
        publish_status="published"
    ).count()

    event_baru_30_hari = Event.query.filter(
        Event.created_at >= last_30
    ).count()


    # =====================================================
    # TIKET TERJUAL
    # =====================================================

    tiket_terjual = Ticket.query.filter(
        Ticket.status.in_(["issued", "used"])
    ).count()

    tiket_30_hari = Ticket.query.filter(
        Ticket.status.in_(["issued", "used"]),
        Ticket.created_at >= last_30
    ).count()

    tiket_prev_30 = Ticket.query.filter(
        Ticket.status.in_(["issued", "used"]),
        Ticket.created_at >= prev_30,
        Ticket.created_at < last_30
    ).count()

    if tiket_prev_30 > 0:
        tiket_growth = round(
            ((tiket_30_hari - tiket_prev_30) / tiket_prev_30) * 100,
            1
        )
    else:
        tiket_growth = 0


    # =====================================================
    # REFUND DIPROSES
    # =====================================================

    refund_diproses = db.session.query(
        func.coalesce(func.sum(Refund.amount), 0)
    ).filter(
        Refund.status == "processed",
        Refund.processed_at >= last_30
    ).scalar()

    refund_prev = db.session.query(
        func.coalesce(func.sum(Refund.amount), 0)
    ).filter(
        Refund.status == "processed",
        Refund.processed_at >= prev_30,
        Refund.processed_at < last_30
    ).scalar()

    if refund_prev and refund_prev > 0:
        refund_growth = round(
            ((refund_diproses - refund_prev) / refund_prev) * 100,
            1
        )
    else:
        refund_growth = 0


    # =====================================================
    # GRAFIK PENJUALAN 7 HARI TERAKHIR
    # =====================================================

    grafik = []

    for i in range(6, -1, -1):

        day_start = (now - timedelta(days=i)).replace(
            hour=0, minute=0, second=0, microsecond=0
        )

        day_end = day_start + timedelta(days=1)

        total_hari = db.session.query(
            func.coalesce(func.sum(Order.total), 0)
        ).filter(
            Order.status == "paid",
            Order.created_at >= day_start,
            Order.created_at < day_end
        ).scalar()

        grafik.append({
            "label": day_start.strftime("%a"),
            "date": day_start.strftime("%Y-%m-%d"),
            "total": float(total_hari)
        })


    # =====================================================
    # AKTIVITAS TERBARU (gabungan order, event, refund)
    # =====================================================

    aktivitas = []

    recent_orders = Order.query.order_by(
        Order.created_at.desc()
    ).limit(5).all()

    for order in recent_orders:

        aktivitas.append({
            "type": "order",
            "message": f"Order #{order.order_number} {('dibayar' if order.status == 'paid' else order.status)}",
            "timestamp": order.created_at.isoformat()
        })

    recent_events = Event.query.order_by(
        Event.created_at.desc()
    ).limit(5).all()

    for event in recent_events:

        aktivitas.append({
            "type": "event",
            "message": f"Event baru \"{event.title}\" dibuat",
            "timestamp": event.created_at.isoformat() if event.created_at else None
        })

    recent_refunds = Refund.query.order_by(
        Refund.id.desc()
    ).limit(5).all()

    for refund in recent_refunds:

        label = "diajukan" if refund.status == "requested" else refund.status

        aktivitas.append({
            "type": "refund",
            "message": f"Refund #RF-{refund.id} {label}",
            "timestamp": (
                refund.processed_at.isoformat()
                if refund.processed_at
                else refund.id
            )
        })

    aktivitas = sorted(
        [a for a in aktivitas if isinstance(a["timestamp"], str)],
        key=lambda a: a["timestamp"],
        reverse=True
    )[:6]


    # =====================================================
    # RESPONSE
    # =====================================================

    return jsonify({
        "status": "success",
        "data": {
            "total_revenue": {
                "value": float(current_revenue),
                "growth_percent": revenue_growth
            },
            "event_aktif": {
                "value": event_aktif,
                "new_this_period": event_baru_30_hari
            },
            "tiket_terjual": {
                "value": tiket_terjual,
                "growth_percent": tiket_growth
            },
            "refund_diproses": {
                "value": float(refund_diproses),
                "growth_percent": refund_growth
            },
            "grafik_penjualan": grafik,
            "aktivitas_terbaru": aktivitas
        }
    }), 200


@jwt_required()
def get_event_manager_dashboard():
    manager_id = get_current_user_id()
    today = datetime.now(timezone.utc).date()

    try:
        end_date = date.fromisoformat(
            request.args.get("end_date") or today.isoformat()
        )
        start_date = date.fromisoformat(
            request.args.get("start_date")
            or (end_date - timedelta(days=6)).isoformat()
        )
    except ValueError:
        return jsonify({
            "status": "error",
            "message": "Format tanggal harus YYYY-MM-DD",
        }), 400

    if start_date > end_date or (end_date - start_date).days > 366:
        return jsonify({
            "status": "error",
            "message": "Rentang tanggal tidak valid atau melebihi 367 hari",
        }), 400

    events_query = Event.query.filter_by(created_by=manager_id)
    event_id = request.args.get("event_id")
    if event_id:
        try:
            event_id = int(event_id)
        except (TypeError, ValueError):
            return jsonify({
                "status": "error",
                "message": "Event ID tidak valid",
            }), 400
        events_query = events_query.filter_by(id=event_id)

    events = events_query.order_by(Event.id.asc()).all()
    if event_id and not events:
        return jsonify({
            "status": "error",
            "message": "Event tidak ditemukan",
        }), 404

    event_ids = [event.id for event in events]
    categories = (
        TicketCategory.query
        .filter(TicketCategory.event_id.in_(event_ids))
        .order_by(TicketCategory.id.asc())
        .all()
        if event_ids
        else []
    )
    category_ids = [category.id for category in categories]

    start_at = datetime.combine(start_date, time.min)
    end_at = datetime.combine(end_date + timedelta(days=1), time.min)
    active_ticket_statuses = ("issued", "transferred", "used")
    trend_rows = []
    category_ticket_counts = {}
    if category_ids:
        trend_rows = (
            db.session.query(
                func.date(Ticket.created_at).label("sale_date"),
                func.count(Ticket.id),
            )
            .join(OrderItem, Ticket.order_item_id == OrderItem.id)
            .filter(
                OrderItem.ticket_category_id.in_(category_ids),
                Ticket.status.in_(active_ticket_statuses),
                Ticket.created_at >= start_at,
                Ticket.created_at < end_at,
            )
            .group_by(func.date(Ticket.created_at))
            .all()
        )
        category_ticket_counts = dict(
            db.session.query(
                OrderItem.ticket_category_id,
                func.count(Ticket.id),
            )
            .join(Ticket, Ticket.order_item_id == OrderItem.id)
            .filter(
                OrderItem.ticket_category_id.in_(category_ids),
                Ticket.status.in_(active_ticket_statuses),
                Ticket.created_at >= start_at,
                Ticket.created_at < end_at,
            )
            .group_by(OrderItem.ticket_category_id)
            .all()
        )

    trend_by_date = {
        str(sale_date): int(count)
        for sale_date, count in trend_rows
        if sale_date is not None
    }

    manager_order_ids = (
        select(OrderItem.order_id)
        .join(TicketCategory, TicketCategory.id == OrderItem.ticket_category_id)
        .where(TicketCategory.event_id.in_(event_ids))
        .distinct()
    )
    payment_movements = []
    refund_movements = []
    order_ids = set()
    if event_ids:
        payment_movements = (
            db.session.query(Payment.order_id, Payment.amount, Payment.paid_at)
            .filter(
                Payment.order_id.in_(manager_order_ids),
                Payment.provider == "midtrans",
                Payment.status == "success",
                Payment.paid_at >= start_at,
                Payment.paid_at < end_at,
            )
            .all()
        )
        refund_movements = (
            db.session.query(Refund.order_id, Refund.amount, Refund.processed_at)
            .filter(
                Refund.order_id.in_(manager_order_ids),
                Refund.status == "processed",
                Refund.processed_at >= start_at,
                Refund.processed_at < end_at,
            )
            .all()
        )
        order_ids.update(row.order_id for row in payment_movements)
        order_ids.update(row.order_id for row in refund_movements)

    order_lines_by_order = {}
    if order_ids:
        order_lines = (
            db.session.query(
                OrderItem.order_id,
                OrderItem.ticket_category_id,
                OrderItem.price,
                OrderItem.qty,
            )
            .filter(OrderItem.order_id.in_(order_ids))
            .all()
        )
        for order_id_value, category_id_value, price, quantity in order_lines:
            order_lines_by_order.setdefault(order_id_value, []).append(
                (category_id_value, Decimal(str(price)) * Decimal(quantity))
            )

    allowed_category_ids = set(category_ids)
    category_revenue = {category.id: Decimal("0") for category in categories}
    revenue_by_date = {}
    movements = [
        (order_id_value, amount, paid_at, Decimal("1"))
        for order_id_value, amount, paid_at in payment_movements
    ] + [
        (order_id_value, amount, processed_at, Decimal("-1"))
        for order_id_value, amount, processed_at in refund_movements
    ]
    for order_id_value, amount, movement_at, direction in movements:
        lines = order_lines_by_order.get(order_id_value, [])
        order_subtotal = sum((line_total for _, line_total in lines), Decimal("0"))
        if order_subtotal <= 0 or movement_at is None:
            continue

        day_key = movement_at.date().isoformat()
        day_revenue = revenue_by_date.setdefault(day_key, Decimal("0"))
        signed_amount = Decimal(str(amount)) * direction
        for category_id_value, line_total in lines:
            if category_id_value not in allowed_category_ids:
                continue
            allocated = signed_amount * line_total / order_subtotal
            category_revenue[category_id_value] += allocated
            day_revenue += allocated
        revenue_by_date[day_key] = day_revenue

    daily_sales = []
    cursor = start_date
    while cursor <= end_date:
        key = cursor.isoformat()
        daily_sales.append({
            "date": key,
            "tickets_sold": trend_by_date.get(key, 0),
            "net_revenue": round(float(revenue_by_date.get(key, Decimal("0"))), 2),
        })
        cursor += timedelta(days=1)

    category_sales = [
        {
            "category_id": category.id,
            "event_id": category.event_id,
            "name": category.name,
            "tickets_sold": int(category_ticket_counts.get(category.id, 0)),
            "net_revenue": round(float(category_revenue[category.id]), 2),
        }
        for category in categories
    ]
    total_tickets_sold = sum(
        item["tickets_sold"] for item in category_sales
    )
    net_revenue = sum(category_revenue.values(), Decimal("0"))
    pending_refunds = (
        Refund.query.filter(
            Refund.order_id.in_(manager_order_ids),
            Refund.status == "requested",
        ).count()
        if event_ids
        else 0
    )

    return jsonify({
        "status": "success",
        "data": {
            "filters": {
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "event_id": event_id,
            },
            "events": [
                {"id": event.id, "title": event.title}
                for event in (
                    Event.query
                    .filter_by(created_by=manager_id)
                    .order_by(Event.id.asc())
                    .all()
                )
            ],
            "summary": {
                "net_revenue": round(float(net_revenue), 2),
                "tickets_sold": total_tickets_sold,
                "active_events": sum(
                    1 for event in events
                    if event.publish_status == "published"
                ),
                "pending_refunds": pending_refunds,
            },
            "sales_trend": daily_sales,
            "category_sales": category_sales,
        },
    }), 200