from app.extensions import db
from sqlalchemy import CheckConstraint, UniqueConstraint


class TicketReservation(db.Model):
    __tablename__ = "ticket_reservations"

    __table_args__ = (
        UniqueConstraint(
            "payment_id",
            "order_item_id",
            name="uq_ticket_reservations_payment_item",
        ),
        CheckConstraint(
            "qty > 0",
            name="ck_ticket_reservations_qty_positive",
        ),
        CheckConstraint(
            "status IN ('reserved', 'confirmed', 'released')",
            name="ck_ticket_reservations_status",
        ),
        db.Index("idx_ticket_reservations_order_id", "order_id"),
        db.Index(
            "idx_ticket_reservations_category_status",
            "ticket_category_id",
            "status",
        ),
    )

    id = db.Column(db.BigInteger, primary_key=True)

    payment_id = db.Column(
        db.BigInteger,
        db.ForeignKey("payments.id"),
        nullable=False,
    )

    order_id = db.Column(
        db.BigInteger,
        db.ForeignKey("orders.id"),
        nullable=False,
    )

    order_item_id = db.Column(
        db.BigInteger,
        db.ForeignKey("order_items.id"),
        nullable=False,
    )

    ticket_category_id = db.Column(
        db.BigInteger,
        db.ForeignKey("ticket_categories.id"),
        nullable=False,
    )

    qty = db.Column(db.Integer, nullable=False)

    status = db.Column(
        db.String(20),
        nullable=False,
        default="reserved",
        server_default="reserved",
    )

    created_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=db.func.now(),
    )

    updated_at = db.Column(
        db.DateTime,
        nullable=False,
        server_default=db.func.now(),
        onupdate=db.func.now(),
    )

    payment = db.relationship(
        "Payment",
        backref=db.backref("ticket_reservations", lazy=True),
    )

    order = db.relationship(
        "Order",
        backref=db.backref("ticket_reservations", lazy=True),
    )

    order_item = db.relationship(
        "OrderItem",
        backref=db.backref("ticket_reservations", lazy=True),
    )

    ticket_category = db.relationship(
        "TicketCategory",
        backref=db.backref("reservations", lazy=True),
    )
