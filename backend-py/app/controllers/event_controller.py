from datetime import datetime

from flask import request, jsonify
from flask_jwt_extended import get_jwt_identity
from slugify import slugify

from app.extensions import db

from app.models.event import Event
from app.models.artist import Artist
from app.models.venue import Venue
from app.models.event_category import EventCategory

from app.services.storage_service import upload_image
from app.services.notification_service import (
    get_event_ticket_owner_ids,
    notify_event_cancelled,
    notify_event_updated,
    notify_new_event,
    safe_notify,
)
from app.utils.event_time import get_ongoing_events


def _event_snapshot(event):
    return {
        "artist_id": int(event.artist_id) if event.artist_id is not None else None,
        "venue_id": int(event.venue_id) if event.venue_id is not None else None,
        "category_id": int(event.category_id) if event.category_id is not None else None,
        "title": event.title,
        "description": event.description,
        "rules": event.rules,
        "faq": event.faq,
        "poster": event.poster,
        "banner": event.banner,
        "event_date": event.event_date.isoformat() if event.event_date else None,
        "start_time": event.start_time.strftime("%H:%M:%S") if event.start_time else None,
        "end_time": event.end_time.strftime("%H:%M:%S") if event.end_time else None,
        "min_age": int(event.min_age) if event.min_age is not None else None,
        "terms_url": event.terms_url,
    }


# =========================================================
# GET ALL EVENTS
# =========================================================

def get_events():

    events = Event.query.order_by(
        Event.id.desc()
    ).all()

    return jsonify({
        "status": "success",
        "data": [
            event.to_dict()
            for event in events
        ]
    }), 200


# =========================================================
# GET DETAIL EVENT
# =========================================================

def get_event(id):

    event = db.session.get(Event, id)

    if not event:
        return jsonify({
            "status": "error",
            "message": "Event tidak ditemukan"
        }), 404

    return jsonify({
        "status": "success",
        "data": event.to_dict()
    }), 200


def get_ongoing_events_for_checkin():
    events = get_ongoing_events()

    return jsonify({
        "status": "success",
        "data": [
            {
                "id": event.id,
                "title": event.title,
                "event_date": event.event_date.isoformat(),
                "start_time": event.start_time.strftime("%H:%M:%S"),
                "end_time": event.end_time.strftime("%H:%M:%S"),
                "venue_id": event.venue_id
            }
            for event in events
        ]
    }), 200


# =========================================================
# CREATE EVENT
# =========================================================

