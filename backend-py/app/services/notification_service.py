from datetime import datetime, timedelta
import hashlib
import json

from flask import current_app, has_app_context
from sqlalchemy import func

from app.extensions import db
from app.models.event import Event
from app.models.notification import Notification
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.role import Role
from app.models.ticket import Ticket
from app.models.ticket_category import TicketCategory
from app.models.user import User
from app.utils.event_time import jakarta_now


# =========================================================
# NOTIFICATION TYPES
# =========================================================

NOTIFICATION_TYPE_NEW_EVENT = "new_event"
NOTIFICATION_TYPE_PAYMENT_SUCCESS = "payment_success"
NOTIFICATION_TYPE_REFUND = "refund"
NOTIFICATION_TYPE_TICKET_ISSUED = "ticket_issued"
NOTIFICATION_TYPE_EVENT_REMINDER = "event_reminder"
NOTIFICATION_TYPE_EVENT_CANCELLED = "event_cancelled"
NOTIFICATION_TYPE_EVENT_UPDATED = "event_updated"

VALID_NOTIFICATION_TYPES = {
    NOTIFICATION_TYPE_NEW_EVENT,
    NOTIFICATION_TYPE_PAYMENT_SUCCESS,
    NOTIFICATION_TYPE_REFUND,
    NOTIFICATION_TYPE_TICKET_ISSUED,
    NOTIFICATION_TYPE_EVENT_REMINDER,
    NOTIFICATION_TYPE_EVENT_CANCELLED,
    NOTIFICATION_TYPE_EVENT_UPDATED,
}


# =========================================================
# INTERNAL HELPERS
# =========================================================

def _get_dialect_name():
    try:
        bind = db.session.get_bind()
        if bind is not None and bind.dialect is not None:
            return bind.dialect.name
    except Exception:
        pass
    return None


def _build_payload(data=None, dedupe_key=None):
    payload = dict(data) if isinstance(data, dict) else {}
    if dedupe_key:
        payload["dedupe_key"] = str(dedupe_key)
    return payload or None


def _normalize_user_ids(user_ids):
    seen = set()
    normalized = []
    for raw_id in user_ids or []:
        if raw_id is None:
            continue
        try:
            uid = int(raw_id)
        except (TypeError, ValueError):
            continue
        if uid > 0 and uid not in seen:
            seen.add(uid)
            normalized.append(uid)
    return normalized


def _existing_dedupe_user_ids(user_ids, notif_type, dedupe_key):
    if not dedupe_key or not user_ids:
        return set()

    dedupe_str = str(dedupe_key)
    target_ids = set(user_ids)
    existing_ids = set()

    for pending in getattr(db.session, "new", ()):
        if (
            isinstance(pending, Notification)
            and pending.user_id in target_ids
            and pending.type == notif_type
            and isinstance(pending.data, dict)
            and str(pending.data.get("dedupe_key", "")) == dedupe_str
        ):
            existing_ids.add(int(pending.user_id))

    remaining_ids = [uid for uid in user_ids if uid not in existing_ids]
    if not remaining_ids:
        return existing_ids

    dialect = _get_dialect_name()
    chunk_size = 500

    with db.session.no_autoflush:
        for idx in range(0, len(remaining_ids), chunk_size):
            chunk = remaining_ids[idx : idx + chunk_size]
            query = Notification.query.filter(
                Notification.user_id.in_(chunk),
                Notification.type == notif_type,
            )

            if dialect == "postgresql":
                rows = (
                    query.filter(
                        Notification.data.contains({"dedupe_key": dedupe_str})
                    )
                    .with_entities(Notification.user_id)
                    .all()
                )
                for (uid,) in rows:
                    if uid is not None:
                        existing_ids.add(int(uid))
            else:
                rows = query.all()
                for row in rows:
                    if (
                        isinstance(row.data, dict)
                        and str(row.data.get("dedupe_key", "")) == dedupe_str
                    ):
                        existing_ids.add(int(row.user_id))

    return existing_ids


