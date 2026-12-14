"""link refunds to payments and persist reconciliation events

Revision ID: c84a19d3e2f1
Revises: 9e3b57c1a802
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "c84a19d3e2f1"
down_revision = "9e3b57c1a802"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "refunds",
        sa.Column("payment_id", sa.BigInteger(), nullable=True),
    )
    op.create_foreign_key(
        "fk_refunds_payment_id_payments",
        "refunds",
        "payments",
        ["payment_id"],
        ["id"],
    )
    op.create_index(
        "idx_refunds_payment_id",
        "refunds",
        ["payment_id"],
    )

    op.create_table(
        "payment_reconciliation_events",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("order_id", sa.BigInteger(), nullable=True),
        sa.Column("payment_id", sa.BigInteger(), nullable=True),
        sa.Column("gateway_order_id", sa.String(length=50), nullable=True),
        sa.Column("transaction_id", sa.String(length=100), nullable=True),
        sa.Column("reason", sa.String(length=100), nullable=False),
        sa.Column("transaction_status", sa.String(length=40), nullable=True),
        sa.Column("gross_amount", sa.Numeric(12, 2), nullable=True),
        sa.Column("details", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["order_id"],
            ["orders.id"],
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["payment_id"],
            ["payments.id"],
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "idx_payment_reconciliation_events_gateway_order",
        "payment_reconciliation_events",
        ["gateway_order_id"],
    )
    op.create_index(
        "idx_payment_reconciliation_events_reason_created",
        "payment_reconciliation_events",
        ["reason", "created_at"],
    )


def downgrade():
    connection = op.get_bind()
    event_count = connection.execute(
        sa.text("SELECT COUNT(*) FROM payment_reconciliation_events")
    ).scalar()
    linked_refund_count = connection.execute(
        sa.text("SELECT COUNT(*) FROM refunds WHERE payment_id IS NOT NULL")
    ).scalar()
    if event_count or linked_refund_count:
        raise RuntimeError(
            "Cannot downgrade while reconciliation events or payment-linked "
            "refunds contain data"
        )

    op.drop_index(
        "idx_payment_reconciliation_events_reason_created",
        table_name="payment_reconciliation_events",
    )
    op.drop_index(
        "idx_payment_reconciliation_events_gateway_order",
        table_name="payment_reconciliation_events",
    )
    op.drop_table("payment_reconciliation_events")
    op.drop_index("idx_refunds_payment_id", table_name="refunds")
    op.drop_constraint(
        "fk_refunds_payment_id_payments",
        "refunds",
        type_="foreignkey",
    )
    op.drop_column("refunds", "payment_id")