def create_event():

    form = request.form

    artist_id = form.get("artist_id")
    venue_id = form.get("venue_id")
    category_id = form.get("category_id")

    title = form.get("title")
    description = form.get("description")
    rules = form.get("rules")
    faq = form.get("faq")

    event_date = form.get("event_date")
    start_time = form.get("start_time")
    end_time = form.get("end_time")

    min_age = form.get("min_age")
    terms_url = form.get("terms_url")

    publish_status = form.get(
        "publish_status",
        "draft"
    )

    # =====================================================
    # VALIDASI FIELD WAJIB
    # =====================================================

    if not artist_id:
        return jsonify({
            "status": "error",
            "message": "Artist wajib dipilih"
        }), 400

    if not venue_id:
        return jsonify({
            "status": "error",
            "message": "Venue wajib dipilih"
        }), 400

    if not category_id:
        return jsonify({
            "status": "error",
            "message": "Kategori event wajib dipilih"
        }), 400

    if not title:
        return jsonify({
            "status": "error",
            "message": "Title wajib diisi"
        }), 400

    if not event_date:
        return jsonify({
            "status": "error",
            "message": "Tanggal event wajib diisi"
        }), 400

    if not start_time:
        return jsonify({
            "status": "error",
            "message": "Jam mulai event wajib diisi"
        }), 400

    # =====================================================
    # CEK ARTIST
    # =====================================================

    artist = db.session.get(
        Artist,
        artist_id
    )

    if not artist:
        return jsonify({
            "status": "error",
            "message": "Artist tidak ditemukan"
        }), 404

    # =====================================================
    # CEK VENUE
    # =====================================================

    venue = db.session.get(
        Venue,
        venue_id
    )

    if not venue:
        return jsonify({
            "status": "error",
            "message": "Venue tidak ditemukan"
        }), 404

    # =====================================================
    # CEK CATEGORY
    # =====================================================

    category = db.session.get(
        EventCategory,
        category_id
    )

    if not category:
        return jsonify({
            "status": "error",
            "message": "Kategori event tidak ditemukan"
        }), 404

    # =====================================================
    # VALIDASI PUBLISH STATUS
    # =====================================================

    allowed_status = [
        "draft",
        "published",
        "unpublished"
    ]

    if publish_status not in allowed_status:
        return jsonify({
            "status": "error",
            "message": "Publish status tidak valid"
        }), 400

    # =====================================================
    # VALIDASI TANGGAL
    # =====================================================

    try:
        event_date = datetime.strptime(
            event_date,
            "%Y-%m-%d"
        ).date()

    except ValueError:
        return jsonify({
            "status": "error",
            "message": "Format event_date harus YYYY-MM-DD"
        }), 400

    # =====================================================
    # VALIDASI JAM MULAI
    # =====================================================

    try:
        start_time = datetime.strptime(
            start_time,
            "%H:%M:%S"
        ).time()

    except ValueError:

        try:
            start_time = datetime.strptime(
                start_time,
                "%H:%M"
            ).time()

        except ValueError:
            return jsonify({
                "status": "error",
                "message": "Format start_time harus HH:MM atau HH:MM:SS"
            }), 400

    # =====================================================
    # END TIME
    # =====================================================

    if end_time:

        try:
            end_time = datetime.strptime(
                end_time,
                "%H:%M:%S"
            ).time()

        except ValueError:

            try:
                end_time = datetime.strptime(
                    end_time,
                    "%H:%M"
                ).time()

            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "Format end_time harus HH:MM atau HH:MM:SS"
                }), 400

    # =====================================================
    # MIN AGE
    # =====================================================

    if min_age:

        try:
            min_age = int(min_age)

        except ValueError:
            return jsonify({
                "status": "error",
                "message": "min_age harus berupa angka"
            }), 400

    else:
        min_age = None

    # =====================================================
    # GENERATE SLUG
    # =====================================================

    slug = slugify(title)

    existing_slug = Event.query.filter_by(
        slug=slug
    ).first()

    if existing_slug:

        return jsonify({
            "status": "error",
            "message": "Slug event sudah digunakan"
        }), 409

    # =====================================================
    # AMBIL USER LOGIN
    # =====================================================

    user_id = get_jwt_identity()

    if not user_id:
        return jsonify({
            "status": "error",
            "message": "User tidak terautentikasi"
        }), 401

    # =====================================================
    # UPLOAD POSTER
    # =====================================================

    poster = request.files.get("poster")
    poster_url = None

    if poster:
        poster_url = upload_image(
            poster,
            "event-posters"
        )

    # =====================================================
    # UPLOAD BANNER
    # =====================================================

    banner = request.files.get("banner")
    banner_url = None

    if banner:
        banner_url = upload_image(
            banner,
            "event-banners"
        )

    # =====================================================
    # CREATE EVENT
    # =====================================================

    event = Event(
        artist_id=artist_id,
        venue_id=venue_id,
        category_id=category_id,

        title=title,
        slug=slug,

        description=description,
        rules=rules,
        faq=faq,

        poster=poster_url,
        banner=banner_url,

        event_date=event_date,
        start_time=start_time,
        end_time=end_time,

        min_age=min_age,
        terms_url=terms_url,

        publish_status=publish_status,

        created_by=user_id
    )

    db.session.add(event)
    db.session.commit()

    if event.publish_status == "published":
        safe_notify(notify_new_event, event)

    # =====================================================
    # RESPONSE
    # =====================================================

    return jsonify({
        "status": "success",
        "message": "Event berhasil ditambahkan",
        "data": event.to_dict()
    }), 201


