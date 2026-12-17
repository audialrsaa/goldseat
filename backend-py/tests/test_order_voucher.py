from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
import hashlib
import importlib.util
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token
from sqlalchemy import BigInteger, create_engine, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.ext.compiler import compiles

from app.extensions import db
import app.models  # noqa: F401
from app.models.artist import Artist
from app.models.event import Event
from app.models.event_category import EventCategory
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.order_voucher import OrderVoucher
from app.models.payment import Payment
from app.models.role import Role
from app.models.ticket_category import TicketCategory
from app.models.ticket import Ticket
from app.models.ticket_reservation import TicketReservation
from app.models.checkin import Checkin
from app.models.refund import Refund
from app.models.payment_reconciliation_event import PaymentReconciliationEvent
from app.models.user import User
from app.models.venue import Venue
from app.models.voucher import Voucher
from app.models.voucher_claim import VoucherClaim
from app.routes.order import order_bp
from app.routes.order_item import order_item_bp
from app.routes.payment import payment_bp
from app.routes.voucher import voucher_bp
from app.routes.refund import refund_bp
from app.routes.ticket import ticket_bp
from app.controllers.order_item_controller import recalculate_order_total
from app.services.reservation_service import reserve_payment_inventory
from app.services.expiration_service import expire_pending_orders
from app.utils.event_time import jakarta_now


MIGRATION_PATH = (
    Path(__file__).resolve().parents[1]
    / "migrations"
    / "versions"
    / "d71a2c39e5f4_add_multi_voucher_reservations.py"
)
MIGRATION_SPEC = importlib.util.spec_from_file_location(
    "multi_voucher_migration",
    MIGRATION_PATH,
)
MULTI_VOUCHER_MIGRATION = importlib.util.module_from_spec(MIGRATION_SPEC)
MIGRATION_SPEC.loader.exec_module(MULTI_VOUCHER_MIGRATION)


@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kwargs):
    return "JSON"


@compiles(BigInteger, "sqlite")
def _compile_bigint_sqlite(type_, compiler, **kwargs):
    return "INTEGER"


class OrderVoucherTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = Flask(__name__)
        cls.app.config.update(
            TESTING=True,
            SQLALCHEMY_DATABASE_URI="sqlite:///:memory:",
            SQLALCHEMY_TRACK_MODIFICATIONS=False,
            JWT_SECRET_KEY="test-order-voucher-jwt-secret-key-2026",
            MIDTRANS_SERVER_KEY="test-midtrans-server-key",
            MIDTRANS_IS_PRODUCTION=False,
        )
        db.init_app(cls.app)
        JWTManager(cls.app)
        cls.app.register_blueprint(order_bp, url_prefix="/api/orders")
        cls.app.register_blueprint(order_item_bp, url_prefix="/api/order-items")
        cls.app.register_blueprint(payment_bp, url_prefix="/api/payments")
        cls.app.register_blueprint(voucher_bp, url_prefix="/api/vouchers")
        cls.app.register_blueprint(refund_bp, url_prefix="/api/refunds")
        cls.app.register_blueprint(ticket_bp, url_prefix="/api/tickets")

    def setUp(self):
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.drop_all()
        db.create_all()
        self.client = self.app.test_client()
        self._seed_data()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _seed_data(self):
        role = Role(id=1, name="user", description="User")
        manager_role = Role(id=2, name="event_manager", description="Event Manager")
        db.session.add_all([role, manager_role])
        db.session.flush()

        self.user = User(
            id=10,
            role_id=role.id,
            full_name="Voucher User",
            email="voucher-user@test.dev",
            password="hash",
            status="active",
        )
        self.other_user = User(
            id=11,
            role_id=role.id,
            full_name="Other User",
            email="other-user@test.dev",
            password="hash",
            status="active",
        )
        self.manager = User(
            id=12,
            role_id=manager_role.id,
            full_name="Event Manager",
            email="manager@test.dev",
            password="hash",
            status="active",
        )
        self.artist = Artist(id=1, name="Test Artist")
        self.venue = Venue(
            id=1,
            name="Test Venue",
            city="Jakarta",
            capacity=100,
        )
        self.event_category = EventCategory(
            id=1,
            name="Concert",
            slug="concert",
        )
        db.session.add_all([
            self.user,
            self.other_user,
            self.manager,
            self.artist,
            self.venue,
            self.event_category,
        ])
        db.session.flush()

        self.event = self._create_event(1, "test-event")
        self.ticket_category = TicketCategory(
            id=1,
            event_id=self.event.id,
            name="General",
            price=10000,
            stock=20,
            sold=0,
            active=True,
        )
        db.session.add(self.ticket_category)

        self.order = Order(
            id=1,
            user_id=self.user.id,
            order_number="ORD-VOUCHER-1",
            status="pending",
            total=20000,
            discount_amount=0,
            channel="online",
        )
        db.session.add(self.order)
        db.session.flush()
        db.session.add(OrderItem(
            order_id=self.order.id,
            ticket_category_id=self.ticket_category.id,
            qty=2,
            price=10000,
        ))
        db.session.commit()

        self.user_token = self._make_token(self.user)
        self.other_user_token = self._make_token(self.other_user)
        self.manager_token = self._make_token(self.manager, role="event_manager")
        self.admin_token = self._make_token(self.user, role="super_admin")

    def _create_event(self, event_id, slug):
        event = Event(
            id=event_id,
            artist_id=self.artist.id,
            venue_id=self.venue.id,
            category_id=self.event_category.id,
            title=slug,
            slug=slug,
            event_date=date.today() + timedelta(days=30),
            start_time=time(19, 0),
            created_by=self.user.id,
        )
        db.session.add(event)
        db.session.flush()
        return event

    def _make_token(self, user, role="user"):
        return create_access_token(
            identity=str(user.id),
            additional_claims={"role": role},
        )

    @staticmethod
    def _headers(token):
        return {"Authorization": f"Bearer {token}"}

    def _create_voucher(self, **overrides):
        today = datetime.now(timezone.utc).date()
        values = {
            "code": "SAVE10",
            "type": "percentage",
            "discount": 10,
            "min_transaction": 0,
            "max_discount": None,
            "quota": 5,
            "status": "active",
            "allow_combination": True,
            "start_date": today - timedelta(days=1),
            "end_date": today + timedelta(days=1),
            "event_id": None,
        }
        values.update(overrides)
        voucher = Voucher(**values)
        db.session.add(voucher)
        db.session.commit()
        return voucher

    def _set_legacy_snapshot(self):
        voucher = self._create_voucher(
            code="LEGACY",
            status="inactive",
        )
        self.order.voucher_id = voucher.id
        self.order.total = Decimal("12345")
        self.order.discount_amount = Decimal("3000")
        db.session.add(OrderVoucher(
            order_id=self.order.id,
            voucher_id=voucher.id,
            voucher_code=voucher.code,
            discount_type=voucher.type,
            discount_value=voucher.discount,
            min_transaction=voucher.min_transaction,
            max_discount=voucher.max_discount,
            event_id=voucher.event_id,
            allow_combination=True,
            discount_amount=Decimal("3000"),
            is_legacy_snapshot=True,
        ))
        db.session.commit()
        return voucher

    def _apply(self, code="SAVE10", token=None, extra=None):
        payload = {"code": code}
        if extra:
            payload.update(extra)
        return self.client.post(
            f"/api/orders/{self.order.id}/voucher",
            json=payload,
            headers=self._headers(token or self.user_token),
        )

    def _create_payment_session(self, order=None, token=None):
        order = order or self.order
        with patch(
            "app.controllers.payment.payment_controller.create_snap_transaction",
            return_value={
                "token": f"snap-{order.id}",
                "redirect_url": f"https://midtrans.test/{order.id}",
            },
        ):
            return self.client.post(
                "/api/payments/create",
                json={"order_id": order.id},
                headers=self._headers(token or self.user_token),
            )

    def _notify_payment(
        self,
        payment,
        transaction_status,
        fraud_status=None,
        payment_type="bank_transfer",
        signature_override=None,
    ):
        gateway_order_id = payment.gateway_order_id or payment.order.order_number
        status_code = "200"
        gross_amount = str(int(payment.amount))
        signature = hashlib.sha512(
            (
                gateway_order_id
                + status_code
                + gross_amount
                + self.app.config["MIDTRANS_SERVER_KEY"]
            ).encode("utf-8")
        ).hexdigest()
        payload = {
            "order_id": gateway_order_id,
            "status_code": status_code,
            "gross_amount": gross_amount,
            "signature_key": signature_override or signature,
            "transaction_status": transaction_status,
            "transaction_id": f"txn-{payment.id}",
            "payment_type": payment_type,
        }
        if fraud_status:
            payload["fraud_status"] = fraud_status
        return self.client.post("/api/payments/notification", json=payload)

    def test_apply_valid_voucher_uses_server_subtotal_and_calculates_total(self):
        self._create_voucher(max_discount=1500)

        response = self._apply(extra={
            "subtotal": 1,
            "discount_amount": 20000,
            "total": 0,
        })

        self.assertEqual(response.status_code, 200)
        data = response.get_json()["data"]
        self.assertEqual(data, {
            "order_id": self.order.id,
            "subtotal": 20000,
            "discount_amount": 1500,
            "voucher_code": "SAVE10",
            "vouchers": [{
                "voucher_code": "SAVE10",
                "discount_type": "percentage",
                "discount_value": 10,
                "event_id": None,
                "discount_amount": 1500,
            }],
            "total": 18500,
        })
        order = db.session.get(Order, self.order.id)
        self.assertEqual(
            order.voucher_id,
            Voucher.query.filter_by(code="SAVE10").first().id,
        )
        self.assertEqual(float(order.total), 18500)

    def test_order_summary_uses_backend_rupiah_rounding_for_subtotal(self):
        item = OrderItem.query.filter_by(order_id=self.order.id).one()
        item.price = Decimal("1000.50")
        item.qty = 1
        db.session.commit()

        response = self.client.get(
            f"/api/orders/{self.order.id}",
            headers=self._headers(self.user_token),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["data"]["subtotal"], 1001)

    def test_unknown_voucher_code_is_rejected(self):
        response = self._apply("DOES-NOT-EXIST")

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.get_json()["message"], "Voucher tidak ditemukan")

    def test_inactive_voucher_is_rejected_without_changing_order(self):
        voucher = self._create_voucher(status="inactive")

        response = self._apply()

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.get_json()["message"], "Voucher tidak aktif")
        order = db.session.get(Order, self.order.id)
        self.assertIsNone(order.voucher_id)
        self.assertEqual(float(order.total), 20000)

    def test_new_voucher_defaults_to_draft_and_combinable(self):
        today = datetime.now(timezone.utc).date()
        voucher = Voucher(
            code="DRAFT",
            type="percentage",
            discount=10,
            min_transaction=0,
            quota=5,
            start_date=today,
            end_date=today + timedelta(days=1),
        )
        db.session.add(voucher)
        db.session.commit()

        self.assertEqual(voucher.status, "draft")
        self.assertTrue(voucher.allow_combination)

    def test_create_order_rejects_voucher_before_order_items_exist(self):
        voucher = self._create_voucher(status="inactive")

        response = self.client.post(
            "/api/orders",
            json={"total": 20000, "voucher_id": voucher.id},
            headers=self._headers(self.user_token),
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("setelah item tiket", response.get_json()["message"])

    def test_create_order_does_not_trust_client_total(self):
        response = self.client.post(
            "/api/orders",
            json={"total": 999999},
            headers=self._headers(self.user_token),
        )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.get_json()["data"]["total"], 0)
        self.assertEqual(response.get_json()["data"]["discount_amount"], 0)

    def test_expired_voucher_is_rejected(self):
        self._create_voucher(
            end_date=datetime.now(timezone.utc).date() - timedelta(days=1)
        )

        response = self._apply()

        self.assertEqual(response.status_code, 400)
        self.assertIn("tidak berlaku", response.get_json()["message"])

    def test_exhausted_voucher_quota_is_rejected(self):
        self._create_voucher(quota=0)

        response = self._apply()

        self.assertEqual(response.status_code, 409)
        self.assertIn("Kuota voucher", response.get_json()["message"])

    def test_minimum_transaction_is_enforced(self):
        self._create_voucher(min_transaction=20001)

        response = self._apply()

        self.assertEqual(response.status_code, 400)
        self.assertIn("Minimum transaksi", response.get_json()["message"])

    def test_event_scoped_voucher_rejects_order_for_another_event(self):
        other_event = self._create_event(2, "other-event")
        db.session.commit()
        self._create_voucher(event_id=other_event.id)

        response = self._apply()

        self.assertEqual(response.status_code, 400)
        self.assertIn("tidak berlaku", response.get_json()["message"])

    def test_remove_voucher_clears_discount_and_restores_subtotal(self):
        self._create_voucher()
        self.assertEqual(self._apply().status_code, 200)

        response = self.client.delete(
            f"/api/orders/{self.order.id}/voucher",
            headers=self._headers(self.user_token),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["data"], {
            "order_id": self.order.id,
            "subtotal": 20000,
            "discount_amount": 0,
            "voucher_code": None,
            "vouchers": [],
            "total": 20000,
        })
        order = db.session.get(Order, self.order.id)
        self.assertIsNone(order.voucher_id)
        self.assertEqual(float(order.discount_amount), 0)
        self.assertEqual(float(order.total), 20000)

    def test_user_cannot_apply_or_remove_voucher_on_another_users_order(self):
        self._create_voucher()

        apply_response = self._apply(token=self.other_user_token)
        remove_response = self.client.delete(
            f"/api/orders/{self.order.id}/voucher",
            headers=self._headers(self.other_user_token),
        )

        self.assertEqual(apply_response.status_code, 403)
        self.assertEqual(remove_response.status_code, 403)

    def test_voucher_cannot_change_after_midtrans_payment_is_created(self):
        self._create_voucher()
        db.session.add(Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="pending",
            amount=20000,
            raw_response={
                "token": "snap-token",
                "redirect_url": "https://midtrans.test/snap",
            },
        ))
        db.session.commit()

        apply_response = self._apply()
        remove_response = self.client.delete(
            f"/api/orders/{self.order.id}/voucher",
            headers=self._headers(self.user_token),
        )

        self.assertEqual(apply_response.status_code, 409)
        self.assertEqual(remove_response.status_code, 409)
        order = db.session.get(Order, self.order.id)
        self.assertIsNone(order.voucher_id)
        self.assertEqual(float(order.total), 20000)

    def test_existing_midtrans_session_is_not_reused_for_a_different_total(self):
        db.session.add(Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="pending",
            amount=19000,
            raw_response={
                "token": "stale-snap-token",
                "redirect_url": "https://midtrans.test/stale",
            },
        ))
        db.session.commit()

        response = self.client.post(
            "/api/payments/create",
            json={"order_id": self.order.id},
            headers=self._headers(self.user_token),
        )

        self.assertEqual(response.status_code, 409)
        self.assertNotIn(
            "stale-snap-token",
            response.get_data(as_text=True),
        )

    def test_order_recalculation_is_blocked_after_midtrans_session(self):
        db.session.add(Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="pending",
            amount=20000,
            raw_response={"token": "snap-token"},
        ))
        db.session.commit()

        with self.assertRaisesRegex(ValueError, "sesi pembayaran Midtrans"):
            recalculate_order_total(db.session.get(Order, self.order.id))

    def test_failed_or_expired_payment_does_not_block_modern_order_recalculation(self):
        for payment_status in ("failed", "expired"):
            self.order.status = "pending"
            db.session.add(Payment(
                order_id=self.order.id,
                provider="midtrans",
                status=payment_status,
                amount=20000,
            ))
            db.session.commit()

            totals = recalculate_order_total(
                db.session.get(Order, self.order.id)
            )
            self.assertEqual(totals["total"], Decimal("20000"))
            db.session.rollback()
            Payment.query.filter_by(order_id=self.order.id).delete()
            db.session.commit()

    def test_legacy_pricing_with_failed_payment_remains_protected(self):
        self.order.legacy_pricing = True
        self.order.total = Decimal("12345")
        db.session.add(Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="expired",
            amount=12345,
        ))
        db.session.commit()

        with self.assertRaisesRegex(ValueError, "Order lama"):
            recalculate_order_total(db.session.get(Order, self.order.id))
        db.session.rollback()
        self.assertEqual(
            db.session.get(Order, self.order.id).total,
            Decimal("12345"),
        )

    def test_apply_voucher_does_not_create_claim_until_payment_reservation(self):
        self._create_voucher(quota=1)
        response = self._apply()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(VoucherClaim.query.count(), 0)

    def test_create_payment_reserves_ticket_and_voucher_quota(self):
        voucher = self._create_voucher(quota=1)
        self.assertEqual(self._apply().status_code, 200)

        response = self._create_payment_session()

        self.assertEqual(response.status_code, 201)
        payment_id = response.get_json()["data"]["payment"]["id"]
        payment = db.session.get(Payment, payment_id)
        db.session.refresh(self.ticket_category)
        self.assertEqual(self.ticket_category.sold, 0)
        self.assertEqual(self.ticket_category.reserved, 2)
        reservation = TicketReservation.query.filter_by(
            payment_id=payment.id,
        ).one()
        self.assertEqual(reservation.status, "reserved")
        self.assertEqual(reservation.qty, 2)
        claim = VoucherClaim.query.filter_by(
            voucher_id=voucher.id,
            order_id=self.order.id,
        ).one()
        self.assertEqual(claim.status, "reserved")
        self.assertEqual(claim.payment_id, payment.id)
        self.assertEqual(Ticket.query.count(), 0)

    def test_existing_pending_payment_link_is_restored_without_duplicate_session(self):
        created = self._create_payment_session()
        self.assertEqual(created.status_code, 201)
        redirect_url = created.get_json()["data"]["redirect_url"]
        payment_id = created.get_json()["data"]["payment"]["id"]

        resumed = self._create_payment_session()
        order_detail = self.client.get(
            f"/api/orders/{self.order.id}",
            headers=self._headers(self.user_token),
        )

        self.assertEqual(resumed.status_code, 200)
        self.assertEqual(resumed.get_json()["data"]["redirect_url"], redirect_url)
        self.assertEqual(
            order_detail.get_json()["data"]["payments"][-1]["redirect_url"],
            redirect_url,
        )
        self.assertEqual(
            Payment.query.filter_by(order_id=self.order.id, provider="midtrans").count(),
            1,
        )
        self.assertEqual(
            resumed.get_json()["data"]["payment"]["id"],
            payment_id,
        )

    def test_midtrans_amount_uses_recalculated_order_total_after_voucher(self):
        self._create_voucher()
        self.assertEqual(self._apply().status_code, 200)

        order = db.session.get(Order, self.order.id)
        order.total = Decimal("999999")
        db.session.commit()

        class SnapClient:
            parameter = None

            def create_transaction(self, parameter):
                self.parameter = parameter
                return {
                    "token": f"snap-{order.id}",
                    "redirect_url": f"https://midtrans.test/{order.id}",
                }

        snap_client = SnapClient()
        with patch(
            "app.services.payment_service.get_midtrans_client",
            return_value=snap_client,
        ):
            response = self.client.post(
                "/api/payments/create",
                json={"order_id": order.id, "total": 1},
                headers=self._headers(self.user_token),
            )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            snap_client.parameter["transaction_details"]["gross_amount"],
            18000,
        )
        payment = Payment.query.filter_by(provider="midtrans").one()
        db.session.refresh(order)
        self.assertEqual(payment.amount, Decimal("18000"))
        self.assertEqual(order.total, Decimal("18000"))

    def test_booking_flow_creates_order_items_applies_voucher_then_reserves_at_checkout(self):
        voucher = self._create_voucher()
        order_response = self.client.post(
            "/api/orders",
            json={"total": 999999},
            headers=self._headers(self.user_token),
        )
        self.assertEqual(order_response.status_code, 201)
        order_id = order_response.get_json()["data"]["id"]
        item_response = self.client.post(
            "/api/order-items/",
            json={
                "order_id": order_id,
                "ticket_category_id": self.ticket_category.id,
                "qty": 2,
            },
            headers=self._headers(self.user_token),
        )
        self.assertEqual(item_response.status_code, 201)
        self.assertEqual(
            item_response.get_json()["data"]["order"]["total"],
            20000,
        )
        voucher_response = self.client.post(
            f"/api/orders/{order_id}/voucher",
            json={"code": voucher.code},
            headers=self._headers(self.user_token),
        )
        self.assertEqual(voucher_response.status_code, 200)
        self.assertEqual(
            voucher_response.get_json()["data"]["total"],
            18000,
        )
        self.assertEqual(VoucherClaim.query.count(), 0)

        order = db.session.get(Order, order_id)
        payment_response = self._create_payment_session(order)
        self.assertEqual(payment_response.status_code, 201)
        self.assertEqual(
            payment_response.get_json()["data"]["payment"]["amount"],
            18000,
        )
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            2,
        )
        self.assertEqual(VoucherClaim.query.count(), 1)

    def test_existing_pending_session_without_ledger_is_not_reused(self):
        payment = Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="pending",
            amount=self.order.total,
            raw_response={"token": "old-token"},
        )
        db.session.add(payment)
        db.session.commit()

        response = self._create_payment_session()

        self.assertEqual(response.status_code, 409)
        self.assertIn("Reservasi sesi pembayaran tidak lengkap", response.get_json()["message"])
        self.assertEqual(TicketReservation.query.count(), 0)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )

    def test_payment_success_confirms_reservations_and_duplicate_is_idempotent(self):
        voucher = self._create_voucher(quota=1)
        self.assertEqual(self._apply().status_code, 200)
        create_response = self._create_payment_session()
        self.assertEqual(create_response.status_code, 201)
        payment_id = create_response.get_json()["data"]["payment"]["id"]
        payment = db.session.get(Payment, payment_id)

        first = self._notify_payment(payment, "settlement")
        self.assertEqual(first.status_code, 200)
        db.session.expire_all()
        order = db.session.get(Order, self.order.id)
        payment = db.session.get(Payment, payment_id)
        self.assertEqual(order.status, "paid")
        self.assertEqual(payment.status, "success")
        self.assertIsNotNone(payment.paid_at)
        self.assertEqual(
            TicketReservation.query.filter_by(
                payment_id=payment_id,
                status="confirmed",
            ).count(),
            1,
        )
        self.assertEqual(
            VoucherClaim.query.filter_by(
                voucher_id=voucher.id,
                order_id=self.order.id,
                status="redeemed",
            ).count(),
            1,
        )
        self.assertEqual(Ticket.query.count(), 2)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            2,
        )
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )

        duplicate = self._notify_payment(payment, "settlement")
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(Ticket.query.count(), 2)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            2,
        )

    def test_invalid_midtrans_signature_is_rejected_without_state_change(self):
        create_response = self._create_payment_session()
        self.assertEqual(create_response.status_code, 201)
        payment = db.session.get(
            Payment,
            create_response.get_json()["data"]["payment"]["id"],
        )

        response = self._notify_payment(
            payment,
            "settlement",
            signature_override="invalid-signature",
        )

        self.assertEqual(response.status_code, 403)
        db.session.expire_all()
        self.assertEqual(db.session.get(Order, self.order.id).status, "pending")
        self.assertEqual(db.session.get(Payment, payment.id).status, "pending")
        self.assertEqual(Ticket.query.count(), 0)
        self.assertEqual(
            TicketReservation.query.filter_by(
                payment_id=payment.id,
                status="reserved",
            ).count(),
            1,
        )

    def test_payment_status_endpoint_syncs_gateway_and_checks_owner(self):
        create_response = self._create_payment_session()
        self.assertEqual(create_response.status_code, 201)
        payment = db.session.get(
            Payment,
            create_response.get_json()["data"]["payment"]["id"],
        )
        gateway_order_id = payment.gateway_order_id
        gateway_data = {
            "order_id": gateway_order_id,
            "gross_amount": str(int(payment.amount)),
            "transaction_status": "pending",
            "transaction_id": f"txn-{payment.id}",
            "payment_type": "bank_transfer",
        }

        with patch(
            "app.controllers.payment.payment_controller.get_transaction_status",
            return_value=gateway_data,
        ) as status_lookup:
            response = self.client.get(
                f"/api/payments/status?order_id={self.order.id}",
                headers=self._headers(self.user_token),
            )
            self.assertEqual(response.status_code, 200)
            self.assertEqual(
                response.get_json()["data"]["midtrans"]["transaction_status"],
                "pending",
            )
            self.assertEqual(
                db.session.get(Order, self.order.id).status,
                "pending",
            )

            gateway_data["transaction_status"] = "settlement"
            response = self.client.get(
                f"/api/payments/status?order_id={self.order.id}",
                headers=self._headers(self.user_token),
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(db.session.get(Order, self.order.id).status, "paid")
        self.assertEqual(db.session.get(Payment, payment.id).status, "success")
        self.assertEqual(Ticket.query.count(), 2)
        self.assertEqual(status_lookup.call_count, 2)

        denied = self.client.get(
            f"/api/payments/status?order_id={self.order.id}",
            headers=self._headers(self.other_user_token),
        )
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(status_lookup.call_count, 2)

    def test_gateway_settlement_after_expiration_does_not_reactivate_order(self):
        create_response = self._create_payment_session()
        self.assertEqual(create_response.status_code, 201)
        payment = db.session.get(
            Payment,
            create_response.get_json()["data"]["payment"]["id"],
        )
        self.order.expired_at = (
            datetime.now(timezone.utc).replace(tzinfo=None)
            - timedelta(seconds=1)
        )
        db.session.commit()

        with patch(
            "app.controllers.payment.payment_controller.get_transaction_status",
            return_value={
                "order_id": payment.gateway_order_id,
                "gross_amount": str(int(payment.amount)),
                "transaction_status": "settlement",
                "transaction_id": f"txn-{payment.id}",
                "payment_type": "bank_transfer",
            },
        ):
            response = self.client.get(
                f"/api/payments/status?order_id={self.order.id}",
                headers=self._headers(self.user_token),
            )

        self.assertEqual(response.status_code, 200)
        db.session.expire_all()
        self.assertEqual(db.session.get(Order, self.order.id).status, "expired")
        payment = db.session.get(Payment, payment.id)
        self.assertEqual(payment.status, "success")
        self.assertIsNotNone(payment.late_settlement_at)
        self.assertEqual(Ticket.query.count(), 0)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )

    def test_late_settlement_with_existing_tickets_does_not_increase_sold(self):
        response = self._create_payment_session()
        self.assertEqual(response.status_code, 201)

        payment_id = response.get_json()["data"]["payment"]["id"]
        payment = db.session.get(Payment, payment_id)

        order_item = OrderItem.query.filter_by(
            order_id=self.order.id
        ).first()

        # Simulasikan dua tiket sudah diterbitkan sebelumnya.
        self.ticket_category.sold = 2

        db.session.add_all([
            Ticket(
                order_item_id=order_item.id,
                owner_user_id=self.user.id,
                ticket_number="TKT-EXISTING-001",
                qr_code="QR-EXISTING-001",
                status="issued",
            ),
            Ticket(
                order_item_id=order_item.id,
                owner_user_id=self.user.id,
                ticket_number="TKT-EXISTING-002",
                qr_code="QR-EXISTING-002",
                status="issued",
            ),
        ])
        db.session.commit()

        # Settlement diterima ketika tiket sudah tersedia.
        result = self._notify_payment(payment, "settlement")
        self.assertEqual(result.status_code, 200)

        db.session.expire_all()

        payment = db.session.get(Payment, payment_id)
        category = db.session.get(
            TicketCategory,
            self.ticket_category.id,
        )

        self.assertEqual(payment.status, "success")
        self.assertEqual(
            payment.late_settlement_reason,
            "tickets_already_issued",
        )
        self.assertEqual(Ticket.query.count(), 2)

        # Stok terjual tidak boleh bertambah lagi.
        self.assertEqual(category.sold, 2)

        # Reservasi pembayaran yang terlambat harus dilepas.
        self.assertEqual(category.reserved, 0)
        self.assertEqual(
            TicketReservation.query.filter_by(
                payment_id=payment_id,
                status="released",
            ).count(),
            1,
        )

    
