from app.extensions import db
from sqlalchemy import CheckConstraint, UniqueConstraint


class VoucherClaim(db.Model):
    __tablename__ = "voucher_claims"

    __table_args__ = (
        db.Index("idx_voucher_claims_user_id", "user_id"),
        db.Index("idx_voucher_claims_voucher_id", "voucher_id"),
        db.Index("idx_voucher_claims_order_id", "order_id"),
        db.Index("idx_voucher_claims_payment_id", "payment_id"),
        UniqueConstraint(
            "voucher_id",
            "order_id",
            name="uq_voucher_claims_voucher_order",
        ),
        CheckConstraint(
            "status IN ('reserved', 'redeemed', 'released', 'legacy')",
            name="ck_voucher_claims_status",
        ),
    )

    # =========================================================
    # PRIMARY KEY
    # =========================================================

    id = db.Column(
        db.BigInteger,
        primary_key=True
    )

    # =========================================================
    # VOUCHER
    # =========================================================

    voucher_id = db.Column(
        db.BigInteger,
        db.ForeignKey("vouchers.id"),
        nullable=False
    )

    # =========================================================
    # USER
    # =========================================================

    user_id = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True
    )

    order_id = db.Column(
        db.BigInteger,
        db.ForeignKey("orders.id"),
        nullable=True
    )

    payment_id = db.Column(
        db.BigInteger,
        db.ForeignKey("payments.id"),
        nullable=True
    )

    status = db.Column(
        db.String(20),
        nullable=False,
        default="legacy",
        server_default="legacy"
    )

    # =========================================================
    # USED AT
    # =========================================================

    used_at = db.Column(
        db.DateTime,
        nullable=True
    )

    # =========================================================
    # TIMESTAMP
    # =========================================================

    created_at = db.Column(
        db.DateTime,
        server_default=db.func.now()
    )

    updated_at = db.Column(
        db.DateTime,
        server_default=db.func.now(),
        onupdate=db.func.now()
    )

    # =========================================================
    # RELATIONSHIP
    # =========================================================

    voucher = db.relationship(
        "Voucher",
        backref=db.backref(
            "claims",
            lazy=True
        )
    )

    user = db.relationship(
        "User",
        backref=db.backref(
            "voucher_claims",
            lazy=True
        )
    )

    order = db.relationship(
        "Order",
        backref=db.backref("voucher_claims", lazy=True),
    )

    payment = db.relationship(
        "Payment",
        backref=db.backref("voucher_claims", lazy=True),
    )

    # =========================================================
    # TO DICT
    # =========================================================

    def to_dict(self):

        return {
            "id": self.id,

            "voucher_id": self.voucher_id,

            "user_id": self.user_id,

            "order_id": self.order_id,

            "payment_id": self.payment_id,

            "status": self.status,

            "used_at": (
                self.used_at.isoformat()
                if self.used_at
                else None
            ),

            "created_at": (
                self.created_at.isoformat()
                if self.created_at
                else None
            ),

            "updated_at": (
                self.updated_at.isoformat()
                if self.updated_at
                else None
            )
        }