# =========================================================
# UPDATE EVENT
# =========================================================

def update_event(id):

    event = db.session.get(
        Event,
        id
    )

    if not event:
        return jsonify({
            "status": "error",
            "message": "Event tidak ditemukan"
        }), 404

    previous_status = event.publish_status
    before_snapshot = _event_snapshot(event)

    form = request.form

    # =====================================================
    # ARTIST
    # =====================================================

    artist_id = form.get("artist_id")

    if artist_id:

        artist = db.session.get(
            Artist,
            artist_id
        )

        if not artist:
            return jsonify({
                "status": "error",
                "message": "Artist tidak ditemukan"
            }), 404

        event.artist_id = artist_id

    # =====================================================
    # VENUE
    # =====================================================

    venue_id = form.get("venue_id")

    if venue_id:

        venue = db.session.get(
            Venue,
            venue_id
        )

        if not venue:
            return jsonify({
                "status": "error",
                "message": "Venue tidak ditemukan"
            }), 404

        event.venue_id = venue_id

    # =====================================================
    # CATEGORY
    # =====================================================

    category_id = form.get("category_id")

    if category_id:

        category = db.session.get(
            EventCategory,
            category_id
        )

        if not category:
            return jsonify({
                "status": "error",
                "message": "Kategori event tidak ditemukan"
            }), 404

        event.category_id = category_id

    # =====================================================
    # TITLE + SLUG
    # =====================================================

    title = form.get("title")

    if title:

        event.title = title

        new_slug = slugify(title)

        existing_slug = Event.query.filter(
            Event.slug == new_slug,
            Event.id != id
        ).first()

        if existing_slug:
            return jsonify({
                "status": "error",
                "message": "Slug event sudah digunakan"
            }), 409

        event.slug = new_slug

    # =====================================================
    # TEXT FIELD
    # =====================================================

    if "description" in form:
        event.description = form.get("description")

    if "rules" in form:
        event.rules = form.get("rules")

    if "faq" in form:
        event.faq = form.get("faq")

    if "terms_url" in form:
        event.terms_url = form.get("terms_url")

    # =====================================================
    # EVENT DATE
    # =====================================================

    event_date = form.get("event_date")

    if event_date:

        try:
            event.event_date = datetime.strptime(
                event_date,
                "%Y-%m-%d"
            ).date()

        except ValueError:
            return jsonify({
                "status": "error",
                "message": "Format event_date harus YYYY-MM-DD"
            }), 400

    # =====================================================
    # START TIME
    # =====================================================

    start_time = form.get("start_time")

    if start_time:

        try:
            event.start_time = datetime.strptime(
                start_time,
                "%H:%M:%S"
            ).time()

        except ValueError:

            try:
                event.start_time = datetime.strptime(
                    start_time,
                    "%H:%M"
                ).time()

            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "Format start_time tidak valid"
                }), 400

    # =====================================================
    # END TIME
    # =====================================================

    if "end_time" in form:

        end_time = form.get("end_time")

        if end_time:

            try:
                event.end_time = datetime.strptime(
                    end_time,
                    "%H:%M:%S"
                ).time()

            except ValueError:

                try:
                    event.end_time = datetime.strptime(
                        end_time,
                        "%H:%M"
                    ).time()

                except ValueError:
                    return jsonify({
                        "status": "error",
                        "message": "Format end_time tidak valid"
                    }), 400

        else:
            event.end_time = None

    # =====================================================
    # MIN AGE
    # =====================================================

    if "min_age" in form:

        min_age = form.get("min_age")

        if min_age:

            try:
                event.min_age = int(min_age)

            except ValueError:
                return jsonify({
                    "status": "error",
                    "message": "min_age harus berupa angka"
                }), 400

        else:
            event.min_age = None

    # =====================================================
    # PUBLISH STATUS
    # =====================================================

    publish_status = form.get("publish_status")

    if publish_status:

        allowed_status = [
            "draft",
            "published",
            "unpublished"
        ]

        if publish_status not in allowed_status:
            return jsonify({
                "status": "error",
                "message": "Publish status tidak valid"
            }), 400

        event.publish_status = publish_status

    # =====================================================
    # UPLOAD POSTER
    # =====================================================

    poster = request.files.get("poster")

    if poster:

        event.poster = upload_image(
            poster,
            "event-posters"
        )

    # =====================================================
    # UPLOAD BANNER
    # =====================================================

    banner = request.files.get("banner")

    if banner:

        event.banner = upload_image(
            banner,
            "event-banners"
        )

    # =====================================================
    # SAVE
    # =====================================================

    db.session.commit()

    after_snapshot = _event_snapshot(event)
    changed_fields = [
        key for key, old_val in before_snapshot.items()
        if old_val != after_snapshot.get(key)
    ]

    if previous_status != "published" and event.publish_status == "published":
        safe_notify(notify_new_event, event)
    elif previous_status == "published" and event.publish_status == "unpublished":
        safe_notify(
            notify_event_cancelled,
            event.id,
            event.title,
            event.event_date,
            event_manager_id=event.created_by,
        )
    elif (
        previous_status == "published"
        and event.publish_status == "published"
        and changed_fields
    ):
        safe_notify(
            notify_event_updated,
            event,
            changed_fields=changed_fields,
        )

    return jsonify({
        "status": "success",
        "message": "Event berhasil diupdate",
        "data": event.to_dict()
    }), 200


