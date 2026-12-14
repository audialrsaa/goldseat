from app.extensions import db
from sqlalchemy.dialects.postgresql import JSONB


class PaymentReconciliationEvent(db.Model):
    __tablename__ = "payment_reconciliation_events"

    __table_args__ = (
        db.Index(
            "idx_payment_reconciliation_events_gateway_order",
            "gateway_order_id",
        ),
        db.Index(
            "idx_payment_reconciliation_events_reason_created",
            "reason",
            "created_at",
        ),
    )

    id = db.Column(db.BigInteger, primary_key=True)

    order_id = db.Column(
        db.BigInteger,
        db.ForeignKey("orders.id", ondelete="SET NULL"),
        nullable=True,
    )
    payment_id = db.Column(
        db.BigInteger,
        db.ForeignKey("payments.id", ondelete="SET NULL"),
        nullable=True,
    )
    gateway_order_id = db.Column(db.String(50), nullable=True)
    transaction_id = db.Column(db.String(100), nullable=True)
    reason = db.Column(db.String(100), nullable=False)
    transaction_status = db.Column(db.String(40), nullable=True)
    gross_amount = db.Column(db.Numeric(12, 2), nullable=True)
    details = db.Column(JSONB, nullable=True)
    created_at = db.Column(
        db.DateTime,
        server_default=db.func.now(),
        nullable=False,
    )

    def to_dict(self):
        return {
            "id": self.id,
            "order_id": self.order_id,
            "payment_id": self.payment_id,
            "gateway_order_id": self.gateway_order_id,
            "transaction_id": self.transaction_id,
            "reason": self.reason,
            "transaction_status": self.transaction_status,
            "gross_amount": (
                float(self.gross_amount)
                if self.gross_amount is not None
                else None
            ),
            "details": self.details,
            "created_at": (
                self.created_at.isoformat()
                if self.created_at
                else None
            ),
        }
