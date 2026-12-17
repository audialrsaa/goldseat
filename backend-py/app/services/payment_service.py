import midtransclient
import requests

from flask import current_app


# Set to True only to test Midtrans direct refund for QRIS payments.
USE_DIRECT_REFUND = False


class MidtransConfigurationError(RuntimeError):
    def __init__(self, reason, diagnostics):
        super().__init__(reason)
        self.diagnostics = diagnostics


class _MidtransTimeoutClient:
    def request(self, method, url, **kwargs):
        kwargs.setdefault("timeout", (5, 20))
        return requests.request(method, url, **kwargs)


def get_midtrans_client():
    is_production = current_app.config.get("MIDTRANS_IS_PRODUCTION", False)
    server_key = current_app.config.get("MIDTRANS_SERVER_KEY")
    server_key_available = isinstance(server_key, str) and bool(server_key.strip())
    if not server_key_available:
        key_prefix_category = "Missing"
    elif server_key.startswith("SB-Mid-server-"):
        key_prefix_category = "Sandbox"
    elif server_key.startswith("Mid-server-"):
        key_prefix_category = "Production"
    else:
        key_prefix_category = "Unknown"

    mode_is_valid = isinstance(is_production, bool)
    if is_production is True:
        sdk_mode = "Production"
    elif is_production is False:
        sdk_mode = "Sandbox"
    else:
        sdk_mode = "Invalid"

    if mode_is_valid and key_prefix_category in ("Sandbox", "Production"):
        configuration_matches = (
            (key_prefix_category == "Production") == is_production
        )
    elif mode_is_valid:
        configuration_matches = False
    else:
        configuration_matches = None

    validation_reason = None
    if not server_key_available:
        validation_reason = "server_key_missing"
    elif not mode_is_valid:
        validation_reason = "production_mode_invalid"
    elif key_prefix_category == "Unknown":
        validation_reason = "server_key_prefix_unrecognized"
    elif not configuration_matches:
        validation_reason = "server_key_environment_mismatch"

    if validation_reason:
        diagnostics = {
            "server_key_available": server_key_available,
            "key_prefix_category": key_prefix_category,
            "sdk_mode": sdk_mode,
            "configuration_matches": configuration_matches,
            "validation_reason": validation_reason,
        }
        raise MidtransConfigurationError(validation_reason, diagnostics)

    client = midtransclient.Snap(
        is_production=is_production,
        server_key=server_key,
    )
    client.http_client.http_client = _MidtransTimeoutClient()
    return client


def should_simulate_refund():
    is_production = current_app.config.get("MIDTRANS_IS_PRODUCTION", False)
    mock_refund = current_app.config.get("MIDTRANS_MOCK_REFUND", False)
    diagnostics = {
        "mock_refund_enabled": mock_refund is True,
        "sdk_mode": (
            "Production" if is_production is True
            else "Sandbox" if is_production is False
            else "Invalid"
        ),
    }

    if not isinstance(is_production, bool) or not isinstance(mock_refund, bool):
        diagnostics["validation_reason"] = "refund_simulation_config_invalid"
        raise MidtransConfigurationError(
            "refund_simulation_config_invalid",
            diagnostics,
        )
    if is_production and mock_refund:
        diagnostics["validation_reason"] = "mock_refund_forbidden_in_production"
        raise MidtransConfigurationError(
            "mock_refund_forbidden_in_production",
            diagnostics,
        )

    return mock_refund


def create_snap_transaction(order_id, gross_amount, customer, expiry=None):
    snap = get_midtrans_client()

    # Page the user returns to after paying.
    frontend_base = (
        current_app.config.get("FRONTEND_BASE_URL")
        or "http://localhost:3000"
    ).rstrip("/")

    parameter = {
        "transaction_details": {
            "order_id": str(order_id),
            "gross_amount": int(gross_amount),
        },
        "credit_card": {
            "secure": True,
        },
        "customer_details": {
            "first_name": customer.get("first_name"),
            "last_name": customer.get("last_name"),
            "email": customer.get("email"),
            "phone": customer.get("phone"),
        },
        "callbacks": {
            "finish": f"{frontend_base}/user/orders",
            "error": f"{frontend_base}/user/orders",
            "unfinish": f"{frontend_base}/user/orders",
        },
    }

    if expiry is not None:
        parameter["expiry"] = expiry

    return snap.create_transaction(parameter)


def get_transaction_status(order_number):
    snap = get_midtrans_client()
    return snap.transactions.status(order_number)


def refund_transaction(transaction_id, refund_key, amount, reason=None):
    snap = get_midtrans_client()

    refund_parameter = {
        "refund_key": refund_key,
        "amount": int(amount),
        "reason": reason or "Customer refund",
    }

    send_refund = (
        snap.transactions.refundDirect
        if USE_DIRECT_REFUND
        else snap.transactions.refund
    )

    try:
        response = send_refund(transaction_id, refund_parameter)
    except midtransclient.MidtransAPIError as error:
        current_app.logger.error(
            "Midtrans refund error; refund_key=%s direct=%s response=%s",
            refund_key,
            USE_DIRECT_REFUND,
            error.api_response_dict,
        )
        raise

    current_app.logger.warning(
        "Midtrans refund response; refund_key=%s direct=%s response=%s",
        refund_key,
        USE_DIRECT_REFUND,
        response,
    )
    return response