def _format_idr(amount):
    try:
        numeric = int(float(amount or 0))
    except (TypeError, ValueError):
        numeric = 0
    return f"Rp {numeric:,}".replace(",", ".")


def _format_event_date(event_date):
    if not event_date:
        return "-"
    try:
        return event_date.strftime("%d %b %Y")
    except Exception:
        return str(event_date)


def _format_event_time(start_time):
    if not start_time:
        return ""
    try:
        return start_time.strftime("%H:%M")
    except Exception:
        return str(start_time)


# =========================================================
# CORE NOTIFICATION SERVICE OPERATIONS
# =========================================================

def create_notification(
    user_id,
    notif_type,
    title,
    message,
    data=None,
    dedupe_key=None,
    commit=True,
):
    """Create a notification for a single user safely."""
    if user_id is None:
        return None

    uid = int(user_id)
    if notif_type not in VALID_NOTIFICATION_TYPES:
        raise ValueError(f"Tipe notifikasi tidak valid: {notif_type}")

    if dedupe_key and uid in _existing_dedupe_user_ids([uid], notif_type, dedupe_key):
        return None

    notification = Notification(
        user_id=uid,
        type=notif_type,
        title=str(title)[:150],
        message=str(message),
        data=_build_payload(data, dedupe_key),
        is_read=False,
    )

    db.session.add(notification)

    if commit:
        try:
            db.session.commit()
        except Exception:
            db.session.rollback()
            raise

    return notification


def create_bulk_notifications(
    user_ids,
    notif_type,
    title,
    message,
    data=None,
    dedupe_key=None,
    commit=True,
):
    """Create notifications for multiple users without N+1 queries."""
    if notif_type not in VALID_NOTIFICATION_TYPES:
        raise ValueError(f"Tipe notifikasi tidak valid: {notif_type}")

    unique_ids = _normalize_user_ids(user_ids)
    if not unique_ids:
        return []

    already_sent = _existing_dedupe_user_ids(unique_ids, notif_type, dedupe_key)
    target_ids = [uid for uid in unique_ids if uid not in already_sent]
    if not target_ids:
        return []

    payload = _build_payload(data, dedupe_key)
    truncated_title = str(title)[:150]
    text_message = str(message)

    notifications = [
        Notification(
            user_id=uid,
            type=notif_type,
            title=truncated_title,
            message=text_message,
            data=dict(payload) if payload is not None else None,
            is_read=False,
        )
        for uid in target_ids
    ]

    db.session.add_all(notifications)

    if commit:
        try:
            db.session.commit()
        except Exception:
            db.session.rollback()
            raise

    return notifications


def get_user_notifications(
    user_id,
    page=1,
    per_page=20,
    is_read=None,
    notif_type=None,
):
    """Fetch paginated notifications belonging exclusively to user_id."""
    uid = int(user_id)
    page = max(1, int(page))
    per_page = min(max(1, int(per_page)), 100)

    query = Notification.query.filter(Notification.user_id == uid)

    if is_read is not None:
        query = query.filter(Notification.is_read == bool(is_read))

    if notif_type:
        query = query.filter(Notification.type == notif_type)

    total = query.count()
    items = (
        query.order_by(Notification.created_at.desc(), Notification.id.desc())
        .offset((page - 1) * per_page)
        .limit(per_page)
        .all()
    )

    unread_count = get_unread_count(uid)

    return {
        "notifications": [item.to_dict() for item in items],
        "unread_count": unread_count,
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "total_pages": (total + per_page - 1) // per_page if total > 0 else 0,
        },
    }


def get_unread_count(user_id):
    """Count unread notifications for a user."""
    uid = int(user_id)
    return (
        Notification.query.filter(
            Notification.user_id == uid,
            Notification.is_read.is_(False),
        ).count()
    )


def mark_as_read(notification_id, user_id):
    """Mark a single notification as read if owned by user_id."""
    uid = int(user_id)
    notification = db.session.get(Notification, notification_id)

    if not notification:
        return None, "not_found"

    if int(notification.user_id) != uid:
        return None, "forbidden"

    if not notification.is_read:
        notification.is_read = True
        try:
            db.session.commit()
        except Exception:
            db.session.rollback()
            raise

    return notification, "ok"