def test_late_settlement_with_existing_tickets_does_not_increase_sold(self):
    response = self._create_payment_session()
    self.assertEqual(response.status_code, 201)

    payment_id = response.get_json()["data"]["payment"]["id"]
    payment = db.session.get(Payment, payment_id)

    order_item = OrderItem.query.filter_by(
        order_id=self.order.id
    ).first()

    # Simulasikan dua tiket sudah diterbitkan sebelumnya.
    self.ticket_category.sold = 2

    db.session.add_all([
        Ticket(
            order_item_id=order_item.id,
            owner_user_id=self.user.id,
            ticket_number="TKT-EXISTING-001",
            qr_code="QR-EXISTING-001",
            status="issued",
        ),
        Ticket(
            order_item_id=order_item.id,
            owner_user_id=self.user.id,
            ticket_number="TKT-EXISTING-002",
            qr_code="QR-EXISTING-002",
            status="issued",
        ),
    ])
    db.session.commit()

    # Settlement diterima ketika tiket sudah tersedia.
    result = self._notify_payment(payment, "settlement")
    self.assertEqual(result.status_code, 200)

    db.session.expire_all()

    payment = db.session.get(Payment, payment_id)
    category = db.session.get(
        TicketCategory,
        self.ticket_category.id,
    )

    self.assertEqual(payment.status, "success")
    self.assertEqual(
        payment.late_settlement_reason,
        "tickets_already_issued",
    )
    self.assertEqual(Ticket.query.count(), 2)

    # Stok terjual tidak boleh bertambah lagi.
    self.assertEqual(category.sold, 2)

    # Reservasi pembayaran yang terlambat harus dilepas.
    self.assertEqual(category.reserved, 0)
    self.assertEqual(
        TicketReservation.query.filter_by(
            payment_id=payment_id,
            status="released",
        ).count(),
        1,
    )


    def test_expired_payment_releases_reservations_and_cannot_be_retried(self):
        voucher = self._create_voucher(quota=2)
        self.assertEqual(self._apply().status_code, 200)
        first_response = self._create_payment_session()
        self.assertEqual(first_response.status_code, 201)
        first_id = first_response.get_json()["data"]["payment"]["id"]
        first_payment = db.session.get(Payment, first_id)

        expired = self._notify_payment(first_payment, "expire")
        self.assertEqual(expired.status_code, 200)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )
        self.assertEqual(
            TicketReservation.query.filter_by(
                payment_id=first_id,
                status="released",
            ).count(),
            1,
        )
        claim = VoucherClaim.query.filter_by(
            voucher_id=voucher.id,
            order_id=self.order.id,
        ).one()
        self.assertEqual(claim.status, "released")

        repeated_expiry = self._notify_payment(first_payment, "expire")
        self.assertEqual(repeated_expiry.status_code, 200)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )

        retry = self._create_payment_session()
        self.assertEqual(retry.status_code, 400)
        self.assertEqual(retry.get_json()["order_status"], "expired")
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )
        self.assertEqual(claim.status, "released")

    def test_local_expiration_releases_inventory_once_and_late_settlement_stays_closed(self):
        voucher = self._create_voucher(quota=2)
        self.assertEqual(self._apply().status_code, 200)
        created = self._create_payment_session()
        self.assertEqual(created.status_code, 201)
        payment_id = created.get_json()["data"]["payment"]["id"]
        payment = db.session.get(Payment, payment_id)
        self.order.expired_at = datetime.utcnow() - timedelta(seconds=1)
        db.session.commit()

        first_read = self.client.get(
            f"/api/orders/{self.order.id}",
            headers=self._headers(self.user_token),
        )
        self.assertEqual(first_read.status_code, 200)
        self.assertEqual(first_read.get_json()["data"]["status"], "expired")
        db.session.refresh(payment)
        self.assertEqual(payment.status, "expired")
        self.assertTrue(payment.raw_response["local_expiration"])
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )
        claim = VoucherClaim.query.filter_by(
            voucher_id=voucher.id,
            order_id=self.order.id,
        ).one()
        self.assertEqual(claim.status, "released")

        self.assertEqual(expire_pending_orders(), 0)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )

        late_callback = self._notify_payment(payment, "settlement")
        self.assertEqual(late_callback.status_code, 200)
        db.session.refresh(self.order)
        db.session.refresh(payment)
        self.assertEqual(self.order.status, "expired")
        self.assertEqual(payment.status, "success")
        self.assertIsNotNone(payment.late_settlement_at)
        self.assertEqual(Ticket.query.count(), 0)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            0,
        )

    def test_ticket_quota_is_reserved_once_across_competing_checkouts(self):
        self.ticket_category.stock = 2
        second_order = Order(
            user_id=self.other_user.id,
            order_number="ORD-VOUCHER-OTHER",
            status="pending",
            total=10000,
            discount_amount=0,
            channel="online",
        )
        db.session.add(second_order)
        db.session.flush()
        db.session.add(OrderItem(
            order_id=second_order.id,
            ticket_category_id=self.ticket_category.id,
            qty=1,
            price=10000,
        ))
        db.session.commit()

        first = self._create_payment_session()
        second = self._create_payment_session(
            second_order,
            token=self.other_user_token,
        )

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 409)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            2,
        )
        self.assertEqual(Payment.query.count(), 1)

    def test_reserved_voucher_quota_cannot_be_reserved_by_another_checkout(self):
        self._create_voucher(quota=1)
        self.assertEqual(self._apply().status_code, 200)

        second_order = Order(
            user_id=self.other_user.id,
            order_number="ORD-VOUCHER-OTHER",
            status="pending",
            total=10000,
            discount_amount=0,
            channel="online",
        )
        db.session.add(second_order)
        db.session.flush()
        db.session.add(OrderItem(
            order_id=second_order.id,
            ticket_category_id=self.ticket_category.id,
            qty=1,
            price=10000,
        ))
        db.session.commit()
        second_voucher = self.client.post(
            f"/api/orders/{second_order.id}/voucher",
            json={"code": "SAVE10"},
            headers=self._headers(self.other_user_token),
        )
        self.assertEqual(second_voucher.status_code, 200)

        first_payment = self._create_payment_session()
        second_payment = self._create_payment_session(
            second_order,
            token=self.other_user_token,
        )

        self.assertEqual(first_payment.status_code, 201)
        self.assertEqual(second_payment.status_code, 409)
        self.assertEqual(VoucherClaim.query.count(), 1)

    def test_cancelled_order_late_settlement_is_audited_without_reactivating_quota(self):
        voucher = self._create_voucher(quota=1)
        self.assertEqual(self._apply().status_code, 200)
        create_response = self._create_payment_session()
        self.assertEqual(create_response.status_code, 201)
        payment_id = create_response.get_json()["data"]["payment"]["id"]
        payment = db.session.get(Payment, payment_id)

        with patch(
            "app.controllers.payment.payment_controller.get_transaction_status",
            return_value={
                "order_id": payment.gateway_order_id,
                "gross_amount": str(int(payment.amount)),
                "transaction_status": "cancel",
                "transaction_id": f"txn-{payment.id}",
            },
        ):
            cancel_response = self.client.patch(
                f"/api/orders/{self.order.id}/cancel",
                headers=self._headers(self.user_token),
            )
        self.assertEqual(cancel_response.status_code, 200)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )
        claim = VoucherClaim.query.filter_by(
            voucher_id=voucher.id,
            order_id=self.order.id,
        ).one()
        self.assertEqual(claim.status, "released")

        settled = self._notify_payment(payment, "settlement")
        self.assertEqual(settled.status_code, 200)
        db.session.expire_all()
        order = db.session.get(Order, self.order.id)
        payment = db.session.get(Payment, payment_id)
        late_settlement_at = payment.late_settlement_at
        self.assertEqual(order.status, "cancelled")
        self.assertEqual(payment.status, "success")
        self.assertIsNotNone(late_settlement_at)
        self.assertEqual(payment.late_settlement_reason, "order_not_pending")
        self.assertEqual(Ticket.query.count(), 0)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            0,
        )
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )

        duplicate = self._notify_payment(payment, "settlement")
        self.assertEqual(duplicate.status_code, 200)
        db.session.refresh(payment)
        self.assertEqual(payment.late_settlement_at, late_settlement_at)
        self.assertEqual(Ticket.query.count(), 0)

    def test_legacy_order_with_successful_payment_keeps_inconsistent_total(self):
        voucher = self._set_legacy_snapshot()
        payment = Payment(
            order_id=self.order.id,
            provider="cash",
            status="success",
            amount=Decimal("12345"),
            paid_at=datetime.utcnow(),
        )
        db.session.add(payment)
        db.session.commit()

        with self.assertRaisesRegex(ValueError, "pembayaran berhasil"):
            recalculate_order_total(db.session.get(Order, self.order.id))
        db.session.rollback()

        order = db.session.get(Order, self.order.id)
        snapshot = db.session.get(
            OrderVoucher,
            (self.order.id, voucher.id),
        )
        self.assertEqual(order.total, Decimal("12345"))
        self.assertEqual(order.discount_amount, Decimal("3000"))
        self.assertIsNotNone(snapshot)
        self.assertTrue(snapshot.is_legacy_snapshot)
        self.assertEqual(snapshot.discount_amount, Decimal("3000"))
        self.assertEqual(payment.amount, Decimal("12345"))

    def test_legacy_order_midtrans_session_blocks_get_and_item_mutations(self):
        voucher = self._set_legacy_snapshot()
        payment = Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="pending",
            amount=Decimal("12345"),
            raw_response={"token": "legacy-snap-token"},
        )
        db.session.add(payment)
        db.session.commit()

        get_response = self.client.get(
            f"/api/orders/{self.order.id}",
            headers=self._headers(self.user_token),
        )
        self.assertEqual(get_response.status_code, 200)
        self.assertEqual(get_response.get_json()["data"]["total"], 12345)

        item = OrderItem.query.filter_by(order_id=self.order.id).first()
        create_response = self.client.post(
            "/api/order-items/",
            json={
                "order_id": self.order.id,
                "ticket_category_id": self.ticket_category.id,
                "qty": 1,
            },
            headers=self._headers(self.user_token),
        )
        update_response = self.client.put(
            f"/api/order-items/{item.id}",
            json={"qty": 3},
            headers=self._headers(self.user_token),
        )
        delete_response = self.client.delete(
            f"/api/order-items/{item.id}",
            headers=self._headers(self.user_token),
        )

        self.assertEqual(create_response.status_code, 400)
        self.assertEqual(update_response.status_code, 400)
        self.assertEqual(delete_response.status_code, 400)

        db.session.expire_all()
        order = db.session.get(Order, self.order.id)
        item = OrderItem.query.filter_by(order_id=self.order.id).first()
        self.assertEqual(
            OrderItem.query.filter_by(order_id=self.order.id).count(),
            1,
        )
        snapshot = db.session.get(
            OrderVoucher,
            (self.order.id, voucher.id),
        )
        persisted_payment = db.session.get(Payment, payment.id)
        self.assertEqual(order.total, Decimal("12345"))
        self.assertEqual(order.discount_amount, Decimal("3000"))
        self.assertEqual(item.qty, 2)
        self.assertIsNotNone(snapshot)
        self.assertTrue(snapshot.is_legacy_snapshot)
        self.assertEqual(snapshot.discount_amount, Decimal("3000"))
        self.assertEqual(persisted_payment.amount, Decimal("12345"))

    def test_order_voucher_snapshots_store_each_voucher_discount(self):
        first = self._create_voucher(
            code="FIRST",
            discount=10,
            allow_combination=True,
        )
        second = self._create_voucher(
            code="SECOND",
            type="fixed",
            discount=1000,
            allow_combination=True,
        )

        db.session.add_all([
            OrderVoucher(
                order_id=self.order.id,
                voucher_id=first.id,
                voucher_code=first.code,
                discount_type=first.type,
                discount_value=first.discount,
                min_transaction=first.min_transaction,
                max_discount=first.max_discount,
                event_id=first.event_id,
                allow_combination=first.allow_combination,
                discount_amount=2000,
            ),
            OrderVoucher(
                order_id=self.order.id,
                voucher_id=second.id,
                voucher_code=second.code,
                discount_type=second.type,
                discount_value=second.discount,
                min_transaction=second.min_transaction,
                max_discount=second.max_discount,
                event_id=second.event_id,
                allow_combination=second.allow_combination,
                discount_amount=1000,
            ),
        ])
        db.session.commit()

        order = db.session.get(Order, self.order.id)
        discounts_by_code = {
            row.voucher_code: row.discount_amount
            for row in order.applied_vouchers
        }
        self.assertEqual(
            discounts_by_code,
            {
                "FIRST": Decimal("2000.00"),
                "SECOND": Decimal("1000.00"),
            },
        )

    def test_non_combinable_voucher_cannot_be_combined(self):
        self._create_voucher(
            code="SOLO",
            allow_combination=False,
        )
        self._create_voucher(
            code="SECOND",
            allow_combination=True,
        )

        first_response = self._apply("SOLO")
        second_response = self._apply("SECOND")

        self.assertEqual(first_response.status_code, 200)
        self.assertEqual(second_response.status_code, 400)
        self.assertIn("tidak dapat digabung", second_response.get_json()["message"])
        self.assertEqual(
            OrderVoucher.query.filter_by(order_id=self.order.id).count(),
            1,
        )

    def test_percentages_apply_before_fixed_discounts_and_sequentially(self):
        self._create_voucher(
            code="FIXED",
            type="fixed",
            discount=5000,
        )
        self._create_voucher(
            code="PERCENT",
            type="percentage",
            discount=10,
        )

        self.assertEqual(self._apply("FIXED").status_code, 200)
        response = self._apply("PERCENT")

        self.assertEqual(response.status_code, 200)
        data = response.get_json()["data"]
        self.assertEqual(data["discount_amount"], 7000)
        self.assertEqual(data["total"], 13000)
        self.assertEqual(
            {
                voucher["voucher_code"]: voucher["discount_amount"]
                for voucher in data["vouchers"]
            },
            {"FIXED": 5000, "PERCENT": 2000},
        )

    def test_each_voucher_maximum_discount_is_applied(self):
        self._create_voucher(
            code="CAPPED",
            discount=50,
            max_discount=3000,
        )
        self._create_voucher(
            code="FIXED-CAPPED",
            type="fixed",
            discount=5000,
            max_discount=1000,
        )

        self.assertEqual(self._apply("CAPPED").status_code, 200)
        response = self._apply("FIXED-CAPPED")

        self.assertEqual(response.status_code, 200)
        data = response.get_json()["data"]
        self.assertEqual(data["discount_amount"], 4000)
        self.assertEqual(data["total"], 16000)
        self.assertEqual(
            {
                voucher["voucher_code"]: voucher["discount_amount"]
                for voucher in data["vouchers"]
            },
            {"CAPPED": 3000, "FIXED-CAPPED": 1000},
        )

    def test_discount_cannot_make_order_total_negative(self):
        self._create_voucher(
            code="LARGE",
            type="fixed",
            discount=50000,
        )

        response = self._apply("LARGE")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["data"]["discount_amount"], 20000)
        self.assertEqual(response.get_json()["data"]["total"], 0)

    def test_percentage_discount_rounds_to_nearest_whole_rupiah(self):
        order_item = OrderItem.query.filter_by(order_id=self.order.id).first()
        order_item.price = 10005
        order_item.qty = 1
        db.session.commit()
        self._create_voucher(discount=10)

        response = self._apply()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["data"]["subtotal"], 10005)
        self.assertEqual(response.get_json()["data"]["discount_amount"], 1001)
        self.assertEqual(response.get_json()["data"]["total"], 9004)

    def test_event_scoped_discount_uses_only_that_event_subtotal(self):
        other_event = self._create_event(2, "other-event")
        other_category = TicketCategory(
            id=2,
            event_id=other_event.id,
            name="Other Event",
            price=50000,
            stock=20,
            sold=0,
            active=True,
        )
        db.session.add(other_category)
        db.session.add(OrderItem(
            order_id=self.order.id,
            ticket_category_id=other_category.id,
            qty=1,
            price=50000,
        ))
        db.session.commit()
        self._create_voucher(event_id=self.event.id, discount=10)

        response = self._apply()

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["data"]["subtotal"], 70000)
        self.assertEqual(response.get_json()["data"]["discount_amount"], 2000)
        self.assertEqual(response.get_json()["data"]["total"], 68000)

    def test_event_minimum_uses_only_event_subtotal(self):
        other_event = self._create_event(2, "large-other-event")
        other_category = TicketCategory(
            id=2,
            event_id=other_event.id,
            name="Other Event",
            price=50000,
            stock=20,
            sold=0,
            active=True,
        )
        db.session.add(other_category)
        db.session.add(OrderItem(
            order_id=self.order.id,
            ticket_category_id=other_category.id,
            qty=1,
            price=50000,
        ))
        db.session.commit()
        self._create_voucher(
            event_id=self.event.id,
            min_transaction=20001,
        )

        response = self._apply()

        self.assertEqual(response.status_code, 400)
        self.assertIn("Minimum transaksi", response.get_json()["message"])

    def test_general_discount_is_allocated_before_event_scoped_discount(self):
        other_event = self._create_event(2, "other-event")
        other_category = TicketCategory(
            id=2,
            event_id=other_event.id,
            name="Other Event",
            price=30000,
            stock=20,
            sold=0,
            active=True,
        )
        db.session.add(other_category)
        db.session.add(OrderItem(
            order_id=self.order.id,
            ticket_category_id=other_category.id,
            qty=1,
            price=30000,
        ))
        db.session.commit()
        self._create_voucher(
            code="GENERAL",
            discount=50,
        )
        self._create_voucher(
            code="EVENT",
            event_id=self.event.id,
            discount=10,
        )

        self.assertEqual(self._apply("GENERAL").status_code, 200)
        response = self._apply("EVENT")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["data"]["discount_amount"], 26000)
        self.assertEqual(response.get_json()["data"]["total"], 24000)
        self.assertEqual(
            {
                voucher["voucher_code"]: voucher["discount_amount"]
                for voucher in response.get_json()["data"]["vouchers"]
            },
            {"GENERAL": 25000, "EVENT": 1000},
        )

    def test_remove_one_voucher_preserves_other_applied_voucher(self):
        self._create_voucher(code="FIRST", discount=10)
        self._create_voucher(
            code="SECOND",
            type="fixed",
            discount=1000,
        )
        self.assertEqual(self._apply("FIRST").status_code, 200)
        self.assertEqual(self._apply("SECOND").status_code, 200)

        response = self.client.delete(
            f"/api/orders/{self.order.id}/voucher",
            json={"code": "FIRST"},
            headers=self._headers(self.user_token),
        )

        self.assertEqual(response.status_code, 200)
        data = response.get_json()["data"]
        self.assertEqual(data["voucher_code"], "SECOND")
        self.assertEqual(data["discount_amount"], 1000)
        self.assertEqual(data["total"], 19000)
        self.assertEqual(len(data["vouchers"]), 1)

    def test_legacy_order_keeps_its_discount_snapshot_after_voucher_deactivation(self):
        voucher = self._create_voucher(
            status="inactive",
            code="LEGACY",
        )
        self.order.voucher_id = voucher.id
        self.order.discount_amount = Decimal("3000")
        self.order.total = Decimal("17000")
        db.session.add(OrderVoucher(
            order_id=self.order.id,
            voucher_id=voucher.id,
            voucher_code=voucher.code,
            discount_type=voucher.type,
            discount_value=voucher.discount,
            min_transaction=voucher.min_transaction,
            max_discount=voucher.max_discount,
            event_id=voucher.event_id,
            allow_combination=True,
            discount_amount=Decimal("3000"),
            is_legacy_snapshot=True,
        ))
        db.session.commit()

        totals = recalculate_order_total(
            db.session.get(Order, self.order.id)
        )

        self.assertEqual(totals["discount_amount"], Decimal("3000"))
        self.assertEqual(totals["total"], Decimal("17000"))

    def test_claim_history_survives_user_deletion_with_user_id_anonymized(self):
        voucher = self._create_voucher()
        claim = VoucherClaim(
            voucher_id=voucher.id,
            user_id=self.other_user.id,
            used_at=datetime.now(timezone.utc),
        )
        db.session.add(claim)
        db.session.commit()
        claim_id = claim.id

        db.session.delete(self.other_user)
        db.session.commit()

        retained_claim = db.session.get(VoucherClaim, claim_id)
        self.assertIsNotNone(retained_claim)
        self.assertIsNone(retained_claim.user_id)
        self.assertEqual(retained_claim.voucher_id, voucher.id)
        self.assertEqual(retained_claim.used_at, claim.used_at)

    def test_claims_are_unique_per_voucher_and_order(self):
        voucher = self._create_voucher()
        db.session.add(VoucherClaim(
            voucher_id=voucher.id,
            user_id=self.user.id,
            order_id=self.order.id,
            status="reserved",
        ))
        db.session.commit()

        db.session.add(VoucherClaim(
            voucher_id=voucher.id,
            user_id=self.user.id,
            order_id=self.order.id,
            status="reserved",
        ))
        with self.assertRaises(IntegrityError):
            db.session.commit()
        db.session.rollback()

    def test_downgrade_allows_only_representable_legacy_voucher_data(self):
        engine = create_engine("sqlite:///:memory:")
        try:
            with engine.begin() as connection:
                connection.execute(text(
                    "CREATE TABLE vouchers ("
                    "id INTEGER PRIMARY KEY, code TEXT, type TEXT, discount NUMERIC, "
                    "min_transaction NUMERIC, max_discount NUMERIC, event_id INTEGER, "
                    "quota INTEGER, status TEXT, allow_combination BOOLEAN)"
                ))
                connection.execute(text(
                    "CREATE TABLE orders ("
                    "id INTEGER PRIMARY KEY, voucher_id INTEGER, discount_amount NUMERIC)"
                ))
                connection.execute(text(
                    "CREATE TABLE order_vouchers ("
                    "order_id INTEGER, voucher_id INTEGER, voucher_code TEXT, "
                    "discount_type TEXT, discount_value NUMERIC, min_transaction NUMERIC, "
                    "max_discount NUMERIC, event_id INTEGER, allow_combination BOOLEAN, "
                    "discount_amount NUMERIC, is_legacy_snapshot BOOLEAN)"
                ))
                connection.execute(text(
                    "CREATE TABLE voucher_claims ("
                    "id INTEGER PRIMARY KEY, user_id INTEGER, order_id INTEGER, "
                    "payment_id INTEGER, status TEXT)"
                ))
                connection.execute(text(
                    "INSERT INTO vouchers VALUES "
                    "(1, 'OLD', 'fixed', 10, 0, NULL, NULL, 0, 'inactive', TRUE)"
                ))
                connection.execute(text(
                    "INSERT INTO orders VALUES (1, 1, 10)"
                ))
                connection.execute(text(
                    "INSERT INTO order_vouchers VALUES "
                    "(1, 1, 'OLD', 'fixed', 10, 0, NULL, NULL, TRUE, 10, TRUE)"
                ))
                connection.execute(text(
                    "INSERT INTO voucher_claims VALUES "
                    "(1, 1, NULL, NULL, 'legacy')"
                ))

                MULTI_VOUCHER_MIGRATION._assert_downgrade_safe(connection)

                connection.execute(text(
                    "UPDATE voucher_claims SET status = 'redeemed' WHERE id = 1"
                ))
                with self.assertRaisesRegex(RuntimeError, "cannot be represented"):
                    MULTI_VOUCHER_MIGRATION._assert_downgrade_safe(connection)
        finally:
            engine.dispose()

    def test_voucher_requires_order_items(self):
        self._create_voucher()
        empty_order = Order(
            id=2,
            user_id=self.user.id,
            order_number="ORD-VOUCHER-EMPTY",
            status="pending",
            total=0,
            discount_amount=0,
            channel="online",
        )
        db.session.add(empty_order)
        db.session.commit()

        response = self.client.post(
            f"/api/orders/{empty_order.id}/voucher",
            json={"code": "SAVE10"},
            headers=self._headers(self.user_token),
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("belum memiliki item", response.get_json()["message"])

    def test_event_manager_can_configure_and_activate_owned_voucher(self):
        self.event.created_by = self.manager.id
        db.session.commit()
        payload = {
            "event_id": self.event.id,
            "code": "MANAGER10",
            "type": "percentage",
            "discount": 10,
            "min_transaction": 0,
            "quota": 5,
            "status": "draft",
            "allow_combination": False,
            "start_date": date.today().isoformat(),
            "end_date": (date.today() + timedelta(days=5)).isoformat(),
        }

        created = self.client.post(
            "/api/vouchers/",
            json=payload,
            headers=self._headers(self.manager_token),
        )
        self.assertEqual(created.status_code, 201)
        voucher_data = created.get_json()["data"]
        self.assertEqual(voucher_data["status"], "draft")
        self.assertFalse(voucher_data["allow_combination"])

        activated = self.client.patch(
            f"/api/vouchers/{voucher_data['id']}/status",
            json={"status": "active"},
            headers=self._headers(self.manager_token),
        )
        self.assertEqual(activated.status_code, 200)
        self.assertEqual(activated.get_json()["data"]["status"], "active")

    def test_event_manager_cannot_manage_another_events_voucher(self):
        voucher = self._create_voucher(event_id=self.event.id, status="inactive")
        response = self.client.patch(
            f"/api/vouchers/{voucher.id}/status",
            json={"status": "active"},
            headers=self._headers(self.manager_token),
        )
        self.assertEqual(response.status_code, 404)
        db.session.refresh(voucher)
        self.assertEqual(voucher.status, "inactive")

    def test_apply_voucher_reports_quota_consumed_by_other_order(self):
        voucher = self._create_voucher(quota=1)
        db.session.add(VoucherClaim(
            voucher_id=voucher.id,
            user_id=self.other_user.id,
            order_id=None,
            status="redeemed",
        ))
        db.session.commit()

        response = self._apply()
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.get_json()["available_quota"], 0)
        self.assertIn("Kuota voucher", response.get_json()["message"])

    def test_zero_total_order_is_paid_internally_and_idempotently(self):
        voucher = self._create_voucher(
            code="FREE100",
            discount=100,
            quota=1,
        )
        applied = self._apply(code=voucher.code)
        self.assertEqual(applied.status_code, 200)
        self.assertEqual(applied.get_json()["data"]["total"], 0)

        with patch(
            "app.controllers.payment.payment_controller.create_snap_transaction",
            side_effect=AssertionError("free checkout must not call Midtrans"),
        ):
            first = self.client.post(
                "/api/payments/create",
                json={"order_id": self.order.id},
                headers=self._headers(self.user_token),
            )
            second = self.client.post(
                "/api/payments/create",
                json={"order_id": self.order.id},
                headers=self._headers(self.user_token),
            )

        self.assertEqual(first.status_code, 201)
        self.assertTrue(first.get_json()["data"]["free_order"])
        self.assertEqual(second.status_code, 200)
        self.assertEqual(Payment.query.filter_by(provider="internal").count(), 1)
        self.assertEqual(Ticket.query.count(), 2)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            2,
        )
        claim = VoucherClaim.query.filter_by(
            voucher_id=voucher.id,
            order_id=self.order.id,
        ).one()
        self.assertEqual(claim.status, "redeemed")

    def test_midtrans_timeout_keeps_durable_payment_and_reservations(self):
        with patch(
            "app.controllers.payment.payment_controller.create_snap_transaction",
            side_effect=TimeoutError(),
        ):
            response = self.client.post(
                "/api/payments/create",
                json={"order_id": self.order.id},
                headers=self._headers(self.user_token),
            )

        self.assertEqual(response.status_code, 202)
        payment = Payment.query.one()
        self.assertEqual(payment.status, "pending")
        self.assertEqual(payment.raw_response["session_state"], "unknown")
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            2,
        )

        with patch(
            "app.controllers.payment.payment_controller.get_transaction_status",
            side_effect=TimeoutError(),
        ):
            result = self.client.post(
                "/api/payments/reconcile",
                headers=self._headers(self.admin_token),
            )
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.get_json()["data"]["unresolved"], 1)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            2,
        )
        self.assertEqual(
            PaymentReconciliationEvent.query.filter_by(
                reason="gateway_status_unknown"
            ).count(),
            1,
        )

    def test_gateway_session_survives_local_response_commit_failure(self):
        original_commit = db.session.commit
        commit_count = {"value": 0}

        def fail_after_gateway_session():
            commit_count["value"] += 1
            if commit_count["value"] == 2:
                raise RuntimeError("simulated local persistence failure")
            return original_commit()

        with patch.object(
            db.session,
            "commit",
            side_effect=fail_after_gateway_session,
        ):
            response = self._create_payment_session()

        self.assertEqual(response.status_code, 202)
        payment = Payment.query.one()
        self.assertEqual(payment.status, "pending")
        self.assertEqual(payment.raw_response["session_state"], "creating")
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            2,
        )
        self.assertEqual(
            TicketReservation.query.filter_by(
                payment_id=payment.id,
                status="reserved",
            ).count(),
            1,
        )

    def test_gateway_expiry_reconciliation_releases_only_that_payment(self):
        created = self._create_payment_session()
        self.assertEqual(created.status_code, 201)
        payment = db.session.get(
            Payment,
            created.get_json()["data"]["payment"]["id"],
        )
        payment.raw_response = {"session_state": "unknown"}
        db.session.commit()

        with patch(
            "app.controllers.payment.payment_controller.get_transaction_status",
            return_value={
                "order_id": payment.gateway_order_id,
                "gross_amount": str(int(payment.amount)),
                "transaction_status": "expire",
                "transaction_id": f"txn-{payment.id}",
            },
        ):
            response = self.client.post(
                "/api/payments/reconcile",
                headers=self._headers(self.admin_token),
            )
        self.assertEqual(response.status_code, 200)
        db.session.refresh(payment)
        self.assertEqual(payment.status, "expired")
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            0,
        )
        self.assertEqual(
            TicketReservation.query.filter_by(
                payment_id=payment.id,
                status="released",
            ).count(),
            1,
        )

    def test_cancel_does_not_release_reservation_while_gateway_is_pending(self):
        created = self._create_payment_session()
        payment = db.session.get(
            Payment,
            created.get_json()["data"]["payment"]["id"],
        )
        with patch(
            "app.controllers.payment.payment_controller.get_transaction_status",
            return_value={
                "order_id": payment.gateway_order_id,
                "gross_amount": str(int(payment.amount)),
                "transaction_status": "pending",
                "transaction_id": f"txn-{payment.id}",
            },
        ):
            response = self.client.patch(
                f"/api/orders/{self.order.id}/cancel",
                headers=self._headers(self.user_token),
            )
        self.assertEqual(response.status_code, 409)
        self.assertEqual(self.order.status, "pending")
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            2,
        )

    def test_late_old_payment_does_not_close_active_retry(self):
        first_response = self._create_payment_session()
        first_payment = db.session.get(
            Payment,
            first_response.get_json()["data"]["payment"]["id"],
        )
        self.assertEqual(self._notify_payment(first_payment, "expire").status_code, 200)

        retry_response = self._create_payment_session()
        retry_payment = db.session.get(
            Payment,
            retry_response.get_json()["data"]["payment"]["id"],
        )
        self.assertNotEqual(first_payment.id, retry_payment.id)

        late = self._notify_payment(first_payment, "settlement")
        self.assertEqual(late.status_code, 200)
        db.session.refresh(self.order)
        db.session.refresh(retry_payment)
        self.assertEqual(self.order.status, "pending")
        self.assertEqual(retry_payment.status, "pending")
        self.assertEqual(
            TicketReservation.query.filter_by(
                payment_id=retry_payment.id,
                status="reserved",
            ).count(),
            1,
        )
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).reserved,
            2,
        )

        self.assertEqual(
            self._notify_payment(retry_payment, "settlement").status_code,
            200,
        )
        self.assertEqual(db.session.get(Order, self.order.id).status, "paid")
        self.assertEqual(Ticket.query.count(), 2)

    def test_ambiguous_legacy_webhook_is_recorded_without_guessing_payment(self):
        first = Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="pending",
            amount=self.order.total,
        )
        second = Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="pending",
            amount=self.order.total,
        )
        db.session.add_all([first, second])
        db.session.commit()

        response = self._notify_payment(first, "settlement")
        self.assertEqual(response.status_code, 202)
        self.assertEqual(first.status, "pending")
        self.assertEqual(second.status, "pending")
        self.assertEqual(
            PaymentReconciliationEvent.query.filter_by(
                reason="legacy_callback_ambiguous"
            ).count(),
            1,
        )
        self.assertEqual(Ticket.query.count(), 0)

    def test_full_refund_targets_payment_and_invalidates_tickets_once(self):
        payment_response = self._create_payment_session()
        payment = db.session.get(
            Payment,
            payment_response.get_json()["data"]["payment"]["id"],
        )
        self.assertEqual(
            self._notify_payment(
                payment,
                "settlement",
                payment_type="credit_card",
            ).status_code,
            200,
        )

        requested = self.client.post(
            "/api/refunds/",
            json={
                "order_id": self.order.id,
                "payment_id": payment.id,
                "reason": "Event cancelled",
                "amount": 20000,
                "refund_method": "original_payment",
            },
            headers=self._headers(self.user_token),
        )
        self.assertEqual(requested.status_code, 201)
        refund_id = requested.get_json()["data"]["id"]
        self.assertEqual(requested.get_json()["data"]["payment_id"], payment.id)

        self.event.event_date = jakarta_now().date()
        self.event.start_time = time(0, 0)
        self.event.end_time = time(23, 59)
        self.event.publish_status = "published"
        db.session.commit()
        with patch(
            "app.controllers.refund_controller.refund_transaction",
            return_value={
                "status_code": "200",
                "transaction_status": "refund",
            },
        ):
            approved = self.client.post(
                f"/api/refunds/{refund_id}/approve",
                headers=self._headers(self.admin_token),
            )
        self.assertEqual(approved.status_code, 200)
        db.session.expire_all()
        self.assertEqual(db.session.get(Order, self.order.id).status, "refunded")
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            0,
        )
        self.assertEqual(
            Ticket.query.filter_by(status="cancelled").count(),
            2,
        )

        first_ticket = Ticket.query.order_by(Ticket.id.asc()).first()
        checkin_token = self._make_token(self.user, role="checkin_staff")
        checkin = self.client.post(
            "/api/tickets/check-in",
            json={
                "qr_code": first_ticket.qr_code,
                "event_id": self.event.id,
            },
            headers=self._headers(checkin_token),
        )
        self.assertEqual(checkin.status_code, 400)
        self.assertIn("dibatalkan", checkin.get_json()["message"])

        duplicate = self.client.post(
            f"/api/refunds/{refund_id}/approve",
            headers=self._headers(self.admin_token),
        )
        self.assertEqual(duplicate.status_code, 400)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            0,
        )

    def test_partial_refund_keeps_ticket_valid_and_sold_count(self):
        payment_response = self._create_payment_session()
        payment = db.session.get(
            Payment,
            payment_response.get_json()["data"]["payment"]["id"],
        )
        self._notify_payment(
            payment,
            "settlement",
            payment_type="credit_card",
        )
        requested = self.client.post(
            "/api/refunds/",
            json={
                "order_id": self.order.id,
                "payment_id": payment.id,
                "reason": "Partial adjustment",
                "amount": 5000,
                "refund_method": "original_payment",
            },
            headers=self._headers(self.user_token),
        )
        refund_id = requested.get_json()["data"]["id"]

        with patch(
            "app.controllers.refund_controller.refund_transaction",
            return_value={
                "status_code": "200",
                "transaction_status": "partial_refund",
            },
        ):
            approved = self.client.post(
                f"/api/refunds/{refund_id}/approve",
                headers=self._headers(self.admin_token),
            )
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(db.session.get(Order, self.order.id).status, "partially_refunded")
        self.assertEqual(Ticket.query.filter_by(status="issued").count(), 2)
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            2,
        )

    def test_my_orders_include_owned_refund_status_and_payment_context(self):
        payment_response = self._create_payment_session()
        payment = db.session.get(
            Payment,
            payment_response.get_json()["data"]["payment"]["id"],
        )
        self._notify_payment(payment, "settlement")

        request_response = self.client.post(
            "/api/refunds/",
            json={
                "order_id": self.order.id,
                "payment_id": payment.id,
                "reason": "Unable to attend",
                "amount": 5000,
                "refund_method": "original_payment",
            },
            headers=self._headers(self.user_token),
        )
        self.assertEqual(request_response.status_code, 201)
        refund_id = request_response.get_json()["data"]["id"]

        orders_response = self.client.get(
            "/api/orders/my",
            headers=self._headers(self.user_token),
        )
        order_data = orders_response.get_json()["data"][0]
        self.assertEqual(order_data["event_items"][0]["event_title"], "test-event")
        self.assertEqual(
            order_data["refunds"][0]["status"],
            "requested",
        )
        self.assertEqual(
            order_data["refund_payments"][0]["id"],
            payment.id,
        )
        self.assertTrue(order_data["refund_payments"][0]["has_active_refund"])
        self.assertFalse(order_data["refund_payments"][0]["can_request"])

        own_refund_response = self.client.get(
            f"/api/refunds/{refund_id}",
            headers=self._headers(self.user_token),
        )
        self.assertEqual(own_refund_response.status_code, 200)

        other_user_response = self.client.get(
            f"/api/refunds/{refund_id}",
            headers=self._headers(self.other_user_token),
        )
        self.assertEqual(other_user_response.status_code, 404)

    def test_refund_requires_explicit_payment_when_order_has_multiple_successes(self):
        payment_response = self._create_payment_session()
        primary = db.session.get(
            Payment,
            payment_response.get_json()["data"]["payment"]["id"],
        )
        self._notify_payment(primary, "settlement")
        late_payment = Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="success",
            amount=5000,
            transaction_id="late-duplicate-txn",
            payment_method="credit_card",
            paid_at=datetime.utcnow(),
            late_settlement_at=datetime.utcnow(),
            late_settlement_reason="duplicate_payment",
        )
        db.session.add(late_payment)
        db.session.commit()

        ambiguous = self.client.post(
            "/api/refunds/",
            json={
                "order_id": self.order.id,
                "reason": "Duplicate charge",
                "amount": 5000,
                "refund_method": "original_payment",
            },
            headers=self._headers(self.user_token),
        )
        self.assertEqual(ambiguous.status_code, 409)

        explicit = self.client.post(
            "/api/refunds/",
            json={
                "order_id": self.order.id,
                "payment_id": late_payment.id,
                "reason": "Duplicate charge",
                "amount": 5000,
                "refund_method": "original_payment",
            },
            headers=self._headers(self.user_token),
        )
        self.assertEqual(explicit.status_code, 201)
        refund_id = explicit.get_json()["data"]["id"]
        with patch(
            "app.controllers.refund_controller.refund_transaction",
            return_value={
                "status_code": "200",
                "transaction_status": "refund",
            },
        ) as gateway_refund:
            approved = self.client.post(
                f"/api/refunds/{refund_id}/approve",
                headers=self._headers(self.admin_token),
            )
        self.assertEqual(approved.status_code, 200)
        gateway_refund.assert_called_once()
        self.assertEqual(
            gateway_refund.call_args.kwargs["transaction_id"],
            "late-duplicate-txn",
        )
        self.assertEqual(
            db.session.get(TicketCategory, self.ticket_category.id).sold,
            2,
        )


class TicketReservationConcurrencyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        db_file = tempfile.NamedTemporaryFile(
            prefix="goldseat-reservation-",
            suffix=".sqlite",
            delete=False,
        )
        cls.database_path = db_file.name
        db_file.close()

        cls.app = Flask("ticket-reservation-concurrency")
        cls.app.config.update(
            TESTING=True,
            SQLALCHEMY_DATABASE_URI=(
                f"sqlite:///{Path(cls.database_path).as_posix()}"
            ),
            SQLALCHEMY_ENGINE_OPTIONS={
                "connect_args": {"timeout": 10},
            },
            SQLALCHEMY_TRACK_MODIFICATIONS=False,
        )
        db.init_app(cls.app)

    @classmethod
    def tearDownClass(cls):
        with cls.app.app_context():
            db.session.remove()
            db.drop_all()
            db.engine.dispose()
        if os.path.exists(cls.database_path):
            os.remove(cls.database_path)

    def test_simultaneous_orders_cannot_reserve_the_last_ticket_twice(self):
        with self.app.app_context():
            db.drop_all()
            db.create_all()
            role = Role(id=1, name="user", description="User")
            user_a = User(
                id=10,
                role_id=1,
                full_name="Concurrent A",
                email="concurrent-a@test.dev",
                password="hash",
                status="active",
            )
            user_b = User(
                id=11,
                role_id=1,
                full_name="Concurrent B",
                email="concurrent-b@test.dev",
                password="hash",
                status="active",
            )
            artist = Artist(id=1, name="Concurrent Artist")
            venue = Venue(
                id=1,
                name="Concurrent Venue",
                city="Jakarta",
                capacity=10,
            )
            event_category = EventCategory(
                id=1,
                name="Concurrent Category",
                slug="concurrent-category",
            )
            db.session.add_all([
                role,
                user_a,
                user_b,
                artist,
                venue,
                event_category,
            ])
            db.session.flush()
            event = Event(
                id=1,
                artist_id=artist.id,
                venue_id=venue.id,
                category_id=event_category.id,
                title="Concurrent Event",
                slug="concurrent-event",
                event_date=date.today() + timedelta(days=30),
                start_time=time(19, 0),
                created_by=user_a.id,
            )
            ticket_category = TicketCategory(
                id=1,
                event_id=event.id,
                name="Last Ticket",
                price=10000,
                stock=1,
                sold=0,
                reserved=0,
                active=True,
            )
            orders = [
                Order(
                    id=1,
                    user_id=user_a.id,
                    order_number="ORD-CONCURRENT-A",
                    status="pending",
                    total=10000,
                    discount_amount=0,
                    channel="online",
                ),
                Order(
                    id=2,
                    user_id=user_b.id,
                    order_number="ORD-CONCURRENT-B",
                    status="pending",
                    total=10000,
                    discount_amount=0,
                    channel="online",
                ),
            ]
            db.session.add_all([event, ticket_category, *orders])
            db.session.flush()
            items = [
                OrderItem(
                    order_id=order.id,
                    ticket_category_id=ticket_category.id,
                    qty=1,
                    price=10000,
                )
                for order in orders
            ]
            payments = [
                Payment(
                    order_id=order.id,
                    provider="midtrans",
                    status="pending",
                    amount=10000,
                )
                for order in orders
            ]
            db.session.add_all([*items, *payments])
            db.session.commit()
            targets = [
                (order.id, payment.id)
                for order, payment in zip(orders, payments)
            ]

        barrier = threading.Barrier(2)
        outcome_lock = threading.Lock()
        outcomes = []

        def reserve(order_id, payment_id):
            result = "unexpected_error"
            with self.app.app_context():
                try:
                    order = db.session.get(Order, order_id)
                    payment = db.session.get(Payment, payment_id)
                    barrier.wait(timeout=10)
                    reserve_payment_inventory(order, payment)
                    db.session.commit()
                    result = "reserved"
                except ValueError:
                    db.session.rollback()
                    result = "unavailable"
                except OperationalError:
                    db.session.rollback()
                    result = "sqlite_write_conflict"
                finally:
                    db.session.remove()
            with outcome_lock:
                outcomes.append(result)

        threads = [
            threading.Thread(target=reserve, args=target)
            for target in targets
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=20)

        self.assertTrue(all(not thread.is_alive() for thread in threads))
        self.assertEqual(outcomes.count("reserved"), 1)
        self.assertEqual(len(outcomes), 2, outcomes)
        with self.app.app_context():
            category = db.session.get(TicketCategory, 1)
            self.assertEqual(category.reserved, 1)
            self.assertEqual(
                TicketReservation.query.filter_by(status="reserved").count(),
                1,
            )

