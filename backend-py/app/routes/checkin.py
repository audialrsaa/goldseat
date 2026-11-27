from flask import Blueprint

from app.controllers.checkin_controller import (
    get_checkin_dashboard,
    get_checkin_history,
)
from app.middleware.auth_middleware import jwt_auth_required
from app.middleware.role_middleware import role_required


checkin_bp = Blueprint("checkin", __name__)


@checkin_bp.route("/history", methods=["GET"])
@jwt_auth_required
@role_required("checkin_staff")
def history():
    return get_checkin_history()


@checkin_bp.route("/dashboard", methods=["GET"])
@jwt_auth_required
@role_required("checkin_staff")
def dashboard():
    return get_checkin_dashboard()