def mark_all_as_read(user_id):
    """Mark all unread notifications for user_id as read."""
    uid = int(user_id)
    try:
        updated_count = (
            Notification.query.filter(
                Notification.user_id == uid,
                Notification.is_read.is_(False),
            ).update(
                {
                    "is_read": True,
                    "updated_at": datetime.utcnow(),
                },
                synchronize_session=False,
            )
        )
        db.session.commit()
        return int(updated_count or 0)
    except Exception:
        db.session.rollback()
        raise


def delete_notification(notification_id, user_id):
    """Delete a notification if owned by user_id."""
    uid = int(user_id)
    notification = db.session.get(Notification, notification_id)

    if not notification:
        return False, "not_found"

    if int(notification.user_id) != uid:
        return False, "forbidden"

    try:
        db.session.delete(notification)
        db.session.commit()
        return True, "ok"
    except Exception:
        db.session.rollback()
        raise


def safe_notify(fn, *args, **kwargs):
    """Execute a notification trigger without breaking the primary workflow."""
    try:
        return fn(*args, **kwargs)
    except Exception:
        try:
            db.session.rollback()
        except Exception:
            pass
        if has_app_context():
            current_app.logger.exception(
                "Notification dispatch failed in %s",
                getattr(fn, "__name__", str(fn)),
            )
        return None


# =========================================================
# RECIPIENT QUERIES (NO N+1)
# =========================================================

def get_active_customer_user_ids():
    """Return IDs of active customer users (`role = user`)."""
    rows = (
        db.session.query(User.id)
        .join(Role, User.role_id == Role.id)
        .filter(
            Role.name == "user",
            User.status == "active",
        )
        .all()
    )
    return _normalize_user_ids([row[0] for row in rows])


def get_active_super_admin_user_ids():
    rows = (
        db.session.query(User.id)
        .join(Role, User.role_id == Role.id)
        .filter(
            Role.name == "super_admin",
            User.status == "active",
        )
        .all()
    )
    return _normalize_user_ids([row[0] for row in rows])


def get_active_event_manager_user_ids(user_ids):
    owner_ids = _normalize_user_ids(user_ids)
    if not owner_ids:
        return []

    rows = (
        db.session.query(User.id)
        .join(Role, User.role_id == Role.id)
        .filter(
            User.id.in_(owner_ids),
            Role.name == "event_manager",
            User.status == "active",
        )
        .all()
    )
    return _normalize_user_ids([row[0] for row in rows])


def _get_event_manager_events_for_order(order_id):
    rows = (
        db.session.query(User.id, Event.id)
        .join(Role, User.role_id == Role.id)
        .join(Event, Event.created_by == User.id)
        .join(TicketCategory, TicketCategory.event_id == Event.id)
        .join(OrderItem, OrderItem.ticket_category_id == TicketCategory.id)
        .filter(
            OrderItem.order_id == int(order_id),
            Role.name == "event_manager",
            User.status == "active",
        )
        .distinct()
        .all()
    )
    events_by_manager = {}
    for user_id, event_id in rows:
        events_by_manager.setdefault(int(user_id), []).append(int(event_id))
    return events_by_manager


def get_event_ticket_owner_ids(event_id):
    """Return distinct current owner user IDs for non-cancelled tickets of an event."""
    rows = (
        db.session.query(func.coalesce(Ticket.owner_user_id, Order.user_id))
        .join(OrderItem, Ticket.order_item_id == OrderItem.id)
        .join(TicketCategory, OrderItem.ticket_category_id == TicketCategory.id)
        .outerjoin(Order, OrderItem.order_id == Order.id)
        .filter(
            TicketCategory.event_id == int(event_id),
            Ticket.status != "cancelled",
        )
        .distinct()
        .all()
    )
    return _normalize_user_ids([row[0] for row in rows])


# =========================================================
# FEATURE INTEGRATIONS
# =========================================================

