from datetime import date, datetime, time, timedelta
import hashlib
import os
import unittest
from unittest.mock import MagicMock, patch

os.environ.setdefault("SUPABASE_URL", "https://test.supabase.co")
os.environ.setdefault("SUPABASE_KEY", "test-supabase-key")
os.environ.setdefault("SUPABASE_BUCKET", "test-bucket")

from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token
from sqlalchemy import BigInteger
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.ext.compiler import compiles

from app.extensions import db
import app.models  # noqa: F401
from app.models.artist import Artist
from app.models.event import Event
from app.models.event_category import EventCategory
from app.models.notification import Notification
from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.payment import Payment
from app.models.role import Role
from app.models.ticket import Ticket
from app.models.ticket_category import TicketCategory
from app.models.user import User
from app.models.venue import Venue

with patch("supabase.create_client", return_value=MagicMock()):
    from app.routes.event import event_bp

from app.routes.notification import notification_bp
from app.routes.order import order_bp
from app.routes.payment import payment_bp
from app.routes.ticket import ticket_bp
from app.services import notification_service
from app.utils.event_time import JAKARTA_TIMEZONE


@compiles(JSONB, "sqlite")
def _compile_jsonb_sqlite(type_, compiler, **kwargs):
    return "JSON"


@compiles(BigInteger, "sqlite")
def _compile_bigint_sqlite(type_, compiler, **kwargs):
    return "INTEGER"


class NotificationSystemTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = Flask(__name__)
        cls.app.config.update(
            TESTING=True,
            SQLALCHEMY_DATABASE_URI="sqlite:///:memory:",
            SQLALCHEMY_TRACK_MODIFICATIONS=False,
            JWT_SECRET_KEY="test-notification-jwt-secret-key-2026",
            MIDTRANS_SERVER_KEY="test-midtrans-server-key",
        )
        cls.app.url_map.strict_slashes = False

        db.init_app(cls.app)
        JWTManager(cls.app)

        cls.app.register_blueprint(notification_bp, url_prefix="/api/notifications")
        cls.app.register_blueprint(event_bp, url_prefix="/api/events")
        cls.app.register_blueprint(payment_bp, url_prefix="/api/payments")
        cls.app.register_blueprint(ticket_bp, url_prefix="/api/tickets")
        cls.app.register_blueprint(order_bp, url_prefix="/api/orders")

    def setUp(self):
        self.ctx = self.app.app_context()
        self.ctx.push()
        db.drop_all()
        db.create_all()
        self.client = self.app.test_client()
        self._seed_base_data()

    def tearDown(self):
        db.session.remove()
        db.drop_all()
        self.ctx.pop()

    def _seed_base_data(self):
        self.role_admin = Role(id=1, name="super_admin", description="Admin")
        self.role_manager = Role(id=2, name="event_manager", description="Manager")
        self.role_user = Role(id=5, name="user", description="Customer")
        db.session.add_all([self.role_admin, self.role_manager, self.role_user])
        db.session.flush()

        self.admin = User(
            id=1,
            role_id=self.role_admin.id,
            full_name="Admin GoldSeat",
            email="admin@test.dev",
            password="hash",
            status="active",
        )
        self.manager = User(
            id=2,
            role_id=self.role_manager.id,
            full_name="Manager GoldSeat",
            email="manager@test.dev",
            password="hash",
            status="active",
        )
        self.user_a = User(
            id=10,
            role_id=self.role_user.id,
            full_name="User Alpha",
            email="alpha@test.dev",
            password="hash",
            status="active",
        )
        self.user_b = User(
            id=11,
            role_id=self.role_user.id,
            full_name="User Beta",
            email="beta@test.dev",
            password="hash",
            status="active",
        )
        self.inactive_user = User(
            id=12,
            role_id=self.role_user.id,
            full_name="Inactive User",
            email="inactive@test.dev",
            password="hash",
            status="inactive",
        )
        db.session.add_all(
            [self.admin, self.manager, self.user_a, self.user_b, self.inactive_user]
        )

        self.artist = Artist(id=1, name="aespa")
        self.venue = Venue(
            id=1,
            name="Indonesia Arena",
            city="Jakarta",
            capacity=16000,
        )
        self.category = EventCategory(id=1, name="Concert", slug="concert")
        db.session.add_all([self.artist, self.venue, self.category])
        db.session.commit()

        self.token_admin = self._make_token(self.admin)
        self.token_manager = self._make_token(self.manager)
        self.token_a = self._make_token(self.user_a)
        self.token_b = self._make_token(self.user_b)

    def _make_token(self, user):
        return create_access_token(
            identity=str(user.id),
            additional_claims={
                "role": user.role.name,
                "role_id": user.role_id,
            },
        )

    def _auth_header(self, token):
        return {"Authorization": f"Bearer {token}"}

    # =========================================================
    # 1. JWT AUTHENTICATION & ISOLATION TESTS
    # =========================================================

    def test_notification_endpoints_require_jwt(self):
        self.assertEqual(self.client.get("/api/notifications").status_code, 401)
        self.assertEqual(
            self.client.get("/api/notifications/unread-count").status_code, 401
        )
        self.assertEqual(
            self.client.patch("/api/notifications/1/read").status_code, 401
        )
        self.assertEqual(
            self.client.patch("/api/notifications/read-all").status_code, 401
        )
        self.assertEqual(self.client.delete("/api/notifications/1").status_code, 401)

    def test_pagination_mark_read_delete_and_user_isolation(self):
        for idx in range(1, 5):
            notification_service.create_notification(
                user_id=self.user_a.id,
                notif_type=notification_service.NOTIFICATION_TYPE_NEW_EVENT,
                title=f"Notif A-{idx}",
                message=f"Pesan A-{idx}",
                data={"event_id": idx},
            )
        notif_b = notification_service.create_notification(
            user_id=self.user_b.id,
            notif_type=notification_service.NOTIFICATION_TYPE_PAYMENT_SUCCESS,
            title="Notif B-1",
            message="Pesan rahasia milik B",
            data={"order_id": 99},
        )

        # User A lists notifications with pagination + ignores forged user_id query
        res_page_1 = self.client.get(
            f"/api/notifications?page=1&per_page=2&user_id={self.user_b.id}",
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(res_page_1.status_code, 200)
        body_1 = res_page_1.get_json()["data"]
        self.assertEqual(len(body_1["notifications"]), 2)
        self.assertEqual(body_1["pagination"]["total"], 4)
        self.assertEqual(body_1["pagination"]["total_pages"], 2)
        self.assertEqual(body_1["unread_count"], 4)
        for item in body_1["notifications"]:
            self.assertEqual(item["user_id"], self.user_a.id)

        # Unread count isolated per user
        count_a = self.client.get(
            "/api/notifications/unread-count",
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(count_a.get_json()["data"]["unread_count"], 4)

        count_b = self.client.get(
            "/api/notifications/unread-count",
            headers=self._auth_header(self.token_b),
        )
        self.assertEqual(count_b.get_json()["data"]["unread_count"], 1)

        # Cross-user read & delete must be forbidden (403)
        forbidden_read = self.client.patch(
            f"/api/notifications/{notif_b.id}/read",
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(forbidden_read.status_code, 403)
        self.assertFalse(db.session.get(Notification, notif_b.id).is_read)

        forbidden_delete = self.client.delete(
            f"/api/notifications/{notif_b.id}",
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(forbidden_delete.status_code, 403)
        self.assertIsNotNone(db.session.get(Notification, notif_b.id))

        # User A marks one notification read
        first_a_id = body_1["notifications"][0]["id"]
        mark_one = self.client.patch(
            f"/api/notifications/{first_a_id}/read",
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(mark_one.status_code, 200)
        self.assertTrue(mark_one.get_json()["data"]["notification"]["is_read"])
        self.assertEqual(mark_one.get_json()["data"]["unread_count"], 3)

        # User A marks all read; User B remains unread
        mark_all = self.client.patch(
            "/api/notifications/read-all",
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(mark_all.status_code, 200)
        self.assertEqual(mark_all.get_json()["data"]["updated_count"], 3)
        self.assertEqual(mark_all.get_json()["data"]["unread_count"], 0)
        self.assertFalse(db.session.get(Notification, notif_b.id).is_read)

        # User A deletes own notification
        delete_own = self.client.delete(
            f"/api/notifications/{first_a_id}",
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(delete_own.status_code, 200)
        self.assertIsNone(db.session.get(Notification, first_a_id))

    # =========================================================
    # 2. NEW EVENT, UPDATE & CANCELLED INTEGRATIONS
    # =========================================================

    def test_new_event_draft_publish_update_and_cancel_notifications(self):
        # Create draft event -> NO notifications created
        create_res = self.client.post(
            "/api/events/",
            data={
                "artist_id": str(self.artist.id),
                "venue_id": str(self.venue.id),
                "category_id": str(self.category.id),
                "title": "SYNK Parallel Line",
                "event_date": "2026-12-20",
                "start_time": "19:00",
                "end_time": "22:00",
                "publish_status": "draft",
            },
            headers=self._auth_header(self.token_manager),
        )
        self.assertEqual(create_res.status_code, 201)
        event_id = create_res.get_json()["data"]["id"]
        self.assertEqual(Notification.query.count(), 0)

        # Publish event -> active customer users receive new_event once
        pub_res = self.client.patch(
            f"/api/events/{event_id}/publish",
            json={"publish_status": "published"},
            headers=self._auth_header(self.token_manager),
        )
        self.assertEqual(pub_res.status_code, 200)

        new_event_notifs = Notification.query.filter_by(type="new_event").all()
        self.assertEqual(
            sorted(n.user_id for n in new_event_notifs),
            [self.user_a.id, self.user_b.id],
        )

        # Publishing again or unpublishing & republishing must NOT duplicate new_event
        self.client.patch(
            f"/api/events/{event_id}/publish",
            json={"publish_status": "unpublished"},
            headers=self._auth_header(self.token_manager),
        )
        self.client.patch(
            f"/api/events/{event_id}/publish",
            json={"publish_status": "published"},
            headers=self._auth_header(self.token_manager),
        )
        self.assertEqual(Notification.query.filter_by(type="new_event").count(), 2)

        # Create ticket belonging ONLY to user_a for this event
        ticket_cat = TicketCategory(
            event_id=event_id,
            name="VIP",
            price=1500000,
            stock=100,
        )
        db.session.add(ticket_cat)
        db.session.flush()

        order = Order(
            user_id=self.user_a.id,
            order_number="ORD-EV-001",
            status="paid",
            total=1500000,
        )
        db.session.add(order)
        db.session.flush()

        order_item = OrderItem(
            order_id=order.id,
            ticket_category_id=ticket_cat.id,
            qty=1,
            price=1500000,
        )
        db.session.add(order_item)
        db.session.flush()

        ticket = Ticket(
            order_item_id=order_item.id,
            owner_user_id=self.user_a.id,
            ticket_number="TKT-EV-001",
            qr_code="QR-EV-001",
            owner_name=self.user_a.full_name,
            status="issued",
        )
        db.session.add(ticket)
        db.session.commit()

        # Updating published event -> sends event_updated ONLY to user_a (ticket holder), NOT duplicate new_event
        upd_res = self.client.put(
            f"/api/events/{event_id}",
            data={"start_time": "20:00"},
            headers=self._auth_header(self.token_manager),
        )
        self.assertEqual(upd_res.status_code, 200)
        self.assertEqual(Notification.query.filter_by(type="new_event").count(), 2)

        updated_notifs = Notification.query.filter_by(type="event_updated").all()
        self.assertEqual([n.user_id for n in updated_notifs], [self.user_a.id])

        # Unpublishing published event -> sends event_cancelled ONLY to ticket holder user_a
        cancel_res = self.client.patch(
            f"/api/events/{event_id}/publish",
            json={"publish_status": "unpublished"},
            headers=self._auth_header(self.token_manager),
        )
        self.assertEqual(cancel_res.status_code, 200)
        cancelled_notifs = Notification.query.filter_by(type="event_cancelled").all()
        self.assertEqual([n.user_id for n in cancelled_notifs], [self.user_a.id])

    # =========================================================
    # 3. PAYMENT SUCCESS & TICKET ISSUED + DUPLICATE WEBHOOK
    # =========================================================

    def test_midtrans_payment_success_and_ticket_issued_without_duplicates(self):
        event = Event(
            artist_id=self.artist.id,
            venue_id=self.venue.id,
            category_id=self.category.id,
            title="NEO CITY",
            slug="neo-city",
            event_date=date(2026, 12, 25),
            start_time=time(19, 0),
            publish_status="published",
            created_by=self.manager.id,
        )
        db.session.add(event)
        db.session.flush()

        ticket_cat = TicketCategory(
            event_id=event.id,
            name="CAT 1",
            price=850000,
            stock=50,
        )
        db.session.add(ticket_cat)
        db.session.flush()

        # Checkout flow: create order via endpoint first
        order_res = self.client.post(
            "/api/orders",
            json={"total": 1700000, "channel": "online"},
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(order_res.status_code, 201)
        order_id = order_res.get_json()["data"]["id"]
        order_number = order_res.get_json()["data"]["order_number"]

        order_item = OrderItem(
            order_id=order_id,
            ticket_category_id=ticket_cat.id,
            qty=2,
            price=850000,
        )
        payment = Payment(
            order_id=order_id,
            provider="midtrans",
            status="pending",
            amount=1700000,
        )
        db.session.add_all([order_item, payment])
        db.session.commit()

        gross_amount = "1700000.00"
        status_code = "200"
        signature = hashlib.sha512(
            f"{order_number}{status_code}{gross_amount}test-midtrans-server-key".encode(
                "utf-8"
            )
        ).hexdigest()

        webhook_payload = {
            "order_id": order_number,
            "status_code": status_code,
            "gross_amount": gross_amount,
            "signature_key": signature,
            "transaction_status": "settlement",
            "payment_type": "qris",
            "transaction_id": "midtrans-tx-001",
        }

        res1 = self.client.post("/api/payments/notification", json=webhook_payload)
        self.assertEqual(res1.status_code, 200)

        order = db.session.get(Order, order_id)
        self.assertEqual(order.status, "paid")
        tickets = Ticket.query.all()
        self.assertEqual(len(tickets), 2)
        for t in tickets:
            self.assertEqual(t.owner_user_id, self.user_a.id)

        payment_notifs = Notification.query.filter_by(
            user_id=self.user_a.id, type="payment_success"
        ).all()
        ticket_notifs = Notification.query.filter_by(
            user_id=self.user_a.id, type="ticket_issued"
        ).all()
        self.assertEqual(len(payment_notifs), 1)
        self.assertEqual(len(ticket_notifs), 1)
        self.assertEqual(ticket_notifs[0].data["ticket_count"], 2)

        # Duplicate Midtrans webhook -> must NOT duplicate tickets or notifications
        res2 = self.client.post("/api/payments/notification", json=webhook_payload)
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(Ticket.query.count(), 2)
        self.assertEqual(
            Notification.query.filter_by(type="payment_success").count(), 1
        )
        self.assertEqual(
            Notification.query.filter_by(type="ticket_issued").count(), 1
        )

    def test_payment_succeeds_even_if_notification_dispatch_errors(self):
        event = Event(
            artist_id=self.artist.id,
            venue_id=self.venue.id,
            category_id=self.category.id,
            title="RIIZING DAY",
            slug="riizing-day",
            event_date=date(2026, 12, 26),
            start_time=time(19, 0),
            publish_status="published",
            created_by=self.manager.id,
        )
        db.session.add(event)
        db.session.flush()

        cat = TicketCategory(event_id=event.id, name="Festival", price=500000, stock=20)
        db.session.add(cat)
        db.session.flush()

        order = Order(
            user_id=self.user_a.id,
            order_number="ORD-SAFE-001",
            status="pending",
            total=500000,
        )
        db.session.add(order)
        db.session.flush()

        db.session.add(
            OrderItem(order_id=order.id, ticket_category_id=cat.id, qty=1, price=500000)
        )
        db.session.add(
            Payment(order_id=order.id, provider="midtrans", status="pending", amount=500000)
        )
        db.session.commit()

        signature = hashlib.sha512(
            b"ORD-SAFE-001200500000.00test-midtrans-server-key"
        ).hexdigest()

        with patch.object(
            notification_service,
            "create_notification",
            side_effect=RuntimeError("simulated notification failure"),
        ):
            res = self.client.post(
                "/api/payments/notification",
                json={
                    "order_id": "ORD-SAFE-001",
                    "status_code": "200",
                    "gross_amount": "500000.00",
                    "signature_key": signature,
                    "transaction_status": "settlement",
                },
            )

        self.assertEqual(res.status_code, 200)
        self.assertEqual(db.session.get(Order, order.id).status, "paid")
        self.assertEqual(Ticket.query.count(), 1)

    def test_manual_ticket_creation_notifies_owner_once(self):
        event = Event(
            artist_id=self.artist.id,
            venue_id=self.venue.id,
            category_id=self.category.id,
            title="Show",
            slug="show",
            event_date=date(2026, 12, 27),
            start_time=time(19, 0),
            publish_status="published",
            created_by=self.manager.id,
        )
        db.session.add(event)
        db.session.flush()
        cat = TicketCategory(event_id=event.id, name="Reg", price=300000, stock=10)
        db.session.add(cat)
        db.session.flush()
        order = Order(
            user_id=self.user_a.id,
            order_number="ORD-MAN-001",
            status="paid",
            total=300000,
        )
        db.session.add(order)
        db.session.flush()
        item = OrderItem(
            order_id=order.id, ticket_category_id=cat.id, qty=1, price=300000
        )
        db.session.add(item)
        db.session.commit()

        res = self.client.post(
            "/api/tickets/",
            json={
                "order_item_id": item.id,
                "ticket_number": "TKT-MAN-001",
                "qr_code": "QR-MAN-001",
            },
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(res.status_code, 201)
        ticket_id = res.get_json()["data"]["id"]

        notifs = Notification.query.filter_by(
            user_id=self.user_a.id, type="ticket_issued"
        ).all()
        self.assertEqual(len(notifs), 1)

        # Calling single-ticket helper again does not duplicate
        ticket = db.session.get(Ticket, ticket_id)
        dup = notification_service.notify_single_ticket_issued(ticket, order=order)
        self.assertIsNone(dup)
        self.assertEqual(Notification.query.filter_by(type="ticket_issued").count(), 1)

    # =========================================================
    # 4. SAFE EVENT REMINDER DISPATCHER
    # =========================================================

    def test_upcoming_event_reminders_and_dedupe(self):
        now = datetime(2026, 12, 10, 10, 0, tzinfo=JAKARTA_TIMEZONE)

        upcoming_event = Event(
            artist_id=self.artist.id,
            venue_id=self.venue.id,
            category_id=self.category.id,
            title="Upcoming Concert",
            slug="upcoming-concert",
            event_date=date(2026, 12, 11),
            start_time=time(9, 0),
            publish_status="published",
            created_by=self.manager.id,
        )
        far_event = Event(
            artist_id=self.artist.id,
            venue_id=self.venue.id,
            category_id=self.category.id,
            title="Next Month Concert",
            slug="next-month-concert",
            event_date=date(2027, 1, 15),
            start_time=time(19, 0),
            publish_status="published",
            created_by=self.manager.id,
        )
        db.session.add_all([upcoming_event, far_event])
        db.session.flush()

        cat_up = TicketCategory(event_id=upcoming_event.id, name="A", price=100, stock=10)
        cat_far = TicketCategory(event_id=far_event.id, name="B", price=100, stock=10)
        db.session.add_all([cat_up, cat_far])
        db.session.flush()

        order = Order(
            user_id=self.user_a.id,
            order_number="ORD-REM-1",
            status="paid",
            total=200,
        )
        db.session.add(order)
        db.session.flush()

        oi_up = OrderItem(order_id=order.id, ticket_category_id=cat_up.id, qty=1, price=100)
        oi_far = OrderItem(order_id=order.id, ticket_category_id=cat_far.id, qty=1, price=100)
        db.session.add_all([oi_up, oi_far])
        db.session.flush()

        db.session.add_all([
            Ticket(
                order_item_id=oi_up.id,
                owner_user_id=self.user_b.id,
                ticket_number="TKT-REM-1",
                qr_code="QR-REM-1",
                status="transferred",
            ),
            Ticket(
                order_item_id=oi_far.id,
                owner_user_id=self.user_a.id,
                ticket_number="TKT-REM-2",
                qr_code="QR-REM-2",
                status="issued",
            ),
        ])
        db.session.commit()

        summary_1 = notification_service.send_upcoming_event_reminders(
            hours_before=24, now=now
        )
        self.assertEqual(summary_1["events_checked"], 1)
        self.assertEqual(summary_1["notifications_created"], 1)

        rem_notifs = Notification.query.filter_by(type="event_reminder").all()
        self.assertEqual(len(rem_notifs), 1)
        self.assertEqual(rem_notifs[0].user_id, self.user_b.id)

        # Second run in the same window must NOT duplicate
        summary_2 = notification_service.send_upcoming_event_reminders(
            hours_before=24, now=now + timedelta(hours=1)
        )
        self.assertEqual(summary_2["notifications_created"], 0)
        self.assertEqual(Notification.query.filter_by(type="event_reminder").count(), 1)

        # Dispatch endpoint requires admin/manager role
        forbidden = self.client.post(
            "/api/notifications/reminders/dispatch",
            json={"hours_before": 24},
            headers=self._auth_header(self.token_a),
        )
        self.assertEqual(forbidden.status_code, 403)

        allowed = self.client.post(
            "/api/notifications/reminders/dispatch",
            json={"hours_before": 24},
            headers=self._auth_header(self.token_admin),
        )
        self.assertEqual(allowed.status_code, 200)


if __name__ == "__main__":
    unittest.main()
