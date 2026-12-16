from app.extensions import db


class Ticket(db.Model):
    __tablename__ = "tickets"

    __table_args__ = (
        db.Index("idx_tickets_order_item_id", "order_item_id"),
        db.Index("idx_tickets_owner_user_id", "owner_user_id"),
        db.Index("idx_tickets_seat_id", "seat_id"),
    )

    id = db.Column(db.BigInteger, primary_key=True)

    order_item_id = db.Column(
        db.BigInteger,
        db.ForeignKey("order_items.id"),
        nullable=False
    )

    seat_id = db.Column(
        db.BigInteger,
        db.ForeignKey("seats.id"),
        nullable=True
    )

    owner_user_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id"),
        nullable=True
    )

    ticket_number = db.Column(db.String(50), unique=True, nullable=False)
    qr_code = db.Column(db.String(255), unique=True, nullable=False)
    owner_name = db.Column(db.String(150), nullable=True)
    status = db.Column(db.String(20), nullable=False, default="issued")

    created_at = db.Column(db.DateTime, server_default=db.func.now())
    updated_at = db.Column(
        db.DateTime,
        server_default=db.func.now(),
        onupdate=db.func.now()
    )

    # Relationships
    order_item = db.relationship(
        "OrderItem",
        backref=db.backref("tickets", lazy=True)
    )

    seat = db.relationship(
        "Seat",
        backref=db.backref("ticket", uselist=False),
        foreign_keys=[seat_id]
    )

    owner_user = db.relationship(
        "User",
        foreign_keys=[owner_user_id],
        backref=db.backref("owned_tickets", lazy=True)
    )

    def to_dict(self):
        # Ambil kategori & event lewat relasi order_item
        ticket_category = None
        event = None
        try:
            order_item = getattr(self, "order_item", None)
            ticket_category = (
                getattr(order_item, "ticket_category", None)
                if order_item else None
            )
            event = (
                getattr(ticket_category, "event", None)
                if ticket_category else None
            )
        except Exception:
            event = None
            ticket_category = None

        # Venue: coba dari relasi event.venue, kalau tidak ada query manual
        venue_name = None
        if event is not None:
            venue = getattr(event, "venue", None)
            if isinstance(venue, str):
                venue_name = venue
            elif venue is not None:
                venue_name = getattr(venue, "name", None)

            # Fallback: Event cuma punya venue_id -> query Venue langsung
            if not venue_name and getattr(event, "venue_id", None):
                try:
                    from app.models.venue import Venue
                    v = db.session.get(Venue, event.venue_id)
                    if v:
                        venue_name = getattr(v, "name", None)
                except Exception:
                    venue_name = None

        checkins = getattr(self, "checkins", [])
        latest_checkin = max(
            checkins,
            key=lambda item: (
                item.checked_in_at.isoformat()
                if item.checked_in_at
                else ""
            ),
            default=None,
        )

        return {
            "id": self.id,

            "order_item_id": self.order_item_id,
            "seat_id": self.seat_id,
            "owner_user_id": self.owner_user_id,

            "ticket_number": self.ticket_number,
            "qr_code": self.qr_code,
            "owner_name": self.owner_name,
            "status": self.status,

            "created_at": (
                self.created_at.isoformat()
                if self.created_at
                else None
            ),
            "updated_at": (
                self.updated_at.isoformat()
                if self.updated_at
                else None
            ),
            "checked_in_at": (
                latest_checkin.checked_in_at.isoformat()
                if latest_checkin and latest_checkin.checked_in_at
                else None
            ),

            # ===== INFO EVENT (tambahan) =====
            "event_id": event.id if event else None,
            "event_title": event.title if event else None,
            "event_date": (
                event.event_date.isoformat()
                if event and getattr(event, "event_date", None)
                else None
            ),
            "start_time": (
                str(event.start_time)
                if event and getattr(event, "start_time", None)
                else None
            ),
            "end_time": (
                str(event.end_time)
                if event and getattr(event, "end_time", None)
                else None
            ),
            "venue": venue_name,
            "ticket_category_name": (
                ticket_category.name if ticket_category else None
            ),
        }