def notify_new_event(event, commit=True):
    """Notify active customers and super admins when an event is published."""
    if not event or event.publish_status != "published":
        return []

    user_ids = _normalize_user_ids(
        get_active_customer_user_ids() + get_active_super_admin_user_ids()
    )
    if not user_ids:
        return []

    event_date_label = _format_event_date(event.event_date)
    start_time_label = _format_event_time(event.start_time)
    schedule_text = (
        f"{event_date_label} pukul {start_time_label} WIB"
        if start_time_label
        else event_date_label
    )

    return create_bulk_notifications(
        user_ids=user_ids,
        notif_type=NOTIFICATION_TYPE_NEW_EVENT,
        title=f"Konser Baru: {event.title}",
        message=(
            f"Event baru \"{event.title}\" telah dipublikasikan untuk "
            f"{schedule_text}. Segera pesan tiketmu sebelum kehabisan!"
        ),
        data={
            "event_id": event.id,
            "event_slug": event.slug,
            "event_title": event.title,
            "event_date": (
                event.event_date.isoformat() if event.event_date else None
            ),
            "link": f"/user/events?eventId={event.id}",
        },
        dedupe_key=f"new_event:event:{event.id}",
        commit=commit,
    )


def notify_payment_success(order, payment=None, commit=True):
    """Notify the customer, super admins, and managers who own ordered events."""
    if not order or not order.user_id:
        return None

    amount_value = (
        float(payment.amount)
        if payment is not None and payment.amount is not None
        else float(order.total or 0)
    )

    customer_notification = create_notification(
        user_id=order.user_id,
        notif_type=NOTIFICATION_TYPE_PAYMENT_SUCCESS,
        title="Pembayaran Berhasil",
        message=(
            f"Pembayaran untuk pesanan {order.order_number} sebesar "
            f"{_format_idr(amount_value)} telah berhasil dikonfirmasi."
        ),
        data={
            "order_id": order.id,
            "order_number": order.order_number,
            "payment_id": payment.id if payment is not None else None,
            "amount": amount_value,
            "link": f"/user/orders?orderId={order.id}",
        },
        dedupe_key=f"payment_success:order:{order.id}",
        commit=False,
    )
    created_any = customer_notification is not None

    dedupe_key = f"payment_success:order:{order.id}"
    admin_user_ids = get_active_super_admin_user_ids()
    if admin_user_ids:
        admin_notifications = create_bulk_notifications(
            user_ids=admin_user_ids,
            notif_type=NOTIFICATION_TYPE_PAYMENT_SUCCESS,
            title="Pembayaran Online Berhasil",
            message=(
                f"Pembayaran online untuk pesanan {order.order_number} "
                f"sebesar {_format_idr(amount_value)} berhasil dikonfirmasi."
            ),
            data={
                "order_id": order.id,
                "order_number": order.order_number,
                "payment_id": payment.id if payment is not None else None,
                "amount": amount_value,
            },
            dedupe_key=dedupe_key,
            commit=False,
        )
        created_any = created_any or bool(admin_notifications)

    for manager_id, event_ids in _get_event_manager_events_for_order(order.id).items():
        manager_notification = create_notification(
            user_id=manager_id,
            notif_type=NOTIFICATION_TYPE_PAYMENT_SUCCESS,
            title="Pembayaran Event Anda Berhasil",
            message="Pembayaran berhasil diterima untuk event yang Anda kelola.",
            data={
                "order_id": order.id,
                "order_number": order.order_number,
                "payment_id": payment.id if payment is not None else None,
                "event_ids": sorted(set(event_ids)),
            },
            dedupe_key=dedupe_key,
            commit=False,
        )
        created_any = created_any or manager_notification is not None

    if commit and created_any:
        try:
            db.session.commit()
        except Exception:
            db.session.rollback()
            raise

    return customer_notification


