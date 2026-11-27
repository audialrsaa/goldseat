from datetime import datetime

from flask import jsonify, request
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import and_, func

from app.extensions import db
from app.models.checkin import Checkin
from app.models.event import Event
from app.models.order_item import OrderItem
from app.models.ticket import Ticket
from app.models.ticket_category import TicketCategory
from app.utils.event_time import (
    get_ongoing_events,
    jakarta_day_as_utc_bounds,
    jakarta_now,
)


def _checkin_history_query(user_id, event_id=None):
    query = db.session.query(
        Checkin,
        Ticket.ticket_number,
        Ticket.owner_name,
        Event.id,
        Event.title
    ).join(
        Checkin.ticket
    ).join(
        Ticket.order_item
    ).join(
        OrderItem.ticket_category
    ).join(
        TicketCategory.event
    ).filter(
        Checkin.checked_in_by == user_id
    )

    if event_id is not None:
        query = query.filter(Event.id == event_id)

    return query


def get_checkin_history():
    user_id = int(get_jwt_identity())

    try:
        page = int(request.args.get("page", 1))
        per_page = int(request.args.get("per_page", 20))
    except (TypeError, ValueError):
        return jsonify({
            "status": "error",
            "message": "page dan per_page harus berupa angka"
        }), 400

    if page < 1 or per_page < 1 or per_page > 100:
        return jsonify({
            "status": "error",
            "message": "page minimal 1 dan per_page harus antara 1 sampai 100"
        }), 400

    event_id = request.args.get("event_id")

    if event_id is not None:
        try:
            event_id = int(event_id)
        except (TypeError, ValueError):
            return jsonify({
                "status": "error",
                "message": "event_id harus berupa angka"
            }), 400

        if event_id < 1:
            return jsonify({
                "status": "error",
                "message": "event_id harus lebih besar dari 0"
            }), 400

    query = _checkin_history_query(user_id, event_id)
    total = query.order_by(None).count()
    records = query.order_by(
        Checkin.checked_in_at.desc(),
        Checkin.id.desc()
    ).offset(
        (page - 1) * per_page
    ).limit(
        per_page
    ).all()

    return jsonify({
        "status": "success",
        "data": [
            {
                "checkin_id": checkin.id,
                "checked_in_at": (
                    checkin.checked_in_at.isoformat()
                    if checkin.checked_in_at
                    else None
                ),
                "ticket_number": ticket_number,
                "owner_name": owner_name,
                "event_id": related_event_id,
                "event_name": event_name,
                "gate": checkin.gate
            }
            for (
                checkin,
                ticket_number,
                owner_name,
                related_event_id,
                event_name
            ) in records
        ],
        "pagination": {
            "page": page,
            "per_page": per_page,
            "total": total,
            "pages": (total + per_page - 1) // per_page
        }
    }), 200


def get_checkin_dashboard():
    user_id = int(get_jwt_identity())
    now = jakarta_now()
    day_start, day_end = jakarta_day_as_utc_bounds(now)

    checkins_today = Checkin.query.filter(
        Checkin.checked_in_by == user_id,
        Checkin.checked_in_at >= day_start,
        Checkin.checked_in_at < day_end
    ).count()

    ongoing_events = get_ongoing_events(now)
    event_ids = [event.id for event in ongoing_events]

    event_checkins = []

    if event_ids:
        event_checkins = db.session.query(
            Event.id,
            Event.title,
            func.count(Checkin.id)
        ).outerjoin(
            TicketCategory,
            TicketCategory.event_id == Event.id
        ).outerjoin(
            OrderItem,
            OrderItem.ticket_category_id == TicketCategory.id
        ).outerjoin(
            Ticket,
            Ticket.order_item_id == OrderItem.id
        ).outerjoin(
            Checkin,
            and_(
                Checkin.ticket_id == Ticket.id,
                Checkin.checked_in_by == user_id
            )
        ).filter(
            Event.id.in_(event_ids)
        ).group_by(
            Event.id,
            Event.title
        ).all()

    event_counts = {
        event_id: count
        for event_id, _title, count in event_checkins
    }

    recent_records = _checkin_history_query(user_id).order_by(
        Checkin.checked_in_at.desc(),
        Checkin.id.desc()
    ).limit(10).all()

    ongoing_event_summary = [
        {
            "event_id": event.id,
            "event_name": event.title,
            "checkins": event_counts.get(event.id, 0)
        }
        for event in ongoing_events
    ]

    return jsonify({
        "status": "success",
        "data": {
            "checkins_today": checkins_today,
            "checkins_ongoing_events": sum(event_counts.values()),
            "ongoing_events": ongoing_event_summary,
            "recent_checkins": [
                {
                    "checkin_id": checkin.id,
                    "checked_in_at": (
                        checkin.checked_in_at.isoformat()
                        if checkin.checked_in_at
                        else None
                    ),
                    "ticket_number": ticket_number,
                    "owner_name": owner_name,
                    "event_id": related_event_id,
                    "event_name": event_name,
                    "gate": checkin.gate
                }
                for (
                    checkin,
                    ticket_number,
                    owner_name,
                    related_event_id,
                    event_name
                ) in recent_records
            ]
        }
    }), 200
