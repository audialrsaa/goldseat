
"""add payment inventory reservations and late-settlement audit

Revision ID: 9e3b57c1a802
Revises: d71a2c39e5f4
"""
from alembic import op
import sqlalchemy as sa


revision = "9e3b57c1a802"
down_revision = "d71a2c39e5f4"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "orders",
        sa.Column(
            "legacy_pricing",
            sa.Boolean(),
            server_default=sa.true(),
            nullable=False,
        ),
    )
    op.alter_column(
        "orders",
        "legacy_pricing",
        server_default=sa.false(),
        existing_type=sa.Boolean(),
        existing_nullable=False,
    )

    op.add_column(
        "ticket_categories",
        sa.Column(
            "reserved",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
    )
    op.add_column(
        "payments",
        sa.Column("gateway_order_id", sa.String(length=50), nullable=True),
    )
    op.create_unique_constraint(
        "uq_payments_gateway_order_id",
        "payments",
        ["gateway_order_id"],
    )
    op.add_column(
        "payments",
        sa.Column("late_settlement_at", sa.DateTime(), nullable=True),
    )
    op.add_column(
        "payments",
        sa.Column(
            "late_settlement_reason",
            sa.String(length=100),
            nullable=True,
        ),
    )

    op.create_table(
        "ticket_reservations",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("payment_id", sa.BigInteger(), nullable=False),
        sa.Column("order_id", sa.BigInteger(), nullable=False),
        sa.Column("order_item_id", sa.BigInteger(), nullable=False),
        sa.Column("ticket_category_id", sa.BigInteger(), nullable=False),
        sa.Column("qty", sa.Integer(), nullable=False),
        sa.Column(
            "status",
            sa.String(length=20),
            server_default="reserved",
            nullable=False,
        ),
        sa.Column(
            "created_at",
            sa.DateTime(),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.CheckConstraint(
            "qty > 0",
            name="ck_ticket_reservations_qty_positive",
        ),
        sa.CheckConstraint(
            "status IN ('reserved', 'confirmed', 'released')",
            name="ck_ticket_reservations_status",
        ),
        sa.ForeignKeyConstraint(["payment_id"], ["payments.id"]),
        sa.ForeignKeyConstraint(["order_id"], ["orders.id"]),
        sa.ForeignKeyConstraint(["order_item_id"], ["order_items.id"]),
        sa.ForeignKeyConstraint(
            ["ticket_category_id"],
            ["ticket_categories.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "payment_id",
            "order_item_id",
            name="uq_ticket_reservations_payment_item",
        ),
    )
    op.create_index(
        "idx_ticket_reservations_order_id",
        "ticket_reservations",
        ["order_id"],
    )
    op.create_index(
        "idx_ticket_reservations_category_status",
        "ticket_reservations",
        ["ticket_category_id", "status"],
    )

    # Sinkronisasi sold dengan jumlah tiket yang sudah diterbitkan.
    op.execute(sa.text("""
        UPDATE ticket_categories AS category
        SET sold = GREATEST(
            category.sold,
            (
                SELECT COUNT(*)
                FROM tickets
                JOIN order_items
                    ON order_items.id = tickets.order_item_id
                WHERE order_items.ticket_category_id = category.id
            )
        )
    """))

    # Cegah lebih dari satu pembayaran pending aktif untuk satu order.
    # Order yang sudah kedaluwarsa tidak ikut menghalangi backfill.
    op.execute(sa.text("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT payments.order_id
                FROM payments
                JOIN orders
                    ON orders.id = payments.order_id
                WHERE payments.provider = 'midtrans'
                  AND payments.status = 'pending'
                  AND (
                      orders.expired_at IS NULL
                      OR orders.expired_at > (NOW() AT TIME ZONE 'UTC')
                  )
                GROUP BY payments.order_id
                HAVING COUNT(*) > 1
            ) THEN
                RAISE EXCEPTION
                    'Cannot backfill inventory reservations: an active order has multiple pending Midtrans payments';
            END IF;
        END
        $$;
    """))

    # Backfill reservasi tiket hanya untuk order yang belum kedaluwarsa.
    op.execute(sa.text("""
        INSERT INTO ticket_reservations (
            payment_id,
            order_id,
            order_item_id,
            ticket_category_id,
            qty,
            status
        )
        SELECT
            payments.id,
            orders.id,
            order_items.id,
            order_items.ticket_category_id,
            order_items.qty,
            'reserved'
        FROM payments
        JOIN orders ON orders.id = payments.order_id
        JOIN order_items ON order_items.order_id = orders.id
        WHERE payments.provider = 'midtrans'
          AND payments.status = 'pending'
          AND orders.status = 'pending'
          AND (
              orders.expired_at IS NULL
              OR orders.expired_at > (NOW() AT TIME ZONE 'UTC')
          )
          AND order_items.qty > 0
    """))

    # Hitung ulang reserved berdasarkan reservasi yang benar-benar dibuat.
    op.execute(sa.text("""
        UPDATE ticket_categories AS category
        SET reserved = COALESCE(
            (
                SELECT SUM(reservations.qty)
                FROM ticket_reservations AS reservations
                WHERE reservations.ticket_category_id = category.id
                  AND reservations.status = 'reserved'
            ),
            0
        )
    """))

    # Pastikan stok tidak terlampaui.
    op.execute(sa.text("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM ticket_categories
                WHERE sold + reserved > stock
            ) THEN
                RAISE EXCEPTION
                    'Cannot backfill ticket reservations: sold plus pending reservations exceeds stock';
            END IF;
        END
        $$;
    """))

    # Update klaim voucher lama hanya untuk order yang belum kedaluwarsa.
    op.execute(sa.text("""
        UPDATE voucher_claims AS claims
        SET status = 'reserved',
            payment_id = payments.id,
            user_id = orders.user_id,
            updated_at = NOW()
        FROM payments
        JOIN orders ON orders.id = payments.order_id
        JOIN order_vouchers
            ON order_vouchers.order_id = orders.id
        WHERE claims.voucher_id = order_vouchers.voucher_id
          AND claims.order_id = orders.id
          AND claims.status = 'legacy'
          AND claims.used_at IS NULL
          AND order_vouchers.is_legacy_snapshot = FALSE
          AND payments.provider = 'midtrans'
          AND payments.status = 'pending'
          AND orders.status = 'pending'
          AND (
              orders.expired_at IS NULL
              OR orders.expired_at > (NOW() AT TIME ZONE 'UTC')
          )
    """))

    # Buat klaim voucher baru hanya untuk order yang belum kedaluwarsa.
    op.execute(sa.text("""
        INSERT INTO voucher_claims (
            voucher_id,
            user_id,
            order_id,
            payment_id,
            status
        )
        SELECT
            order_vouchers.voucher_id,
            orders.user_id,
            orders.id,
            payments.id,
            'reserved'
        FROM payments
        JOIN orders ON orders.id = payments.order_id
        JOIN order_vouchers ON order_vouchers.order_id = orders.id
        WHERE payments.provider = 'midtrans'
          AND payments.status = 'pending'
          AND orders.status = 'pending'
          AND (
              orders.expired_at IS NULL
              OR orders.expired_at > (NOW() AT TIME ZONE 'UTC')
          )
          AND order_vouchers.is_legacy_snapshot = FALSE
          AND NOT EXISTS (
              SELECT 1
              FROM voucher_claims AS claims
              WHERE claims.voucher_id = order_vouchers.voucher_id
                AND claims.order_id = orders.id
          )
    """))

    # Validasi kuota dan klaim voucher.
    op.execute(sa.text("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM voucher_claims AS claims
                JOIN vouchers ON vouchers.id = claims.voucher_id
                WHERE claims.status IN ('reserved', 'redeemed', 'legacy')
                  AND (
                      vouchers.status = 'active'
                      OR claims.status IN ('reserved', 'redeemed')
                  )
                GROUP BY vouchers.id, vouchers.quota
                HAVING COUNT(*) > vouchers.quota
            ) THEN
                RAISE EXCEPTION
                    'Cannot backfill voucher reservations: existing claims exceed voucher quota';
            END IF;

            IF EXISTS (
                SELECT 1
                FROM payments
                JOIN orders ON orders.id = payments.order_id
                JOIN order_vouchers
                    ON order_vouchers.order_id = orders.id
                JOIN voucher_claims AS claims
                    ON claims.voucher_id = order_vouchers.voucher_id
                   AND claims.order_id = orders.id
                WHERE payments.provider = 'midtrans'
                  AND payments.status = 'pending'
                  AND orders.status = 'pending'
                  AND (
                      orders.expired_at IS NULL
                      OR orders.expired_at > (NOW() AT TIME ZONE 'UTC')
                  )
                  AND order_vouchers.is_legacy_snapshot = FALSE
                  AND claims.status <> 'reserved'
            ) THEN
                RAISE EXCEPTION
                    'Cannot backfill voucher reservations: pending payment has a non-reservable claim';
            END IF;
        END
        $$;
    """))


def downgrade():
    op.execute(sa.text("""
        DO $$
        BEGIN
            IF EXISTS (SELECT 1 FROM ticket_reservations) THEN
                RAISE EXCEPTION
                    'Cannot downgrade: ticket reservation history would be lost';
            END IF;
            IF EXISTS (
                SELECT 1
                FROM payments
                WHERE gateway_order_id IS NOT NULL
                   OR late_settlement_at IS NOT NULL
                   OR late_settlement_reason IS NOT NULL
            ) THEN
                RAISE EXCEPTION
                    'Cannot downgrade: gateway or late-settlement audit data would be lost';
            END IF;
            IF EXISTS (
                SELECT 1
                FROM ticket_categories
                WHERE reserved <> 0
            ) THEN
                RAISE EXCEPTION
                    'Cannot downgrade: active ticket reservation counts remain';
            END IF;
            IF EXISTS (
                SELECT 1
                FROM orders
                WHERE legacy_pricing = FALSE
            ) THEN
                RAISE EXCEPTION
                    'Cannot downgrade: new-order pricing markers would be lost';
            END IF;
        END
        $$;
    """))

    op.drop_index(
        "idx_ticket_reservations_category_status",
        table_name="ticket_reservations",
    )
    op.drop_index(
        "idx_ticket_reservations_order_id",
        table_name="ticket_reservations",
    )
    op.drop_table("ticket_reservations")
    op.drop_constraint(
        "uq_payments_gateway_order_id",
        "payments",
        type_="unique",
    )
    op.drop_column("payments", "late_settlement_reason")
    op.drop_column("payments", "late_settlement_at")
    op.drop_column("payments", "gateway_order_id")
    op.drop_column("ticket_categories", "reserved")
    op.drop_column("orders", "legacy_pricing")
