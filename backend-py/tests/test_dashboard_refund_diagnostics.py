from datetime import datetime, timezone
from decimal import Decimal
import unittest
from unittest.mock import Mock, patch

from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token
from midtransclient import MidtransAPIError
from requests.exceptions import Timeout
from sqlalchemy import BigInteger
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles

from app.extensions import db
import app.models  # noqa: F401
from app.controllers.refund_controller import (
    _midtrans_diagnostics,
    _record_refund_reconciliation,
    _refund_needs_reconciliation,
)
from app.controllers.payment.payment_controller import map_payment_method
from app.models.artist import Artist
from app.models.event import Event
from app.models.event_category import EventCategory
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.payment import Payment
from app.models.role import Role
from app.models.ticket import Ticket
from app.models.ticket_category import TicketCategory
from app.models.user import User
from app.models.venue import Venue
from app.routes.dashboard import dashboard_bp
from app.services.payment_service import (
    MidtransConfigurationError,
    _MidtransTimeoutClient,
    get_midtrans_client,
)


@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kwargs):
    return "JSON"


@compiles(BigInteger, "sqlite")
def _compile_bigint_sqlite(type_, compiler, **kwargs):
    return "INTEGER"


class DashboardRefundDiagnosticsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = Flask(__name__)
        cls.app.config.update(
            TESTING=True,
            SQLALCHEMY_DATABASE_URI="sqlite:///:memory:",
            SQLALCHEMY_TRACK_MODIFICATIONS=False,
            JWT_SECRET_KEY="test-dashboard-jwt-secret-key-long-enough",
            MIDTRANS_SERVER_KEY="test-midtrans-server-key",
            MIDTRANS_IS_PRODUCTION=False,
        )
        db.init_app(cls.app)
        JWTManager(cls.app)
        cls.app.register_blueprint(dashboard_bp, url_prefix="/api")

    def setUp(self):
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.drop_all()
        db.create_all()

        manager_role = Role(id=1, name="event_manager", description="Event Manager")
        user_role = Role(id=2, name="user", description="User")
        self.manager = User(
            id=10,
            role_id=manager_role.id,
            full_name="Dashboard Manager",
            email="dashboard-manager@test.dev",
            password="hash",
            status="active",
        )
        self.user = User(
            id=11,
            role_id=user_role.id,
            full_name="Dashboard User",
            email="dashboard-user@test.dev",
            password="hash",
            status="active",
        )
        artist = Artist(id=1, name="Dashboard Artist")
        venue = Venue(id=1, name="Dashboard Venue", city="Jakarta", capacity=100)
        event_category = EventCategory(
            id=1,
            name="Concert",
            slug="dashboard-concert",
        )
        db.session.add_all([
            manager_role,
            user_role,
            self.manager,
            self.user,
            artist,
            venue,
            event_category,
        ])
        db.session.flush()

        self.event = Event(
            id=1,
            artist_id=artist.id,
            venue_id=venue.id,
            category_id=event_category.id,
            title="Dashboard Event",
            slug="dashboard-event",
            event_date=datetime.now(timezone.utc).date(),
            start_time=datetime.strptime("19:00", "%H:%M").time(),
            publish_status="published",
            created_by=self.manager.id,
        )
        self.category = TicketCategory(
            id=1,
            event_id=self.event.id,
            name="Regular",
            price=Decimal("10000"),
            stock=20,
            sold=2,
            active=True,
        )
        self.order = Order(
            id=1,
            user_id=self.user.id,
            order_number="DASHBOARD-ORDER-1",
            status="paid",
            total=Decimal("18000"),
            discount_amount=Decimal("2000"),
            channel="online",
        )
        db.session.add_all([self.event, self.category, self.order])
        db.session.flush()
        self.order_item = OrderItem(
            order_id=self.order.id,
            ticket_category_id=self.category.id,
            qty=2,
            price=Decimal("10000"),
        )
        db.session.add(self.order_item)
        db.session.commit()
        self.client = self.app.test_client()
        self.manager_token = self._token(self.manager, "event_manager")
        self.user_token = self._token(self.user, "user")

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    @staticmethod
    def _token(user, role):
        return create_access_token(
            identity=str(user.id),
            additional_claims={"role": role},
        )

    @staticmethod
    def _headers(token):
        return {"Authorization": f"Bearer {token}"}

    def test_dashboard_returns_backend_sales_and_net_revenue(self):
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        payment = Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="success",
            transaction_id="dashboard-test-transaction",
            payment_method="credit_card",
            amount=Decimal("18000"),
            paid_at=now,
        )
        tickets = [
            Ticket(
                order_item_id=self.order_item.id,
                owner_user_id=self.user.id,
                ticket_number=f"DASHBOARD-TICKET-{index}",
                qr_code=f"DASHBOARD-QR-{index}",
                status="issued",
                created_at=now,
            )
            for index in range(2)
        ]
        db.session.add_all([payment, *tickets])
        db.session.commit()

        day = now.date().isoformat()
        response = self.client.get(
            "/api/event-manager/dashboard"
            f"?start_date={day}&end_date={day}&event_id={self.event.id}",
            headers=self._headers(self.manager_token),
        )

        self.assertEqual(response.status_code, 200)
        data = response.get_json()["data"]
        self.assertEqual(data["summary"]["tickets_sold"], 2)
        self.assertEqual(data["summary"]["net_revenue"], 18000)
        self.assertEqual(data["summary"]["active_events"], 1)
        self.assertEqual(data["sales_trend"], [{
            "date": day,
            "tickets_sold": 2,
            "net_revenue": 18000,
        }])
        self.assertEqual(data["category_sales"][0]["name"], "Regular")

    def test_dashboard_handles_empty_results_and_rejects_other_roles(self):
        self.event.created_by = self.user.id
        db.session.commit()

        response = self.client.get(
            "/api/event-manager/dashboard",
            headers=self._headers(self.manager_token),
        )
        self.assertEqual(response.status_code, 200)
        data = response.get_json()["data"]
        self.assertEqual(data["events"], [])
        self.assertEqual(data["summary"]["tickets_sold"], 0)
        self.assertEqual(data["summary"]["net_revenue"], 0)
        self.assertEqual(data["category_sales"], [])

        forbidden = self.client.get(
            "/api/event-manager/dashboard",
            headers=self._headers(self.user_token),
        )
        self.assertEqual(forbidden.status_code, 403)

    def test_midtrans_diagnostics_exclude_provider_response_body(self):
        error = MidtransAPIError(
            "sensitive provider response body",
            api_response_dict={
                "status_code": "401",
                "error_code": "AUTH-01",
                "authorization": "test-secret-value",
            },
            http_status_code=401,
        )
        self.assertEqual(
            _midtrans_diagnostics(error),
            ("provider_rejected", 401, "AUTH-01", False),
        )
        self.assertEqual(
            _midtrans_diagnostics(Timeout("timeout")),
            ("timeout", None, None, True),
        )
        self.assertEqual(
            _midtrans_diagnostics(MidtransAPIError(
                "provider unavailable",
                api_response_dict={"status_code": "500"},
                http_status_code=503,
            )),
            ("provider_rejected", 503, "500", True),
        )

    def test_midtrans_refund_payment_method_mapping_is_explicit(self):
        self.assertEqual(map_payment_method("bank_transfer"), "va")
        for payment_type, expected in (
            ("credit_card", "credit_card"),
            ("gopay", "ewallet"),
            ("shopeepay", "ewallet"),
            ("qris", "qris"),
            ("dana", "dana"),
            ("ovo", "ovo"),
            ("kredivo", "kredivo"),
            ("akulaku", "akulaku"),
        ):
            with self.subTest(payment_type=payment_type):
                self.assertEqual(map_payment_method(payment_type), expected)

    def test_midtrans_environment_mismatch_is_rejected_without_network_call(self):
        original_key = self.app.config["MIDTRANS_SERVER_KEY"]
        original_mode = self.app.config["MIDTRANS_IS_PRODUCTION"]
        try:
            self.app.config["MIDTRANS_SERVER_KEY"] = "SB-Mid-server-test-only"
            self.app.config["MIDTRANS_IS_PRODUCTION"] = True
            with self.assertRaises(MidtransConfigurationError) as raised:
                get_midtrans_client()

            self.assertEqual(
                raised.exception.diagnostics,
                {
                    "server_key_available": True,
                    "key_prefix_category": "Sandbox",
                    "sdk_mode": "Production",
                    "configuration_matches": False,
                    "validation_reason": "server_key_environment_mismatch",
                },
            )
        finally:
            self.app.config["MIDTRANS_SERVER_KEY"] = original_key
            self.app.config["MIDTRANS_IS_PRODUCTION"] = original_mode

    def test_midtrans_configuration_failures_have_safe_diagnostics(self):
        original_key = self.app.config["MIDTRANS_SERVER_KEY"]
        original_mode = self.app.config["MIDTRANS_IS_PRODUCTION"]
        scenarios = (
            (None, False, "Missing", "Sandbox", False, "server_key_missing"),
            (
                "unrecognized-test-key",
                False,
                "Unknown",
                "Sandbox",
                False,
                "server_key_prefix_unrecognized",
            ),
            (
                "SB-Mid-server-test-only",
                "false",
                "Sandbox",
                "Invalid",
                None,
                "production_mode_invalid",
            ),
        )
        try:
            for key, mode, prefix, sdk_mode, matches, reason in scenarios:
                with self.subTest(reason=reason):
                    self.app.config["MIDTRANS_SERVER_KEY"] = key
                    self.app.config["MIDTRANS_IS_PRODUCTION"] = mode
                    with self.assertRaises(MidtransConfigurationError) as raised:
                        get_midtrans_client()

                    self.assertEqual(
                        raised.exception.diagnostics,
                        {
                            "server_key_available": bool(
                                isinstance(key, str) and key.strip()
                            ),
                            "key_prefix_category": prefix,
                            "sdk_mode": sdk_mode,
                            "configuration_matches": matches,
                            "validation_reason": reason,
                        },
                    )
        finally:
            self.app.config["MIDTRANS_SERVER_KEY"] = original_key
            self.app.config["MIDTRANS_IS_PRODUCTION"] = original_mode

    def test_midtrans_config_is_forwarded_to_sdk(self):
        original_key = self.app.config["MIDTRANS_SERVER_KEY"]
        original_mode = self.app.config["MIDTRANS_IS_PRODUCTION"]
        server_key = "SB-Mid-server-mock-only"
        try:
            self.app.config["MIDTRANS_SERVER_KEY"] = server_key
            self.app.config["MIDTRANS_IS_PRODUCTION"] = False
            with patch("app.services.payment_service.midtransclient.Snap") as snap:
                snap.return_value.http_client = Mock()
                client = get_midtrans_client()

            self.assertIs(client, snap.return_value)
            snap.assert_called_once_with(
                is_production=False,
                server_key=server_key,
            )
        finally:
            self.app.config["MIDTRANS_SERVER_KEY"] = original_key
            self.app.config["MIDTRANS_IS_PRODUCTION"] = original_mode

    def test_midtrans_http_client_sets_bounded_request_timeout(self):
        with patch("app.services.payment_service.requests.request") as request:
            request.return_value = "mock-response"
            result = _MidtransTimeoutClient().request(
                "post",
                "https://midtrans.test/refund",
                json={"amount": 1000},
            )

        self.assertEqual(result, "mock-response")
        self.assertEqual(request.call_args.kwargs["timeout"], (5, 20))

    def test_reconciliation_marker_is_persisted_without_approval_request(self):
        payment = Payment(
            order_id=self.order.id,
            provider="midtrans",
            status="success",
            transaction_id="dashboard-test-transaction",
            amount=Decimal("18000"),
            raw_response={"existing": "preserved"},
        )
        db.session.add(payment)
        db.session.commit()

        self.assertTrue(
            _record_refund_reconciliation(payment.id, 123, "timeout")
        )
        db.session.expire_all()
        saved = db.session.get(Payment, payment.id)
        self.assertTrue(_refund_needs_reconciliation(saved, 123))
        self.assertEqual(saved.raw_response["existing"], "preserved")


if __name__ == "__main__":
    unittest.main()
