from app.extensions import db


class OrderVoucher(db.Model):
    __tablename__ = "order_vouchers"
    __table_args__ = (
        db.Index("idx_order_vouchers_voucher_id", "voucher_id"),
    )

    order_id = db.Column(
        db.BigInteger,
        db.ForeignKey("orders.id"),
        primary_key=True,
    )

    voucher_id = db.Column(
        db.BigInteger,
        db.ForeignKey("vouchers.id"),
        primary_key=True,
    )

    voucher_code = db.Column(
        db.String(50),
        nullable=False,
    )

    discount_type = db.Column(
        db.String(20),
        nullable=False,
    )

    discount_value = db.Column(
        db.Numeric(12, 2),
        nullable=False,
    )

    min_transaction = db.Column(
        db.Numeric(12, 2),
        nullable=False,
    )

    max_discount = db.Column(
        db.Numeric(12, 2),
        nullable=True,
    )

    event_id = db.Column(
        db.BigInteger,
        db.ForeignKey("events.id"),
        nullable=True,
    )

    allow_combination = db.Column(
        db.Boolean,
        nullable=False,
    )

    discount_amount = db.Column(
        db.Numeric(12, 2),
        nullable=False,
        default=0,
        server_default="0",
    )

    is_legacy_snapshot = db.Column(
        db.Boolean,
        nullable=False,
        default=False,
        server_default=db.false(),
    )

    applied_at = db.Column(
        db.DateTime,
        nullable=True,
    )

    order = db.relationship(
        "Order",
        back_populates="applied_vouchers",
    )

    voucher = db.relationship(
        "Voucher",
        back_populates="order_vouchers",
    )
