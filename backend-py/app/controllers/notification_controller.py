from flask import current_app, jsonify, request

from app.services.notification_service import (
    VALID_NOTIFICATION_TYPES,
    delete_notification as service_delete_notification,
    get_unread_count as service_get_unread_count,
    get_user_notifications as service_get_user_notifications,
    mark_all_as_read as service_mark_all_as_read,
    mark_as_read as service_mark_as_read,
    send_upcoming_event_reminders,
)
from app.utils.auth import get_current_user_id


def _parse_bool_param(raw_value):
    if raw_value is None or raw_value == "":
        return None, True

    normalized = str(raw_value).strip().lower()
    if normalized in ("true", "1", "yes"):
        return True, True
    if normalized in ("false", "0", "no"):
        return False, True

    return None, False


# =========================================================
# GET USER NOTIFICATIONS (PAGINATED)
# =========================================================

def get_notifications():
    user_id = get_current_user_id()

    page = request.args.get("page", default=1, type=int)
    per_page = request.args.get("per_page", default=15, type=int)

    if page is None or per_page is None or page < 1 or per_page < 1:
        return jsonify({
            "status": "error",
            "message": "Parameter page dan per_page harus berupa angka lebih dari 0",
        }), 400

    per_page = min(per_page, 100)

    is_read_raw = request.args.get("is_read")
    is_read, is_read_valid = _parse_bool_param(is_read_raw)
    if not is_read_valid:
        return jsonify({
            "status": "error",
            "message": "Parameter is_read harus bernilai true atau false",
        }), 400

    notif_type = (request.args.get("type") or "").strip() or None
    if notif_type and notif_type not in VALID_NOTIFICATION_TYPES:
        return jsonify({
            "status": "error",
            "message": "Filter tipe notifikasi tidak valid",
        }), 400

    try:
        result = service_get_user_notifications(
            user_id=user_id,
            page=page,
            per_page=per_page,
            is_read=is_read,
            notif_type=notif_type,
        )
        return jsonify({
            "status": "success",
            "message": "Daftar notifikasi berhasil diambil",
            "data": result,
        }), 200
    except Exception:
        current_app.logger.exception("Gagal mengambil daftar notifikasi")
        return jsonify({
            "status": "error",
            "message": "Gagal mengambil daftar notifikasi",
        }), 500


# =========================================================
# GET UNREAD COUNT
# =========================================================

def get_unread_notification_count():
    user_id = get_current_user_id()

    try:
        unread_count = service_get_unread_count(user_id)
        return jsonify({
            "status": "success",
            "data": {
                "unread_count": unread_count,
            },
        }), 200
    except Exception:
        current_app.logger.exception("Gagal menghitung notifikasi belum dibaca")
        return jsonify({
            "status": "error",
            "message": "Gagal menghitung notifikasi belum dibaca",
        }), 500


# =========================================================
# MARK ONE AS READ
# =========================================================

def read_notification(id):
    user_id = get_current_user_id()

    try:
        notification, status = service_mark_as_read(id, user_id)

        if status == "not_found":
            return jsonify({
                "status": "error",
                "message": "Notifikasi tidak ditemukan",
            }), 404

        if status == "forbidden":
            return jsonify({
                "status": "error",
                "message": "Anda tidak memiliki akses ke notifikasi ini",
            }), 403

        unread_count = service_get_unread_count(user_id)

        return jsonify({
            "status": "success",
            "message": "Notifikasi ditandai sudah dibaca",
            "data": {
                "notification": notification.to_dict(),
                "unread_count": unread_count,
            },
        }), 200
    except Exception:
        current_app.logger.exception("Gagal memperbarui status notifikasi")
        return jsonify({
            "status": "error",
            "message": "Gagal menandai notifikasi sebagai sudah dibaca",
        }), 500


# =========================================================
# MARK ALL AS READ
# =========================================================

def read_all_notifications():
    user_id = get_current_user_id()

    try:
        updated_count = service_mark_all_as_read(user_id)
        return jsonify({
            "status": "success",
            "message": "Semua notifikasi ditandai sudah dibaca",
            "data": {
                "updated_count": updated_count,
                "unread_count": 0,
            },
        }), 200
    except Exception:
        current_app.logger.exception("Gagal menandai semua notifikasi")
        return jsonify({
            "status": "error",
            "message": "Gagal menandai semua notifikasi sebagai sudah dibaca",
        }), 500


# =========================================================
# DELETE NOTIFICATION
# =========================================================

def remove_notification(id):
    user_id = get_current_user_id()

    try:
        _, status = service_delete_notification(id, user_id)

        if status == "not_found":
            return jsonify({
                "status": "error",
                "message": "Notifikasi tidak ditemukan",
            }), 404

        if status == "forbidden":
            return jsonify({
                "status": "error",
                "message": "Anda tidak memiliki akses untuk menghapus notifikasi ini",
            }), 403

        unread_count = service_get_unread_count(user_id)

        return jsonify({
            "status": "success",
            "message": "Notifikasi berhasil dihapus",
            "data": {
                "unread_count": unread_count,
            },
        }), 200
    except Exception:
        current_app.logger.exception("Gagal menghapus notifikasi")
        return jsonify({
            "status": "error",
            "message": "Gagal menghapus notifikasi",
        }), 500


# =========================================================
# DISPATCH UPCOMING EVENT REMINDERS (ON-DEMAND / ADMIN)
# =========================================================

def dispatch_event_reminders():
    body = request.get_json(silent=True) or {}
    raw_hours = body.get("hours_before", 24)

    try:
        hours_before = int(raw_hours)
    except (TypeError, ValueError):
        return jsonify({
            "status": "error",
            "message": "hours_before harus berupa angka",
        }), 400

    if hours_before < 1 or hours_before > 168:
        return jsonify({
            "status": "error",
            "message": "hours_before harus di antara 1 sampai 168 jam",
        }), 400

    try:
        summary = send_upcoming_event_reminders(hours_before=hours_before)
        return jsonify({
            "status": "success",
            "message": "Pengingat event berhasil diproses",
            "data": summary,
        }), 200
    except Exception:
        current_app.logger.exception("Gagal mengirim pengingat event")
        return jsonify({
            "status": "error",
            "message": "Gagal memproses pengingat event",
        }), 500