def notify_refund_processed(refund, commit=True, is_simulated=False):
    """Notify active super admins after a refund has been processed."""
    if not refund:
        return []

    user_ids = get_active_super_admin_user_ids()
    amount_value = float(refund.amount or 0)
    notifications = []
    if user_ids:
        notifications.extend(create_bulk_notifications(
            user_ids=user_ids,
            notif_type=NOTIFICATION_TYPE_REFUND,
            title=(
                "Simulasi Refund Diproses"
                if is_simulated
                else "Refund Berhasil Diproses"
            ),
            message=(
                (
                    f"SIMULASI: refund #{refund.id} untuk pesanan "
                    f"#{refund.order_id} sebesar {_format_idr(amount_value)} "
                    "diproses secara internal. Tidak ada dana yang "
                    "dikembalikan dan Midtrans tidak dipanggil."
                )
                if is_simulated
                else (
                    f"Refund #{refund.id} untuk pesanan #{refund.order_id} "
                    f"sebesar {_format_idr(amount_value)} berhasil diproses."
                )
            ),
            data={
                "refund_id": refund.id,
                "order_id": refund.order_id,
                "amount": amount_value,
                "is_simulated": is_simulated,
            },
            dedupe_key=f"refund:refund:{refund.id}",
            commit=commit,
        ))

    if is_simulated and refund.requested_by is not None:
        customer_notification = create_notification(
            user_id=refund.requested_by,
            notif_type=NOTIFICATION_TYPE_REFUND,
            title="SIMULASI Refund Diproses",
            message=(
                f"SIMULASI: refund #{refund.id} untuk pesanan "
                f"#{refund.order_id} sebesar {_format_idr(amount_value)} "
                "diproses secara internal. Dana tidak dikembalikan; "
                "Midtrans tidak dipanggil."
            ),
            data={
                "refund_id": refund.id,
                "order_id": refund.order_id,
                "amount": amount_value,
                "is_simulated": True,
            },
            dedupe_key=f"refund:refund:{refund.id}:customer",
            commit=commit,
        )
        if customer_notification:
            notifications.append(customer_notification)

    return notifications


def notify_tickets_issued(order, tickets, commit=True):
    """Notify ticket owners when tickets are generated for a paid order."""
    if not order or not tickets:
        return []

    grouped_by_owner = {}
    for ticket in tickets:
        owner_id = getattr(ticket, "owner_user_id", None) or order.user_id
        if owner_id is None:
            continue
        grouped_by_owner.setdefault(int(owner_id), []).append(ticket)

    created = []
    for owner_id, owner_tickets in grouped_by_owner.items():
        ticket_count = len(owner_tickets)
        ticket_numbers = [
            t.ticket_number for t in owner_tickets if getattr(t, "ticket_number", None)
        ]
        first_ticket_id = getattr(owner_tickets[0], "id", None)
        preview_numbers = ", ".join(ticket_numbers[:3])
        if len(ticket_numbers) > 3:
            preview_numbers = f"{preview_numbers}, +{len(ticket_numbers) - 3} lainnya"

        title = (
            "Tiket Anda Sudah Tersedia"
            if ticket_count == 1
            else f"{ticket_count} Tiket Anda Sudah Tersedia"
        )
        message = (
            f"Tiket untuk pesanan {order.order_number} ({preview_numbers}) "
            "telah diterbitkan dan siap digunakan untuk check-in."
            if preview_numbers
            else f"{ticket_count} tiket untuk pesanan {order.order_number} telah diterbitkan."
        )

        notif = create_notification(
            user_id=owner_id,
            notif_type=NOTIFICATION_TYPE_TICKET_ISSUED,
            title=title,
            message=message,
            data={
                "order_id": order.id,
                "order_number": order.order_number,
                "ticket_id": first_ticket_id,
                "ticket_ids": [
                    t.id for t in owner_tickets if getattr(t, "id", None) is not None
                ],
                "ticket_numbers": ticket_numbers,
                "ticket_count": ticket_count,
                "link": f"/user/tickets?orderId={order.id}",
            },
            dedupe_key=f"ticket_issued:order:{order.id}:user:{owner_id}",
            commit=commit,
        )
        if notif is not None:
            created.append(notif)

    return created


