from datetime import datetime

from app.extensions import db
from app.models.order import Order
from app.models.payment import Payment
from app.services.reservation_service import release_payment_reservations


def expire_pending_orders(*, order_id=None, user_id=None, limit=200, now=None):
    now = now or datetime.utcnow()
    query = Order.query.filter(
        Order.status == "pending",
        Order.expired_at.isnot(None),
        Order.expired_at <= now,
    )
    if order_id is not None:
        query = query.filter(Order.id == order_id)
    if user_id is not None:
        query = query.filter(Order.user_id == user_id)

    orders = (
        query.order_by(Order.id.asc())
        .limit(limit)
        .with_for_update()
        .all()
    )
    if not orders:
        return 0

    try:
        for order in orders:
            order.status = "expired"
            payments = (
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
            for payment in payments:
                payment.status = "expired"
                raw_response = (
                    dict(payment.raw_response)
                    if isinstance(payment.raw_response, dict)
                    else {}
                )
                raw_response["local_expiration"] = True
                payment.raw_response = raw_response

            release_payment_reservations(order.id)

        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    return len(orders)
