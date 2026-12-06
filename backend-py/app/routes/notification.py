from flask import Blueprint

from app.controllers.notification_controller import (
    dispatch_event_reminders,
    get_notifications,
    get_unread_notification_count,
    read_all_notifications,
    read_notification,
    remove_notification,
)
from app.middleware.auth_middleware import jwt_auth_required
from app.middleware.role_middleware import role_required


notification_bp = Blueprint("notification", __name__)


@notification_bp.route("", methods=["GET"])
@jwt_auth_required
def index():
    return get_notifications()


@notification_bp.route("/unread-count", methods=["GET"])
@jwt_auth_required
def unread_count():
    return get_unread_notification_count()


@notification_bp.route("/<int:id>/read", methods=["PATCH"])
@jwt_auth_required
def mark_read(id):
    return read_notification(id)


@notification_bp.route("/read-all", methods=["PATCH"])
@jwt_auth_required
def mark_all_read():
    return read_all_notifications()


@notification_bp.route("/<int:id>", methods=["DELETE"])
@jwt_auth_required
def destroy(id):
    return remove_notification(id)


@notification_bp.route("/reminders/dispatch", methods=["POST"])
@jwt_auth_required
@role_required("super_admin", "event_manager")
def trigger_reminders():
    return dispatch_event_reminders()
