from datetime import datetime, time, timedelta, timezone

from app.models.event import Event


JAKARTA_TIMEZONE = timezone(
    timedelta(hours=7),
    name="Asia/Jakarta"
)


def jakarta_now():
    return datetime.now(JAKARTA_TIMEZONE)


def is_event_ongoing(event, now=None):
    now = now or jakarta_now()

    if (
        event.publish_status != "published"
        or event.event_date != now.date()
        or event.start_time is None
        or event.end_time is None
    ):
        return False

    local_time = now.time().replace(tzinfo=None)

    return event.start_time <= local_time < event.end_time


def get_ongoing_events(now=None):
    now = now or jakarta_now()
    local_time = now.time().replace(tzinfo=None)

    return Event.query.filter(
        Event.publish_status == "published",
        Event.event_date == now.date(),
        Event.start_time <= local_time,
        Event.end_time.isnot(None),
        Event.end_time > local_time
    ).order_by(
        Event.start_time.asc(),
        Event.id.asc()
    ).all()


def jakarta_day_as_utc_bounds(now=None):
    now = now or jakarta_now()
    local_start = datetime.combine(
        now.date(),
        time.min,
        tzinfo=JAKARTA_TIMEZONE
    )
    local_end = local_start + timedelta(days=1)

    return (
        local_start.astimezone(timezone.utc).replace(tzinfo=None),
        local_end.astimezone(timezone.utc).replace(tzinfo=None)
    )
