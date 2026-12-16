from flask import Blueprint

from app.controllers.dashboard_controller import (
    get_dashboard_stats,
    get_event_manager_dashboard,
)
from app.middleware.auth_middleware import jwt_auth_required
from app.middleware.role_middleware import role_required

dashboard_bp = Blueprint("dashboard", __name__)

# GET /api/admin/dashboard
dashboard_bp.add_url_rule(
    "/admin/dashboard",
    view_func=get_dashboard_stats,
    methods=["GET"]
)


@dashboard_bp.route(
    "/event-manager/dashboard",
    methods=["GET"],
)
@jwt_auth_required
@role_required("event_manager")
def event_manager_dashboard():
    return get_event_manager_dashboard()

# daftarkan blueprint ini di app/__init__.py atau app/routes/__init__.py:
# app.register_blueprint(dashboard_bp, url_prefix="/api")