# =========================================================
# PUBLISH EVENT
# =========================================================


# =========================================================
# CHANGE EVENT PUBLISH STATUS
# =========================================================

def publish_event(id):
    event = db.session.get(Event, id)

    if not event:
        return jsonify({
            "status": "error",
            "message": "Event tidak ditemukan"
        }), 404

    data = request.get_json(silent=True) or {}
    publish_status = data.get("publish_status")

    allowed_status = [
        "draft",
        "published",
        "unpublished",
    ]

    if publish_status not in allowed_status:
        return jsonify({
            "status": "error",
            "message": (
                "Publish status harus draft, published, "
                "atau unpublished"
            )
        }), 400

    previous_status = event.publish_status

    try:
        event.publish_status = publish_status
        db.session.commit()

        if previous_status != "published" and publish_status == "published":
            safe_notify(notify_new_event, event)
        elif previous_status == "published" and publish_status == "unpublished":
            safe_notify(
                notify_event_cancelled,
                event.id,
                event.title,
                event.event_date,
                event_manager_id=event.created_by,
            )

        return jsonify({
            "status": "success",
            "message": "Status publikasi event berhasil diubah",
            "data": event.to_dict()
        }), 200

    except Exception:
        db.session.rollback()

        return jsonify({
            "status": "error",
            "message": "Gagal mengubah status publikasi event"
        }), 500


# =========================================================
# DELETE EVENT
# =========================================================

def delete_event(id):

    event = db.session.get(
        Event,
        id
    )

    if not event:
        return jsonify({
            "status": "error",
            "message": "Event tidak ditemukan"
        }), 404

    should_notify_cancelled = event.publish_status == "published"
    event_id = event.id
    event_title = event.title
    event_date = event.event_date
    event_manager_id = event.created_by
    owner_ids = []

    if should_notify_cancelled:
        try:
            owner_ids = get_event_ticket_owner_ids(event.id)
        except Exception:
            owner_ids = []

    db.session.delete(event)
    db.session.commit()

    if should_notify_cancelled and (owner_ids or event_manager_id):
        safe_notify(
            notify_event_cancelled,
            event_id,
            event_title,
            event_date,
            owner_ids=owner_ids,
            event_manager_id=event_manager_id,
        )

    return jsonify({
        "status": "success",
        "message": "Event berhasil dihapus"
    }), 200