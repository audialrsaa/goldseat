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
from app.models.refund import Refund
from app.models.ticket import Ticket
from app.models.ticket_category import TicketCategory
from app.models.user import User
from app.models.venue import Venue

with patch("supabase.create_client", return_value=MagicMock()):
    from app.routes.event import event_bp

from app.routes.notification import notification_bp
from app.routes.order import order_bp
from app.routes.payment import payment_bp
from app.routes.refund import refund_bp
from app.routes.ticket import ticket_bp
from app.routes.user import user_bp
from app.services import notification_service
from app.controllers.order_item_controller import recalculate_order_total
from app.services.reservation_service import reserve_payment_inventory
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
            MIDTRANS_IS_PRODUCTION=False,
            MIDTRANS_MOCK_REFUND=False,
        )
        cls.app.url_map.strict_slashes = False

        db.init_app(cls.app)
        JWTManager(cls.app)

        cls.app.register_blueprint(notification_bp, url_prefix="/api/notifications")
        cls.app.register_blueprint(event_bp, url_prefix="/api/events")
        cls.app.register_blueprint(payment_bp, url_prefix="/api/payments")
        cls.app.register_blueprint(refund_bp, url_prefix="/api/refunds")
        cls.app.register_blueprint(ticket_bp, url_prefix="/api/tickets")
        cls.app.register_blueprint(order_bp, url_prefix="/api/orders")
        cls.app.register_blueprint(user_bp, url_prefix="/api/admin/users")

    def setUp(self):
        self.app.config["MIDTRANS_IS_PRODUCTION"] = False
        self.app.config["MIDTRANS_MOCK_REFUND"] = False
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
        self.role_cashier = Role(id=3, name="cashier", description="Cashier")
        self.role_checkin = Role(id=4, name="checkin_staff", description="Check-in")
        self.role_user = Role(id=5, name="user", description="Customer")
        db.session.add_all([
            self.role_admin,
            self.role_manager,
            self.role_cashier,
            self.role_checkin,
            self.role_user,
        ])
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
        self.manager_b = User(
            id=3,
            role_id=self.role_manager.id,
            full_name="Second Manager",
            email="manager-b@test.dev",
            password="hash",
            status="active",
        )
        self.admin_b = User(
            id=22,
            role_id=self.role_admin.id,
            full_name="Second Admin",
            email="admin-b@test.dev",
            password="hash",
            status="active",
        )
        self.cashier = User(
            id=20,
            role_id=self.role_cashier.id,
            full_name="Cashier GoldSeat",
            email="cashier@test.dev",
            password="hash",
            status="active",
        )
        self.checkin_staff = User(
            id=21,
            role_id=self.role_checkin.id,
            full_name="Check-in GoldSeat",
            email="checkin@test.dev",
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
            [
                self.admin,
                self.admin_b,
                self.manager,
                self.manager_b,
                self.cashier,
                self.checkin_staff,
                self.user_a,
                self.user_b,
                self.inactive_user,
            ]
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

    def _create_refund_fixture(self, order_number):
        order = Order(
            user_id=self.user_a.id,
            order_number=order_number,
            status="paid",
            total=500000,
        )
        db.session.add(order)
        db.session.flush()
        payment = Payment(
            order_id=order.id,
            provider="midtrans",
            status="success",
            transaction_id=f"midtrans-{order_number}",
            amount=500000,
            payment_method="credit_card",
        )
        refund = Refund(
            order_id=order.id,
            requested_by=self.user_a.id,
            reason="Event refund",
            amount=500000,
            status="requested",
            refund_method="original_payment",
        )
        db.session.add_all([payment, refund])
        db.session.commit()
        return order, refund

    def _create_refund_ticket_inventory(self, order, quantity=2):
        event = Event(
            artist_id=self.artist.id,
            venue_id=self.venue.id,
            category_id=self.category.id,
            title=f"Refund inventory {order.order_number}",
            slug=f"refund-inventory-{order.order_number.lower()}",
            event_date=date.today(),
            start_time=time(19, 0),
            publish_status="published",
            created_by=self.manager.id,
        )
        db.session.add(event)
        db.session.flush()
        ticket_category = TicketCategory(
            event_id=event.id,
            name="Regular",
            price=250000,
            stock=20,
            sold=quantity,
            active=True,
        )
        db.session.add(ticket_category)
        db.session.flush()
        order_item = OrderItem(
            order_id=order.id,
            ticket_category_id=ticket_category.id,
            qty=quantity,
            price=250000,
        )
        db.session.add(order_item)
        db.session.flush()
        db.session.add_all([
            Ticket(
                order_item_id=order_item.id,
                owner_user_id=self.user_a.id,
                ticket_number=f"{order.order_number}-TICKET-{index}",
                qr_code=f"{order.order_number}-QR-{index}",
                status="issued",
            )
            for index in range(quantity)
        ])
        db.session.commit()
        return ticket_category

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

    def test_delete_user_removes_only_their_notifications(self):
        target_notification = notification_service.create_notification(
            user_id=self.inactive_user.id,
            notif_type=notification_service.NOTIFICATION_TYPE_NEW_EVENT,
            title="Target notification",
            message="Belongs to deleted user",
        )
        other_notification = notification_service.create_notification(
            user_id=self.user_b.id,
            notif_type=notification_service.NOTIFICATION_TYPE_NEW_EVENT,
            title="Other notification",
            message="Belongs to another user",
        )
        target_notification_id = target_notification.id
        other_notification_id = other_notification.id

        response = self.client.delete(
            f"/api/admin/users/{self.inactive_user.id}",
            headers=self._auth_header(self.token_admin),
        )

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(db.session.get(User, self.inactive_user.id))
        self.assertIsNone(db.session.get(Notification, target_notification_id))
        self.assertEqual(
            db.session.get(Notification, other_notification_id).user_id,
            self.user_b.id,
        )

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

        # Publish event -> active customers and super admins receive new_event.
        pub_res = self.client.patch(
            f"/api/events/{event_id}/publish",
            json={"publish_status": "published"},
            headers=self._auth_header(self.token_manager),
        )
        self.assertEqual(pub_res.status_code, 200)

        new_event_notifs = Notification.query.filter_by(type="new_event").all()
        self.assertEqual(
            sorted(n.user_id for n in new_event_notifs),
            sorted([
                self.admin.id,
                self.admin_b.id,
                self.user_a.id,
                self.user_b.id,
            ]),
        )
        self.assertNotIn(
            self.manager.id,
            [n.user_id for n in new_event_notifs],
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
        self.assertEqual(Notification.query.filter_by(type="new_event").count(), 4)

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

        # Updating a published event notifies its ticket holder and event owner.
        upd_res = self.client.put(
            f"/api/events/{event_id}",
            data={"start_time": "20:00"},
            headers=self._auth_header(self.token_manager),
        )
        self.assertEqual(upd_res.status_code, 200)
        self.assertEqual(Notification.query.filter_by(type="new_event").count(), 4)

        updated_notifs = Notification.query.filter_by(type="event_updated").all()
        self.assertEqual(
            sorted(n.user_id for n in updated_notifs),
            [self.manager.id, self.user_a.id],
        )

        # Unpublishing a published event notifies its ticket holder and event owner.
        cancel_res = self.client.patch(
            f"/api/events/{event_id}/publish",
            json={"publish_status": "unpublished"},
            headers=self._auth_header(self.token_manager),
        )
        self.assertEqual(cancel_res.status_code, 200)
        cancelled_notifs = Notification.query.filter_by(type="event_cancelled").all()
        self.assertEqual(
            sorted(n.user_id for n in cancelled_notifs),
            [self.manager.id, self.user_a.id],
        )

    def test_published_event_deletion_notifies_owner_before_event_is_removed(self):
        event = Event(
            artist_id=self.artist.id,
            venue_id=self.venue.id,
            category_id=self.category.id,
            title="Deleted Published Event",
            slug="deleted-published-event",
            event_date=date(2026, 12, 28),
            start_time=time(19, 0),
            publish_status="published",
            created_by=self.manager.id,
        )
        db.session.add(event)
        db.session.commit()

        response = self.client.delete(
            f"/api/events/{event.id}",
            headers=self._auth_header(self.token_manager),
        )

        self.assertEqual(response.status_code, 200)
        self.assertIsNone(db.session.get(Event, event.id))
        cancelled = Notification.query.filter_by(type="event_cancelled").all()
        self.assertEqual(
            [notification.user_id for notification in cancelled],
            [self.manager.id],
        )

    def test_payment_success_notifies_admins_and_each_owning_manager_once_per_order(self):
        event_specs = [
            ("Manager Event One", "manager-event-one", self.manager.id),
            ("Manager Event Two", "manager-event-two", self.manager.id),
            ("Other Manager Event", "other-manager-event", self.manager_b.id),
        ]
        categories = []
        for title, slug, owner_id in event_specs:
            event = Event(
                artist_id=self.artist.id,
                venue_id=self.venue.id,
                category_id=self.category.id,
                title=title,
                slug=slug,
                event_date=date(2026, 12, 29),
                start_time=time(19, 0),
                publish_status="published",
                created_by=owner_id,
            )
            db.session.add(event)
            db.session.flush()
            category = TicketCategory(
                event_id=event.id,
                name="General",
                price=100000,
                stock=20,
            )
            db.session.add(category)
            categories.append(category)
        db.session.flush()

        order = Order(
            user_id=self.user_a.id,
            order_number="ORD-MULTI-EVENT",
            status="paid",
            total=300000,
        )
        db.session.add(order)
        db.session.flush()
        db.session.add_all([
            OrderItem(
                order_id=order.id,
                ticket_category_id=category.id,
                qty=1,
                price=100000,
            )
            for category in categories
        ])
        payment = Payment(
            order_id=order.id,
            provider="midtrans",
            status="success",
            amount=300000,
        )
        db.session.add(payment)
        db.session.commit()

        notification_service.notify_payment_success(order, payment)
        notification_service.notify_payment_success(order, payment)

        payment_notifications = Notification.query.filter_by(
            type="payment_success"
        ).all()
        self.assertEqual(
            sorted(notification.user_id for notification in payment_notifications),
            sorted([
                self.user_a.id,
                self.admin.id,
                self.admin_b.id,
                self.manager.id,
                self.manager_b.id,
            ]),
        )
        manager_notification = Notification.query.filter_by(
            user_id=self.manager.id,
            type="payment_success",
        ).one()
        self.assertEqual(
            manager_notification.data["event_ids"],
            sorted([categories[0].event_id, categories[1].event_id]),
        )
        other_manager_notification = Notification.query.filter_by(
            user_id=self.manager_b.id,
            type="payment_success",
        ).one()
        self.assertEqual(
            other_manager_notification.data["event_ids"],
            [categories[2].event_id],
        )
        self.assertEqual(
            Notification.query.filter_by(
                user_id=self.cashier.id,
                type="payment_success",
            ).count(),
            0,
        )
        self.assertEqual(
            Notification.query.filter_by(
                user_id=self.checkin_staff.id,
                type="payment_success",
            ).count(),
            0,
        )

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
        db.session.add(order_item)
        db.session.flush()
        order = db.session.get(Order, order_id)
        recalculate_order_total(order)
        payment = Payment(
            order_id=order_id,
            provider="midtrans",
            status="pending",
            amount=order.total,
        )
        db.session.add(payment)
        db.session.flush()
        reserve_payment_inventory(order, payment)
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
        self.assertEqual(
            sorted(
                notification.user_id
                for notification in Notification.query.filter_by(
                    type="payment_success"
                ).all()
            ),
            sorted([
                self.user_a.id,
                self.admin.id,
                self.admin_b.id,
                self.manager.id,
            ]),
        )
        self.assertEqual(
            Notification.query.filter_by(
                user_id=self.manager_b.id,
                type="payment_success",
            ).count(),
            0,
        )
        self.assertEqual(
            Notification.query.filter_by(
                user_id=self.cashier.id,
                type="payment_success",
            ).count(),
            0,
        )
        self.assertEqual(
            Notification.query.filter_by(
                user_id=self.checkin_staff.id,
                type="payment_success",
            ).count(),
            0,
        )

        # Duplicate Midtrans webhook -> must NOT duplicate tickets or notifications
        res2 = self.client.post("/api/payments/notification", json=webhook_payload)
        self.assertEqual(res2.status_code, 200)
        self.assertEqual(Ticket.query.count(), 2)
        self.assertEqual(
            Notification.query.filter_by(type="payment_success").count(), 4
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
        payment = Payment(
            order_id=order.id,
            provider="midtrans",
            status="pending",
            amount=500000,
        )
        db.session.add(payment)
        db.session.flush()
        reserve_payment_inventory(order, payment)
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

    def test_processed_refund_notifies_only_super_admins_once(self):
        order, refund = self._create_refund_fixture("ORD-REFUND-OK")
        midtrans_response = {
            "status_code": "200",
            "transaction_status": "refund",
            "refund_amount": "500000.00",
        }

        with patch(
            "app.controllers.refund_controller.refund_transaction",
            return_value=midtrans_response,
        ) as refund_call:
            response = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(response.status_code, 200)
        refund_call.assert_called_once()
        self.assertEqual(db.session.get(Refund, refund.id).status, "processed")
        self.assertEqual(db.session.get(Order, order.id).status, "refunded")
        self.assertEqual(
            sorted(
                notification.user_id
                for notification in Notification.query.filter_by(type="refund").all()
            ),
            [self.admin.id, self.admin_b.id],
        )

        duplicate = notification_service.notify_refund_processed(
            db.session.get(Refund, refund.id)
        )
        self.assertEqual(duplicate, [])
        self.assertEqual(Notification.query.filter_by(type="refund").count(), 2)
        for user in (
            self.manager,
            self.manager_b,
            self.user_a,
            self.cashier,
            self.checkin_staff,
        ):
            self.assertEqual(
                Notification.query.filter_by(
                    user_id=user.id,
                    type="refund",
                ).count(),
                0,
            )

    def test_refund_simulation_approves_without_calling_midtrans(self):
        self.app.config["MIDTRANS_MOCK_REFUND"] = True
        order, refund = self._create_refund_fixture("ORD-REFUND-SIM-FULL")
        category = self._create_refund_ticket_inventory(order)

        with patch(
            "app.controllers.refund_controller.refund_transaction",
        ) as refund_call:
            response = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(response.status_code, 200)
        result = response.get_json()["data"]
        self.assertTrue(result["is_simulated"])
        self.assertFalse(result["provider_called"])
        self.assertEqual(result["simulation_response"]["status_code"], "200")
        self.assertEqual(result["refund"]["status"], "processed")
        self.assertTrue(result["refund"]["is_simulated"])
        self.assertIn("tidak ada dana", response.get_json()["message"])
        refund_call.assert_not_called()

        db.session.expire_all()
        self.assertEqual(db.session.get(Order, order.id).status, "refunded")
        self.assertEqual(
            db.session.get(TicketCategory, category.id).sold,
            0,
        )
        self.assertEqual(Ticket.query.filter_by(status="cancelled").count(), 2)
        payment = Payment.query.filter_by(order_id=order.id).one()
        self.assertNotIn("refunds", payment.raw_response or {})
        simulation_events = payment.raw_response["refund_simulations"]
        self.assertEqual(len(simulation_events), 1)
        self.assertTrue(simulation_events[0]["is_simulated"])
        self.assertFalse(simulation_events[0]["provider_called"])

        user_orders = self.client.get(
            "/api/orders/my",
            headers=self._auth_header(self.token_a),
        ).get_json()["data"]
        self.assertTrue(user_orders[0]["refunds"][0]["is_simulated"])
        user_refund_detail = self.client.get(
            f"/api/refunds/{refund.id}",
            headers=self._auth_header(self.token_a),
        )
        self.assertTrue(user_refund_detail.get_json()["data"]["is_simulated"])

        admin_refunds = self.client.get(
            "/api/refunds/",
            headers=self._auth_header(self.token_admin),
        )
        self.assertTrue(admin_refunds.get_json()["data"][0]["is_simulated"])
        simulation_notifications = Notification.query.filter_by(
            type="refund"
        ).all()
        self.assertEqual(len(simulation_notifications), 3)
        self.assertTrue(all(
            "SIMULASI" in notification.message
            for notification in simulation_notifications
        ))
        self.assertEqual(
            sum(
                notification.user_id == self.user_a.id
                for notification in simulation_notifications
            ),
            1,
        )

    def test_refund_simulation_disabled_uses_real_midtrans_path(self):
        order, refund = self._create_refund_fixture("ORD-REFUND-REAL-PATH")
        gateway_response = {
            "status_code": "200",
            "transaction_status": "refund",
            "refund_amount": "500000.00",
        }
        with patch(
            "app.controllers.refund_controller.refund_transaction",
            return_value=gateway_response,
        ) as refund_call:
            response = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(response.status_code, 200)
        refund_call.assert_called_once()
        result = response.get_json()["data"]
        self.assertFalse(result["is_simulated"])
        self.assertTrue(result["provider_called"])
        self.assertEqual(result["midtrans_response"], gateway_response)
        payment = Payment.query.filter_by(order_id=order.id).one()
        self.assertNotIn("refund_simulations", payment.raw_response or {})
        self.assertEqual(len(payment.raw_response["refunds"]), 1)

    def test_refund_simulation_is_rejected_in_production_mode(self):
        self.app.config["MIDTRANS_IS_PRODUCTION"] = True
        self.app.config["MIDTRANS_MOCK_REFUND"] = True
        order, refund = self._create_refund_fixture("ORD-REFUND-SIM-PROD")

        with patch(
            "app.controllers.refund_controller.refund_transaction",
        ) as refund_call:
            response = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(response.status_code, 503)
        refund_call.assert_not_called()
        self.assertEqual(db.session.get(Refund, refund.id).status, "requested")
        self.assertEqual(db.session.get(Order, order.id).status, "paid")
        self.assertEqual(Notification.query.filter_by(type="refund").count(), 0)

    def test_repeated_simulated_approval_does_not_repeat_inventory_or_event(self):
        self.app.config["MIDTRANS_MOCK_REFUND"] = True
        order, refund = self._create_refund_fixture("ORD-REFUND-SIM-IDEMPOTENT")
        category = self._create_refund_ticket_inventory(order)

        with patch(
            "app.controllers.refund_controller.refund_transaction",
        ) as refund_call:
            first = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )
            second = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 400)
        refund_call.assert_not_called()
        db.session.expire_all()
        self.assertEqual(
            db.session.get(TicketCategory, category.id).sold,
            0,
        )
        payment = Payment.query.filter_by(order_id=order.id).one()
        self.assertEqual(len(payment.raw_response["refund_simulations"]), 1)
        self.assertEqual(Notification.query.filter_by(type="refund").count(), 3)

    def test_partial_simulated_refund_keeps_order_tickets_and_inventory(self):
        self.app.config["MIDTRANS_MOCK_REFUND"] = True
        order, refund = self._create_refund_fixture("ORD-REFUND-SIM-PARTIAL")
        refund.amount = 100000
        category = self._create_refund_ticket_inventory(order)

        with patch(
            "app.controllers.refund_controller.refund_transaction",
        ) as refund_call:
            response = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.get_json()["data"]["simulation_response"][
                "transaction_status"
            ],
            "partial_refund",
        )
        refund_call.assert_not_called()
        db.session.expire_all()
        self.assertEqual(
            db.session.get(Order, order.id).status,
            "partially_refunded",
        )
        self.assertEqual(
            db.session.get(TicketCategory, category.id).sold,
            2,
        )
        self.assertEqual(Ticket.query.filter_by(status="issued").count(), 2)

    def test_simulated_refund_internal_failure_rolls_back_everything(self):
        self.app.config["MIDTRANS_MOCK_REFUND"] = True
        order, refund = self._create_refund_fixture("ORD-REFUND-SIM-ROLLBACK")
        category = self._create_refund_ticket_inventory(order)

        with patch.object(
            db.session,
            "commit",
            side_effect=RuntimeError("test-only internal failure"),
        ), patch(
            "app.controllers.refund_controller.refund_transaction",
        ) as refund_call:
            response = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(response.status_code, 500)
        refund_call.assert_not_called()
        db.session.expire_all()
        self.assertEqual(db.session.get(Refund, refund.id).status, "requested")
        self.assertEqual(db.session.get(Order, order.id).status, "paid")
        self.assertEqual(
            db.session.get(TicketCategory, category.id).sold,
            2,
        )
        self.assertEqual(Ticket.query.filter_by(status="issued").count(), 2)
        payment = Payment.query.filter_by(order_id=order.id).one()
        self.assertNotIn("refund_simulations", payment.raw_response or {})
        self.assertEqual(Notification.query.filter_by(type="refund").count(), 0)

    def test_refund_failure_does_not_change_status_or_notify(self):
        order, refund = self._create_refund_fixture("ORD-REFUND-FAIL")

        with patch(
            "app.controllers.refund_controller.refund_transaction",
            side_effect=RuntimeError("Midtrans rejected refund"),
        ):
            response = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(response.status_code, 502)
        self.assertEqual(db.session.get(Refund, refund.id).status, "requested")
        self.assertEqual(db.session.get(Order, order.id).status, "paid")
        self.assertEqual(Notification.query.filter_by(type="refund").count(), 0)

    def test_rejected_refund_does_not_notify(self):
        _, refund = self._create_refund_fixture("ORD-REFUND-ADMIN-REJECTED")

        response = self.client.post(
            f"/api/refunds/{refund.id}/reject",
            headers=self._auth_header(self.token_admin),
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(db.session.get(Refund, refund.id).status, "rejected")
        self.assertEqual(Notification.query.filter_by(type="refund").count(), 0)

    def test_pending_or_rejected_midtrans_refund_does_not_notify(self):
        fixtures = [
            self._create_refund_fixture("ORD-REFUND-PENDING"),
            self._create_refund_fixture("ORD-REFUND-REJECTED"),
        ]
        responses = [
            {
                "status_code": "200",
                "transaction_status": "pending",
            },
            {
                "status_code": "412",
                "transaction_status": "settlement",
            },
        ]

        with patch(
            "app.controllers.refund_controller.refund_transaction",
            side_effect=responses,
        ):
            for _, refund in fixtures:
                response = self.client.post(
                    f"/api/refunds/{refund.id}/approve",
                    headers=self._auth_header(self.token_admin),
                )
                self.assertEqual(response.status_code, 502)
                self.assertEqual(
                    db.session.get(Refund, refund.id).status,
                    "requested",
                )

        self.assertEqual(Notification.query.filter_by(type="refund").count(), 0)
        for order, _ in fixtures:
            self.assertEqual(db.session.get(Order, order.id).status, "paid")

    def test_refund_notification_failure_does_not_undo_processed_refund(self):
        order, refund = self._create_refund_fixture("ORD-REFUND-SAFE")

        with patch(
            "app.controllers.refund_controller.refund_transaction",
            return_value={
                "status_code": "200",
                "transaction_status": "partial_refund",
            },
        ), patch.object(
            notification_service,
            "create_bulk_notifications",
            side_effect=RuntimeError("simulated notification failure"),
        ):
            response = self.client.post(
                f"/api/refunds/{refund.id}/approve",
                headers=self._auth_header(self.token_admin),
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(db.session.get(Refund, refund.id).status, "processed")
        self.assertEqual(db.session.get(Order, order.id).status, "refunded")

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
        self.assertEqual(summary_1["notifications_created"], 2)

        rem_notifs = Notification.query.filter_by(type="event_reminder").all()
        self.assertEqual(len(rem_notifs), 2)
        self.assertEqual(
            sorted(notification.user_id for notification in rem_notifs),
            [self.manager.id, self.user_b.id],
        )
        self.assertEqual(
            Notification.query.filter_by(
                user_id=self.manager_b.id,
                type="event_reminder",
            ).count(),
            0,
        )

        # Second run in the same window must NOT duplicate
        summary_2 = notification_service.send_upcoming_event_reminders(
            hours_before=24, now=now + timedelta(hours=1)
        )
        self.assertEqual(summary_2["notifications_created"], 0)
        self.assertEqual(Notification.query.filter_by(type="event_reminder").count(), 2)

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
