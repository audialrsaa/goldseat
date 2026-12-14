from flask import Blueprint

from app.controllers.payment.payment_controller import (
    create_payment,
    payment_notification,
    get_payments,
    transaction_status,
    reconcile_pending_payments,
    get_payment_reconciliation_events,
)
from app.middleware.auth_middleware import jwt_auth_required
from app.middleware.role_middleware import role_required


payment_bp = Blueprint(
    "payment",
    __name__
)


# =========================================================
# GET ALL PAYMENTS - SUPER ADMIN
# =========================================================

@payment_bp.route(
    "",
    methods=["GET"]
)
def get_payments_route():
    return get_payments()


# =========================================================
# CREATE PAYMENT
# =========================================================

@payment_bp.route(
    "/create",
    methods=["POST"]
)
def create_payment_route():
    return create_payment()


# =========================================================
# MIDTRANS NOTIFICATION
# =========================================================

@payment_bp.route(
    "/notification",
    methods=["POST"]
)
def payment_notification_route():
    return payment_notification()


# =========================================================
# GET TRANSACTION STATUS
# =========================================================

@payment_bp.route(
    "/status",
    methods=["GET", "POST"]
)
def transaction_status_route():
    return transaction_status()


@payment_bp.route(
    "/reconcile",
    methods=["POST"],
)
@jwt_auth_required
@role_required("super_admin")
def reconcile_pending_payments_route():
    return reconcile_pending_payments()


@payment_bp.route(
    "/reconciliation-events",
    methods=["GET"],
)
@jwt_auth_required
@role_required("super_admin")
def get_payment_reconciliation_events_route():
    return get_payment_reconciliation_events()