def notify_single_ticket_issued(ticket, order=None, commit=True):
    """Notify owner when an individual ticket is created directly."""
    if not ticket:
        return None

    resolved_order = order or getattr(getattr(ticket, "order_item", None), "order", None)
    owner_id = ticket.owner_user_id or (resolved_order.user_id if resolved_order else None)
    if not owner_id:
        return None

    order_id = resolved_order.id if resolved_order else None
    order_number = resolved_order.order_number if resolved_order else None

    return create_notification(
        user_id=owner_id,
        notif_type=NOTIFICATION_TYPE_TICKET_ISSUED,
        title="Tiket Anda Sudah Tersedia",
        message=(
            f"Tiket {ticket.ticket_number} telah diterbitkan"
            + (f" untuk pesanan {order_number}." if order_number else ".")
        ),
        data={
            "ticket_id": ticket.id,
            "ticket_number": ticket.ticket_number,
            "order_id": order_id,
            "order_number": order_number,
            "link": f"/user/tickets?ticketId={ticket.id}",
        },
        dedupe_key=f"ticket_issued:ticket:{ticket.id}",
        commit=commit,
    )


def notify_event_updated(event, changed_fields=None, commit=True):
    """Notify ticket holders and the owner when a published event is updated."""
    if not event or event.publish_status != "published":
        return []

    owner_ids = _normalize_user_ids(
        get_event_ticket_owner_ids(event.id)
        + get_active_event_manager_user_ids([event.created_by])
    )
    if not owner_ids:
        return []

    changed = sorted(set(changed_fields or []))
    fingerprint_source = {
        "title": event.title,
        "event_date": event.event_date.isoformat() if event.event_date else None,
        "start_time": _format_event_time(event.start_time),
        "end_time": _format_event_time(event.end_time),
        "venue_id": event.venue_id,
        "changed": changed,
    }
    digest = hashlib.sha1(
        json.dumps(fingerprint_source, sort_keys=True).encode("utf-8")
    ).hexdigest()[:12]

    schedule_label = _format_event_date(event.event_date)
    start_label = _format_event_time(event.start_time)
    if start_label:
        schedule_label = f"{schedule_label} ({start_label} WIB)"

    return create_bulk_notifications(
        user_ids=owner_ids,
        notif_type=NOTIFICATION_TYPE_EVENT_UPDATED,
        title=f"Pembaruan Info Event: {event.title}",
        message=(
            f"Detail event \"{event.title}\" ({schedule_label}) telah diperbarui. "
            "Silakan periksa kembali jadwal dan informasi tiket Anda."
        ),
        data={
            "event_id": event.id,
            "event_slug": event.slug,
            "event_title": event.title,
            "event_date": (
                event.event_date.isoformat() if event.event_date else None
            ),
            "changed_fields": changed,
            "link": f"/user/tickets?eventId={event.id}",
        },
        dedupe_key=f"event_updated:event:{event.id}:{digest}",
        commit=commit,
    )


def notify_event_cancelled(
    event_id,
    event_title,
    event_date=None,
    owner_ids=None,
    commit=True,
    event_manager_id=None,
):
    """Notify ticket holders and the owner when an event is cancelled."""
    recipients = (
        _normalize_user_ids(owner_ids)
        if owner_ids is not None
        else get_event_ticket_owner_ids(event_id)
    )
    if event_manager_id is not None:
        recipients = _normalize_user_ids(
            recipients
            + get_active_event_manager_user_ids([event_manager_id])
        )
    if not recipients:
        return []

    date_str = (
        event_date.isoformat()
        if hasattr(event_date, "isoformat")
        else (str(event_date) if event_date else None)
    )

    return create_bulk_notifications(
        user_ids=recipients,
        notif_type=NOTIFICATION_TYPE_EVENT_CANCELLED,
        title=f"Event Dibatalkan: {event_title}",
        message=(
            f"Event \"{event_title}\" telah dibatalkan atau dinonaktifkan oleh penyelenggara. "
            "Periksa status tiket dan informasi pengembalian dana Anda."
        ),
        data={
            "event_id": int(event_id),
            "event_title": event_title,
            "event_date": date_str,
            "link": f"/user/tickets?eventId={int(event_id)}",
        },
        dedupe_key=f"event_cancelled:event:{int(event_id)}:{date_str or 'none'}",
        commit=commit,
    )


