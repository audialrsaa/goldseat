import unittest
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import Mock, patch

from flask import Flask

from app.controllers import ticket_controller
from app.extensions import db
from app.models.checkin import Checkin
from app.models.ticket import Ticket


class TicketCheckinTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = Flask(__name__)
        cls.app.config.update(
            SQLALCHEMY_DATABASE_URI="sqlite://",
            SQLALCHEMY_TRACK_MODIFICATIONS=False
        )
        db.init_app(cls.app)

    def setUp(self):
        self.app_context = self.app.app_context()
        self.app_context.push()

    def tearDown(self):
        self.app_context.pop()

    def _ticket_query(self, ticket):
        query = Mock()
        query.filter_by.return_value.with_for_update.return_value.first.return_value = ticket
        return query

    def _checkin_query(self, checkin=None):
        query = Mock()
        query.filter_by.return_value.first.return_value = checkin
        return query

    def _ticket(self, status="issued", event_id=7):
        return SimpleNamespace(
            id=5,
            status=status,
            order_item=SimpleNamespace(
                ticket_category=SimpleNamespace(event_id=event_id)
            ),
            to_dict=lambda: {
                "id": 5,
                "status": status
            }
        )

    def _post(self, payload, role="checkin_staff"):
        with self.app.test_request_context(
            "/api/tickets/check-in",
            method="POST",
            json=payload
        ):
            with patch.object(
                ticket_controller,
                "get_jwt",
                return_value={"role": role}
            ), patch.object(
                ticket_controller,
                "get_current_user_id",
                return_value=23
            ):
                return ticket_controller.check_in_ticket.__wrapped__()

    def test_checkin_staff_must_send_event_id(self):
        response, status = self._post({"qr_code": "qr-1"})

        self.assertEqual(status, 400)
        self.assertIn("event_id", response.get_json()["message"])

    def test_ticket_from_another_event_is_rejected(self):
        ticket = self._ticket(event_id=8)
        ticket_query = self._ticket_query(ticket)

        with patch.object(ticket_controller.Ticket, "query", ticket_query), patch.object(
            ticket_controller.db.session,
            "get",
            return_value=SimpleNamespace()
        ), patch.object(
            ticket_controller,
            "is_event_ongoing",
            return_value=True
        ):
            response, status = self._post({
                "qr_code": "qr-1",
                "event_id": 7
            })

        self.assertEqual(status, 400)
        self.assertIn("tidak sesuai", response.get_json()["message"])
        ticket_query.filter_by.return_value.with_for_update.assert_called_once()

    def test_used_ticket_is_rejected(self):
        ticket = self._ticket(status="used")
        ticket_query = self._ticket_query(ticket)

        with patch.object(ticket_controller.Ticket, "query", ticket_query), patch.object(
            ticket_controller.Checkin,
            "query",
            self._checkin_query()
        ), patch.object(
            ticket_controller.db.session,
            "get",
            return_value=SimpleNamespace()
        ), patch.object(
            ticket_controller,
            "is_event_ongoing",
            return_value=True
        ):
            response, status = self._post({
                "qr_code": "qr-1",
                "event_id": 7
            })

        self.assertEqual(status, 400)
        self.assertIn("sudah digunakan", response.get_json()["message"])

    def test_cancelled_and_unknown_ticket_statuses_are_rejected(self):
        for ticket_status in ("cancelled", "invalid"):
            with self.subTest(ticket_status=ticket_status):
                ticket_query = self._ticket_query(
                    self._ticket(status=ticket_status)
                )

                with patch.object(
                    ticket_controller.Ticket,
                    "query",
                    ticket_query
                ), patch.object(
                    ticket_controller.Checkin,
                    "query",
                    self._checkin_query()
                ), patch.object(
                    ticket_controller.db.session,
                    "get",
                    return_value=SimpleNamespace()
                ), patch.object(
                    ticket_controller,
                    "is_event_ongoing",
                    return_value=True
                ):
                    response, status = self._post({
                        "qr_code": "qr-1",
                        "event_id": 7
                    })

                self.assertEqual(status, 400)

    def test_event_that_is_not_ongoing_is_rejected(self):
        ticket_query = self._ticket_query(self._ticket())

        with patch.object(ticket_controller.Ticket, "query", ticket_query), patch.object(
            ticket_controller.db.session,
            "get",
            return_value=SimpleNamespace()
        ), patch.object(
            ticket_controller,
            "is_event_ongoing",
            return_value=False
        ):
            response, status = self._post({
                "qr_code": "qr-1",
                "event_id": 7
            })

        self.assertEqual(status, 400)
        self.assertIn("tidak sedang berlangsung", response.get_json()["message"])

    def test_unknown_qr_is_rejected(self):
        ticket_query = self._ticket_query(None)

        with patch.object(ticket_controller.Ticket, "query", ticket_query), patch.object(
            ticket_controller.db.session,
            "get",
            return_value=SimpleNamespace()
        ), patch.object(
            ticket_controller,
            "is_event_ongoing",
            return_value=True
        ):
            response, status = self._post({
                "qr_code": "unknown",
                "event_id": 7
            })

        self.assertEqual(status, 404)
        self.assertIn("tidak ditemukan", response.get_json()["message"])

    def test_existing_checkin_is_rejected(self):
        ticket_query = self._ticket_query(self._ticket())

        with patch.object(ticket_controller.Ticket, "query", ticket_query), patch.object(
            ticket_controller.Checkin,
            "query",
            self._checkin_query(checkin=SimpleNamespace(id=11))
        ), patch.object(
            ticket_controller.db.session,
            "get",
            return_value=SimpleNamespace()
        ), patch.object(
            ticket_controller,
            "is_event_ongoing",
            return_value=True
        ):
            response, status = self._post({
                "qr_code": "qr-1",
                "event_id": 7
            })

        self.assertEqual(status, 400)
        self.assertIn("sudah digunakan", response.get_json()["message"])

    def test_checkin_uses_row_lock_and_jwt_user(self):
        ticket_query = self._ticket_query(self._ticket(status="transferred"))
        with patch.object(ticket_controller.Ticket, "query", ticket_query), patch.object(
            ticket_controller.Checkin,
            "query",
            self._checkin_query()
        ), patch.object(
            ticket_controller.db.session,
            "get",
            return_value=SimpleNamespace()
        ), patch.object(
            ticket_controller.db.session,
            "add"
        ) as add_checkin, patch.object(
            ticket_controller.db.session,
            "commit"
        ) as commit, patch.object(
            ticket_controller,
            "is_event_ongoing",
            return_value=True
        ):
            response, status = self._post({
                "qr_code": "qr-1",
                "event_id": 7
            })

        self.assertEqual(status, 200)
        self.assertEqual(response.get_json()["data"]["checkin"]["checked_in_by"], 23)
        ticket_query.filter_by.return_value.with_for_update.assert_called_once()
        add_checkin.assert_called_once()
        commit.assert_called_once()

    def test_ticket_serializer_includes_latest_checkin_time(self):
        ticket = Ticket(
            id=5,
            order_item_id=10,
            ticket_number="TICKET-5",
            qr_code="qr-5",
            owner_name="Ticket Owner",
            status="used",
            checkins=[
                Checkin(checked_in_at=datetime(2026, 12, 16, 1, 0)),
                Checkin(checked_in_at=datetime(2026, 12, 16, 2, 0)),
            ],
        )

        self.assertEqual(
            ticket.to_dict()["checked_in_at"],
            "2026-12-16T02:00:00",
        )

    def test_existing_staff_roles_remain_compatible_without_event_id(self):
        ticket_query = self._ticket_query(self._ticket())

        with patch.object(ticket_controller.Ticket, "query", ticket_query), patch.object(
            ticket_controller.Checkin,
            "query",
            self._checkin_query()
        ), patch.object(
            ticket_controller.db.session,
            "add"
        ), patch.object(
            ticket_controller.db.session,
            "commit"
        ):
            response, status = self._post(
                {"qr_code": "qr-1"},
                role="super_admin"
            )

        self.assertEqual(status, 200)


if __name__ == "__main__":
    unittest.main()
