import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from flask import Flask
from flask_jwt_extended import JWTManager, create_access_token
from sqlalchemy.exc import SQLAlchemyError

from app.controllers import seat_controller
from app.extensions import db
from app.routes import seat as seat_routes


class SeatBulkTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = Flask(__name__)
        cls.app.config.update(
            SQLALCHEMY_DATABASE_URI="sqlite://",
            SQLALCHEMY_TRACK_MODIFICATIONS=False,
            JWT_SECRET_KEY="seat-bulk-tests-key-for-unit-tests"
        )
        db.init_app(cls.app)
        JWTManager(cls.app)
        cls.app.register_blueprint(seat_routes.seat_bp, url_prefix="/api/seats")

    def setUp(self):
        self.app_context = self.app.app_context()
        self.app_context.push()

    def tearDown(self):
        self.app_context.pop()

    def _category_query(self, stock=500):
        category = SimpleNamespace(id=7, stock=stock)
        query = Mock()
        query.filter_by.return_value.with_for_update.return_value.first.return_value = (
            category
        )
        return query

    def _seat_query(self, current_count=0, existing_codes=()):
        query = Mock()
        query.filter_by.return_value.count.return_value = current_count
        query.filter_by.return_value.first.return_value = None
        query.filter.return_value.all.return_value = [
            SimpleNamespace(seat_code=seat_code)
            for seat_code in existing_codes
        ]
        return query

    def _post_bulk(
        self,
        payload,
        stock=500,
        current_count=0,
        existing_codes=()
    ):
        category_query = self._category_query(stock)
        seat_query = self._seat_query(current_count, existing_codes)

        with patch.object(
            seat_controller.TicketCategory,
            "query",
            category_query
        ), patch.object(
            seat_controller.Seat,
            "query",
            seat_query
        ), patch.object(
            seat_controller.db.session,
            "add_all"
        ) as add_all, patch.object(
            seat_controller.db.session,
            "commit"
        ) as commit, self.app.test_request_context(
            "/api/seats/bulk",
            method="POST",
            json=payload
        ):
            response, status = seat_controller.create_seats_bulk()

        return response.get_json(), status, category_query, add_all, commit

    def test_bulk_creates_at_most_full_stock(self):
        seat_codes = [f"VIP-A{number:03}" for number in range(1, 501)]
        body, status, category_query, add_all, commit = self._post_bulk({
            "ticket_category_id": 7,
            "seat_codes": seat_codes
        })

        self.assertEqual(status, 201)
        self.assertEqual(body["data"]["created"], 500)
        self.assertEqual(body["data"]["remaining_stock"], 0)
        self.assertEqual(len(add_all.call_args.args[0]), 500)
        category_query.filter_by.return_value.with_for_update.assert_called_once()
        commit.assert_called_once()

    def test_bulk_allows_only_remaining_stock(self):
        seat_codes = [f"VIP-A{number:03}" for number in range(101, 501)]
        body, status, _, add_all, _ = self._post_bulk(
            {
                "ticket_category_id": 7,
                "seat_codes": seat_codes
            },
            current_count=100
        )

        self.assertEqual(status, 201)
        self.assertEqual(body["data"]["created"], 400)
        self.assertEqual(body["data"]["total_seats"], 500)
        self.assertEqual(add_all.call_args.args[0].__len__(), 400)

    def test_bulk_rejects_request_over_remaining_stock(self):
        body, status, _, add_all, commit = self._post_bulk(
            {
                "ticket_category_id": 7,
                "seat_codes": [f"VIP-A{number:03}" for number in range(101, 502)]
            },
            current_count=100
        )

        self.assertEqual(status, 409)
        self.assertEqual(body["data"]["remaining_stock"], 400)
        add_all.assert_not_called()
        commit.assert_not_called()

    def test_bulk_rejects_when_category_stock_is_full(self):
        body, status, _, add_all, commit = self._post_bulk(
            {
                "ticket_category_id": 7,
                "seat_codes": ["VIP-A501"]
            },
            current_count=500
        )

        self.assertEqual(status, 409)
        self.assertEqual(body["data"]["remaining_stock"], 0)
        add_all.assert_not_called()
        commit.assert_not_called()

    def test_single_create_rejects_when_category_stock_is_full(self):
        category_query = self._category_query()
        seat_query = self._seat_query(current_count=500)

        with patch.object(
            seat_controller.TicketCategory,
            "query",
            category_query
        ), patch.object(
            seat_controller.Seat,
            "query",
            seat_query
        ), patch.object(
            seat_controller.db.session,
            "add"
        ) as add, patch.object(
            seat_controller.db.session,
            "commit"
        ) as commit, self.app.test_request_context(
            "/api/seats/",
            method="POST",
            json={
                "ticket_category_id": 7,
                "seat_code": "VIP-A501"
            }
        ):
            response, status = seat_controller.create_seat()

        self.assertEqual(status, 409)
        self.assertEqual(response.get_json()["data"]["remaining_stock"], 0)
        category_query.filter_by.return_value.with_for_update.assert_called_once()
        add.assert_not_called()
        commit.assert_not_called()

    def test_bulk_rejects_duplicate_codes_in_request(self):
        body, status, _, add_all, commit = self._post_bulk({
            "ticket_category_id": 7,
            "seat_codes": ["VIP-A001", "VIP-A001"]
        })

        self.assertEqual(status, 409)
        self.assertIn("duplikat", body["message"])
        add_all.assert_not_called()
        commit.assert_not_called()

    def test_bulk_rejects_codes_already_in_category(self):
        body, status, _, add_all, commit = self._post_bulk(
            {
                "ticket_category_id": 7,
                "seat_codes": ["VIP-A001"]
            },
            existing_codes=["VIP-A001"]
        )

        self.assertEqual(status, 409)
        self.assertIn("sudah digunakan", body["message"])
        add_all.assert_not_called()
        commit.assert_not_called()

    def test_failed_bulk_commit_rolls_back(self):
        category_query = self._category_query()
        seat_query = self._seat_query()

        with patch.object(
            seat_controller.TicketCategory,
            "query",
            category_query
        ), patch.object(
            seat_controller.Seat,
            "query",
            seat_query
        ), patch.object(
            seat_controller.db.session,
            "add_all"
        ), patch.object(
            seat_controller.db.session,
            "commit",
            side_effect=SQLAlchemyError("commit failed")
        ), patch.object(
            seat_controller.db.session,
            "rollback"
        ) as rollback, self.app.test_request_context(
            "/api/seats/bulk",
            method="POST",
            json={
                "ticket_category_id": 7,
                "seat_codes": ["VIP-A001"]
            }
        ):
            with self.assertRaises(SQLAlchemyError):
                seat_controller.create_seats_bulk()

        rollback.assert_called_once()

    def test_bulk_route_requires_jwt_and_event_manager_role(self):
        client = self.app.test_client()

        unauthorized = client.post(
            "/api/seats/bulk",
            json={"ticket_category_id": 7, "seat_codes": ["VIP-A001"]}
        )
        self.assertEqual(unauthorized.status_code, 401)

        with self.app.app_context():
            cashier_token = create_access_token(
                identity="8",
                additional_claims={"role": "cashier"}
            )
            manager_token = create_access_token(
                identity="9",
                additional_claims={"role": "event_manager"}
            )

        forbidden = client.post(
            "/api/seats/bulk",
            json={"ticket_category_id": 7, "seat_codes": ["VIP-A001"]},
            headers={"Authorization": f"Bearer {cashier_token}"}
        )
        self.assertEqual(forbidden.status_code, 403)

        with patch.object(
            seat_routes,
            "create_seats_bulk",
            return_value=({"status": "success"}, 201)
        ):
            allowed = client.post(
                "/api/seats/bulk",
                json={"ticket_category_id": 7, "seat_codes": ["VIP-A001"]},
                headers={"Authorization": f"Bearer {manager_token}"}
            )

        self.assertEqual(allowed.status_code, 201)


if __name__ == "__main__":
    unittest.main()