def send_upcoming_event_reminders(hours_before=24, now=None, commit=True):
    """
    Safe on-demand / cron-triggered dispatcher for upcoming event reminders.
    Does not start any unconfigured background scheduler thread.
    """
    hours_before = max(1, int(hours_before))
    current_local = now or jakarta_now()
    now_naive = current_local.replace(tzinfo=None)
    window_end = now_naive + timedelta(hours=hours_before)

    candidate_events = (
        Event.query.filter(
            Event.publish_status == "published",
            Event.event_date >= now_naive.date(),
            Event.event_date <= window_end.date(),
        )
        .order_by(Event.event_date.asc(), Event.start_time.asc(), Event.id.asc())
        .all()
    )

    upcoming_events = []
    for event in candidate_events:
        if not event.event_date or not event.start_time:
            continue
        event_start = datetime.combine(event.event_date, event.start_time)
        if now_naive <= event_start <= window_end:
            upcoming_events.append(event)

    if not upcoming_events:
        return {
            "hours_before": hours_before,
            "events_checked": 0,
            "notifications_created": 0,
            "events": [],
        }

    event_ids = [event.id for event in upcoming_events]
    owner_rows = (
        db.session.query(
            TicketCategory.event_id,
            func.coalesce(Ticket.owner_user_id, Order.user_id),
        )
        .join(OrderItem, Ticket.order_item_id == OrderItem.id)
        .join(TicketCategory, OrderItem.ticket_category_id == TicketCategory.id)
        .outerjoin(Order, OrderItem.order_id == Order.id)
        .filter(
            TicketCategory.event_id.in_(event_ids),
            Ticket.status != "cancelled",
        )
        .distinct()
        .all()
    )

    owners_by_event = {}
    for ev_id, owner_id in owner_rows:
        if ev_id is not None and owner_id is not None:
            owners_by_event.setdefault(int(ev_id), []).append(int(owner_id))

    managers_by_event = {}
    manager_ids = get_active_event_manager_user_ids(
        [event.created_by for event in upcoming_events]
    )
    if manager_ids:
        manager_rows = (
            db.session.query(Event.id, User.id)
            .join(User, Event.created_by == User.id)
            .filter(
                Event.id.in_(event_ids),
                User.id.in_(manager_ids),
            )
            .all()
        )
        managers_by_event = {
            int(event_id): int(user_id)
            for event_id, user_id in manager_rows
        }

    total_created = 0
    event_summaries = []

    for event in upcoming_events:
        manager_id = managers_by_event.get(int(event.id))
        recipients = _normalize_user_ids(
            owners_by_event.get(int(event.id), [])
            + ([manager_id] if manager_id is not None else [])
        )
        if not recipients:
            continue

        date_iso = event.event_date.isoformat()
        time_str = _format_event_time(event.start_time)
        created = create_bulk_notifications(
            user_ids=recipients,
            notif_type=NOTIFICATION_TYPE_EVENT_REMINDER,
            title=f"Pengingat Konser: {event.title}",
            message=(
                f"Jangan lupa! Event \"{event.title}\" akan berlangsung pada "
                f"{_format_event_date(event.event_date)} pukul {time_str} WIB. "
                "Siapkan QR tiket Anda sebelum datang ke venue."
            ),
            data={
                "event_id": event.id,
                "event_slug": event.slug,
                "event_title": event.title,
                "event_date": date_iso,
                "start_time": time_str,
                "link": f"/user/tickets?eventId={event.id}",
            },
            dedupe_key=f"event_reminder:event:{event.id}:date:{date_iso}",
            commit=commit,
        )
        total_created += len(created)
        event_summaries.append({
            "event_id": event.id,
            "title": event.title,
            "recipients": len(recipients),
            "created": len(created),
        })

    return {
        "hours_before": hours_before,
        "events_checked": len(upcoming_events),
        "notifications_created": total_created,
        "events": event_summaries,
    }
