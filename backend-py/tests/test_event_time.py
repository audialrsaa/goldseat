import unittest
from datetime import date, datetime, time, timedelta
from types import SimpleNamespace

from app.utils.event_time import (
    JAKARTA_TIMEZONE,
    is_event_ongoing,
    jakarta_day_as_utc_bounds,
)


class EventTimeTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime(
            2026,
            11,
            20,
            10,
            0,
            tzinfo=JAKARTA_TIMEZONE
        )
        self.event = SimpleNamespace(
            publish_status="published",
            event_date=self.now.date(),
            start_time=time(10, 0),
            end_time=time(12, 0)
        )

    def test_event_is_ongoing_at_start_time(self):
        self.assertTrue(is_event_ongoing(self.event, self.now))

    def test_event_is_not_ongoing_before_start(self):
        before_start = self.now - timedelta(seconds=1)

        self.assertFalse(is_event_ongoing(self.event, before_start))

    def test_event_is_not_ongoing_at_end_time(self):
        at_end = self.now.replace(hour=12)

        self.assertFalse(is_event_ongoing(self.event, at_end))

    def test_event_must_be_published_and_have_end_time(self):
        self.event.publish_status = "draft"
        self.assertFalse(is_event_ongoing(self.event, self.now))

        self.event.publish_status = "published"
        self.event.end_time = None
        self.assertFalse(is_event_ongoing(self.event, self.now))

    def test_event_date_must_match_jakarta_today(self):
        self.event.event_date = date(2026, 11, 19)

        self.assertFalse(is_event_ongoing(self.event, self.now))

    def test_jakarta_day_bounds_are_utc_naive(self):
        day_start, day_end = jakarta_day_as_utc_bounds(self.now)

        self.assertEqual(day_start, datetime(2026, 11, 19, 17, 0))
        self.assertEqual(day_end, datetime(2026, 11, 20, 17, 0))


if __name__ == "__main__":
    unittest.main()
