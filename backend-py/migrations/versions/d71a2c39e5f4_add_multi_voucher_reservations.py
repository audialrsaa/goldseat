
"""add multi-voucher snapshots and claim reservations

Revision ID: d71a2c39e5f4
Revises: 3cd91574395c
"""

from alembic import op
import sqlalchemy as sa


revision = "d71a2c39e5f4"
down_revision = "3cd91574395c"
branch_labels = None
depends_on = None


def upgrade():
    # Add voucher status and combination settings.
    op.add_column(
        "vouchers",
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="draft",
            nullable=False,
        ),
    )

    op.add_column(
        "vouchers",
        sa.Column(
            "allow_combination",
            sa.Boolean(),
            server_default=sa.true(),
            nullable=False,
        ),
    )

    op.create_check_constraint(
        "ck_vouchers_status",
        "vouchers",
        "status IN ('draft', 'active', 'inactive')",
    )

    # Existing vouchers are intentionally deactivated.
    op.execute(
        sa.text(
            "UPDATE vouchers SET status = 'inactive', "
            "allow_combination = TRUE"
        )
    )

    # Create immutable voucher snapshots for orders.
    op.create_table(
        "order_vouchers",
        sa.Column("order_id", sa.BigInteger(), nullable=False),
        sa.Column("voucher_id", sa.BigInteger(), nullable=False),
        sa.Column("voucher_code", sa.String(length=50), nullable=False),
        sa.Column("discount_type", sa.String(length=20), nullable=False),
        sa.Column("discount_value", sa.Numeric(12, 2), nullable=False),
        sa.Column("min_transaction", sa.Numeric(12, 2), nullable=False),
        sa.Column("max_discount", sa.Numeric(12, 2), nullable=True),
        sa.Column("event_id", sa.BigInteger(), nullable=True),
        sa.Column("allow_combination", sa.Boolean(), nullable=False),
        sa.Column(
            "discount_amount",
            sa.Numeric(12, 2),
            server_default="0",
            nullable=False,
        ),
        sa.Column(
            "is_legacy_snapshot",
            sa.Boolean(),
            server_default=sa.false(),
            nullable=False,
        ),
        sa.Column("applied_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"]),
        sa.ForeignKeyConstraint(["voucher_id"], ["vouchers.id"]),
        sa.ForeignKeyConstraint(["event_id"], ["events.id"]),
        sa.PrimaryKeyConstraint("order_id", "voucher_id"),
    )

    op.create_index(
        "idx_order_vouchers_voucher_id",
        "order_vouchers",
        ["voucher_id"],
    )

    # Backfill historical single-voucher orders.
    op.execute(
        sa.text(
            """
            INSERT INTO order_vouchers (
                order_id,
                voucher_id,
                voucher_code,
                discount_type,
                discount_value,
                min_transaction,
                max_discount,
                event_id,
                allow_combination,
                discount_amount,
                is_legacy_snapshot,
                applied_at
            )
            SELECT
                orders.id,
                vouchers.id,
                vouchers.code,
                vouchers.type,
                vouchers.discount,
                vouchers.min_transaction,
                vouchers.max_discount,
                vouchers.event_id,
                TRUE,
                orders.discount_amount,
                TRUE,
                COALESCE(orders.updated_at, orders.created_at)
            FROM orders
            JOIN vouchers ON vouchers.id = orders.voucher_id
            WHERE orders.voucher_id IS NOT NULL
            """
        )
    )

    # Replace the existing user FK with nullable SET NULL behavior.
    op.drop_constraint(
        "fk_voucher_claims_user",
        "voucher_claims",
        type_="foreignkey",
    )

    op.alter_column(
        "voucher_claims",
        "user_id",
        existing_type=sa.BigInteger(),
        nullable=True,
    )

    op.create_foreign_key(
        "fk_voucher_claims_user_id_users",
        "voucher_claims",
        "users",
        ["user_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # Add reservation ownership fields.
    op.add_column(
        "voucher_claims",
        sa.Column("order_id", sa.BigInteger(), nullable=True),
    )

    op.add_column(
        "voucher_claims",
        sa.Column("payment_id", sa.BigInteger(), nullable=True),
    )

    op.add_column(
        "voucher_claims",
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="legacy",
            nullable=False,
        ),
    )

    op.create_foreign_key(
        "fk_voucher_claims_order_id_orders",
        "voucher_claims",
        "orders",
        ["order_id"],
        ["id"],
    )

    op.create_foreign_key(
        "fk_voucher_claims_payment_id_payments",
        "voucher_claims",
        "payments",
        ["payment_id"],
        ["id"],
    )

    # user_id and voucher_id indexes already exist in the database.
    # Create only the indexes for newly added reservation fields.
    op.create_index(
        "idx_voucher_claims_order_id",
        "voucher_claims",
        ["order_id"],
    )

    op.create_index(
        "idx_voucher_claims_payment_id",
        "voucher_claims",
        ["payment_id"],
    )

    op.create_unique_constraint(
        "uq_voucher_claims_voucher_order",
        "voucher_claims",
        ["voucher_id", "order_id"],
    )

    op.create_check_constraint(
        "ck_voucher_claims_status",
        "voucher_claims",
        "status IN ('reserved', 'redeemed', 'released', 'legacy')",
    )


def _assert_downgrade_safe(connection):
    incompatible_vouchers = connection.execute(
        sa.text(
            """
            SELECT COUNT(*)
            FROM vouchers
            WHERE status <> 'inactive'
               OR allow_combination IS NOT TRUE
            """
        )
    ).scalar()

    incompatible_order_vouchers = connection.execute(
        sa.text(
            """
            SELECT COUNT(*)
            FROM order_vouchers AS applied
            LEFT JOIN orders ON orders.id = applied.order_id
            LEFT JOIN vouchers ON vouchers.id = applied.voucher_id
            WHERE applied.is_legacy_snapshot IS NOT TRUE
               OR orders.id IS NULL
               OR vouchers.id IS NULL
               OR orders.voucher_id IS DISTINCT FROM applied.voucher_id
               OR orders.discount_amount IS DISTINCT FROM applied.discount_amount
               OR vouchers.code IS DISTINCT FROM applied.voucher_code
               OR vouchers.type IS DISTINCT FROM applied.discount_type
               OR vouchers.min_transaction IS DISTINCT FROM applied.min_transaction
               OR vouchers.max_discount IS DISTINCT FROM applied.max_discount
               OR vouchers.event_id IS DISTINCT FROM applied.event_id
               OR applied.allow_combination IS NOT TRUE
            """
        )
    ).scalar()

    incompatible_claims = connection.execute(
        sa.text(
            """
            SELECT COUNT(*)
            FROM voucher_claims
            WHERE status <> 'legacy'
               OR order_id IS NOT NULL
               OR payment_id IS NOT NULL
               OR user_id IS NULL
            """
        )
    ).scalar()

    if (
        incompatible_vouchers
        or incompatible_order_vouchers
        or incompatible_claims
    ):
        raise RuntimeError(
            "Cannot downgrade voucher schema: active/draft voucher state, "
            "non-legacy order-voucher snapshots, or new/anonymized claims "
            "cannot be represented by the previous schema. Retain the "
            "additive schema when rolling back application code."
        )


def downgrade():
    _assert_downgrade_safe(op.get_bind())

    op.drop_constraint(
        "ck_voucher_claims_status",
        "voucher_claims",
        type_="check",
    )

    op.drop_constraint(
        "uq_voucher_claims_voucher_order",
        "voucher_claims",
        type_="unique",
    )

    op.drop_constraint(
        "fk_voucher_claims_payment_id_payments",
        "voucher_claims",
        type_="foreignkey",
    )

    op.drop_constraint(
        "fk_voucher_claims_order_id_orders",
        "voucher_claims",
        type_="foreignkey",
    )

    # Preserve the original user_id and voucher_id indexes.
    # They existed before this migration.
    op.drop_index(
        "idx_voucher_claims_payment_id",
        table_name="voucher_claims",
    )

    op.drop_index(
        "idx_voucher_claims_order_id",
        table_name="voucher_claims",
    )

    op.drop_column("voucher_claims", "status")
    op.drop_column("voucher_claims", "payment_id")
    op.drop_column("voucher_claims", "order_id")

    # Restore the original user FK.
    op.drop_constraint(
        "fk_voucher_claims_user_id_users",
        "voucher_claims",
        type_="foreignkey",
    )

    op.alter_column(
        "voucher_claims",
        "user_id",
        existing_type=sa.BigInteger(),
        nullable=False,
    )

    op.create_foreign_key(
        "fk_voucher_claims_user",
        "voucher_claims",
        "users",
        ["user_id"],
        ["id"],
    )

    op.drop_index(
        "idx_order_vouchers_voucher_id",
        table_name="order_vouchers",
    )

    op.drop_table("order_vouchers")

    op.drop_constraint(
        "ck_vouchers_status",
        "vouchers",
        type_="check",
    )

    op.drop_column("vouchers", "allow_combination")
    op.drop_column("vouchers", "status")
