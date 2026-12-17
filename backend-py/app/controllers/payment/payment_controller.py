import hashlib
import hmac

from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation

from flask import (
    request,
    jsonify,
    current_app
)

from flask_jwt_extended import (
    jwt_required,
    get_jwt_identity,
    get_jwt,
)

from sqlalchemy import or_, cast, String

from app.extensions import db

from app.models.order import Order
from app.models.order_item import OrderItem
from app.models.payment import Payment
from app.models.payment_reconciliation_event import PaymentReconciliationEvent
from app.models.ticket import Ticket
from app.models.user import User
from app.controllers.order_item_controller import recalculate_order_total

from app.services.payment_service import (
    create_snap_transaction,
    get_transaction_status
)

from app.services.ticket_service import (
    generate_tickets_for_order
)
from app.services.reservation_service import (
    confirm_payment_reservations,
    payment_has_complete_reservations,
    release_payment_reservations,
    reserve_payment_inventory,
)
from app.services.expiration_service import expire_pending_orders

from app.services.notification_service import (
    notify_payment_success,
    notify_tickets_issued,
    safe_notify,
)


# =========================================================
# HELPER: GET CURRENT USER
# =========================================================

def get_authenticated_user():
    identity = get_jwt_identity()

    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return None, (
            jsonify({
                "status": "error",
                "message": "User ID pada token tidak valid"
            }),
            401
        )

    user = db.session.get(User, user_id)

    if not user:
        return None, (
            jsonify({
                "status": "error",
                "message": "User tidak ditemukan"
            }),
            401
        )

    return user, None


# =========================================================
# HELPER: CHECK SUPER ADMIN
# =========================================================


def is_super_admin(user):
    if not user:
        return False
    role = str(
        getattr(user, "role", "") or ""
    ).strip().lower().replace("-", "_").replace(" ", "_")
    if role in ("super_admin", "superadmin"):
        return True
    role_id = getattr(user, "role_id", None)
    if role_id is not None and str(role_id).strip() == "1":
        return True
    return False


def _record_reconciliation_event(
        reason,
        data=None,
        order=None,
        payment=None,
        gateway_order_id=None,
        gross_amount=None,
        details=None,
):
        payload = data if isinstance(data, dict) else {}
        safe_details = {
            key: payload.get(key)
            for key in (
                "status_code",
                "transaction_status",
                "fraud_status",
                "payment_type",
            )
            if payload.get(key) is not None
        }
        if details:
            safe_details.update(details)
        db.session.add(PaymentReconciliationEvent(
            order_id=order.id if order else None,
            payment_id=payment.id if payment else None,
            gateway_order_id=(
                gateway_order_id
                or payload.get("order_id")
                or (payment.gateway_order_id if payment else None)
            ),
            transaction_id=payload.get("transaction_id"),
            reason=reason,
            transaction_status=payload.get("transaction_status"),
            gross_amount=gross_amount,
            details=safe_details or None,
        ))


def _merge_payment_response(payment, key, value):
        response = payment.raw_response
        if not isinstance(response, dict):
            response = {}
        else:
            response = dict(response)
        response[key] = value
        payment.raw_response = response


def _payment_redirect_url(response):
        if not isinstance(response, dict):
            return None
        url = (
            response.get("redirect_url")
            or response.get("payment_url")
            or response.get("snap_redirect_url")
            or response.get("snap_url")
        )
        return url if isinstance(url, str) and url.strip() else None


def _has_valid_payment_retry(order, current_payment):
        candidates = (
            Payment.query
            .filter(
                Payment.order_id == order.id,
                Payment.provider == "midtrans",
                Payment.status == "pending",
                Payment.id != current_payment.id,
            )
            .order_by(Payment.id.asc())
            .with_for_update()
            .all()
        )
        return any(
            payment_has_complete_reservations(order, payment)
            for payment in candidates
        )



def _apply_gateway_status(order, payment, data):
    transaction_status = data.get("transaction_status")

    if transaction_status not in (
        "settlement",
        "capture",
        "pending",
        "expire",
        "deny",
        "cancel",
    ):
        return False, [], False

    transaction_id = data.get("transaction_id")
    if transaction_id:
        payment.transaction_id = transaction_id

    payment_method = map_payment_method(data.get("payment_type"))
    if payment_method:
        payment.payment_method = payment_method

    _merge_payment_response(payment, "notification", data)
    if transaction_status != "pending" and isinstance(payment.raw_response, dict):
        response = dict(payment.raw_response)
        if response.pop("local_expiration", None) is not None:
            payment.raw_response = response

    payment_success = (
        transaction_status == "settlement"
        or (
            transaction_status == "capture"
            and data.get("fraud_status") == "accept"
        )
    )

    became_paid = False
    generated_tickets = []

    if payment_success:
        # Callback pembayaran yang sama tidak boleh diproses dua kali.
        if payment.status == "success" and payment.paid_at is not None:
            return True, [], False

        # Periksa tiket sebelum mengonfirmasi reservasi.
        # Jika tiket sudah ada, jangan menambah sold lagi.
        has_tickets = (
            Ticket.query
            .join(Ticket.order_item)
            .filter(OrderItem.order_id == order.id)
            .first()
            is not None
        )

        if has_tickets:
            reservations_valid = False
            late_reason = "tickets_already_issued"
        else:
            try:
                reservations_valid, late_reason = (
                    confirm_payment_reservations(
                        order,
                        payment,
                    )
                )
            except ValueError:
                reservations_valid = False
                late_reason = "invalid_order_inventory"

        if reservations_valid:
            payment.status = "success"
            payment.paid_at = payment.paid_at or datetime.utcnow()
            order.status = "paid"

            _merge_payment_response(
                payment,
                "session_state",
                "settled",
            )

            became_paid = True

            owner_name = None
            if order.user:
                owner_name = (
                    getattr(order.user, "full_name", None)
                    or getattr(order.user, "name", None)
                )

            generated_tickets = generate_tickets_for_order(
                order=order,
                owner_name=owner_name,
            )

            # Tutup reservasi pembayaran lain setelah pembayaran berhasil.
            other_pending_payments = (
                Payment.query
                .filter(
                    Payment.order_id == order.id,
                    Payment.provider == "midtrans",
                    Payment.status == "pending",
                    Payment.id != payment.id,
                )
                .order_by(Payment.id.asc())
                .with_for_update()
                .all()
            )

            for other_payment in other_pending_payments:
                release_payment_reservations(
                    order.id,
                    other_payment.id,
                )

                _merge_payment_response(
                    other_payment,
                    "session_state",
                    "closed_by_other_payment",
                )

        else:
            retry_active = (
                order.status == "pending"
                and _has_valid_payment_retry(order, payment)
            )

            payment.status = "success"
            payment.paid_at = payment.paid_at or datetime.utcnow()

            if payment.late_settlement_at is None:
                payment.late_settlement_at = datetime.utcnow()
                payment.late_settlement_reason = (
                    late_reason or "reservation_unavailable"
                )

                _record_reconciliation_event(
                    "late_settlement",
                    data=data,
                    order=order,
                    payment=payment,
                    details={
                        "late_reason": payment.late_settlement_reason,
                    },
                )

            if order.status == "pending" and not retry_active:
                order.status = (
                    "expired"
                    if late_reason == "order_expired"
                    else "cancelled"
                )

            # Lepaskan hanya reservasi yang masih berstatus reserved.
            release_payment_reservations(
                order.id,
                payment.id,
            )

            _merge_payment_response(
                payment,
                "session_state",
                "late_settlement",
            )

    elif transaction_status == "pending":
        if (
            payment.status not in ("success", "expired", "failed")
            and payment.paid_at is None
        ):
            payment.status = "pending"

            _merge_payment_response(
                payment,
                "session_state",
                "gateway_pending",
            )

    elif transaction_status == "expire":
        if payment.status != "success" and payment.paid_at is None:
            payment.status = "expired"

            latest_payment = (
                Payment.query
                .filter_by(
                    order_id=order.id,
                    provider="midtrans",
                )
                .order_by(Payment.id.desc())
                .first()
            )

            if latest_payment and latest_payment.id == payment.id:
                if order.status == "pending":
                    order.status = "expired"

            release_payment_reservations(
                order.id,
                payment.id,
            )

            _merge_payment_response(
                payment,
                "session_state",
                "expired",
            )

    elif transaction_status in ("deny", "cancel"):
        if payment.status != "success" and payment.paid_at is None:
            payment.status = "failed"

            latest_payment = (
                Payment.query
                .filter_by(
                    order_id=order.id,
                    provider="midtrans",
                )
                .order_by(Payment.id.desc())
                .first()
            )

            if latest_payment and latest_payment.id == payment.id:
                if order.status == "pending":
                    order.status = "cancelled"

            release_payment_reservations(
                order.id,
                payment.id,
            )

            _merge_payment_response(
                payment,
                "session_state",
                "failed",
            )

    return True, generated_tickets, became_paid



def sync_payment_with_gateway(payment_id):
        candidate = db.session.get(Payment, payment_id)
        if not candidate or candidate.provider != "midtrans":
            raise ValueError("Payment Midtrans tidak ditemukan")
        locally_expired = (
            candidate.status == "expired"
            and isinstance(candidate.raw_response, dict)
            and candidate.raw_response.get("local_expiration") is True
        )
        if candidate.status != "pending" and not locally_expired:
            return {
                "transaction_status": candidate.status,
                "payment": candidate,
            }

        order = candidate.order
        gateway_order_id = candidate.gateway_order_id or order.order_number
        try:
            gateway_data = get_transaction_status(gateway_order_id)
        except Exception as error:
            _record_reconciliation_event(
                "gateway_status_unknown",
                order=order,
                payment=candidate,
                gateway_order_id=gateway_order_id,
                details={"exception_type": type(error).__name__},
            )
            db.session.commit()
            raise RuntimeError("Status transaksi gateway belum diketahui") from error

        if not isinstance(gateway_data, dict):
            raise RuntimeError("Respons status gateway tidak valid")
        try:
            amount = Decimal(str(gateway_data.get("gross_amount")))
        except (InvalidOperation, TypeError, ValueError):
            amount = None
        if (
            gateway_data.get("order_id") != gateway_order_id
            or amount != Decimal(str(candidate.amount))
        ):
            _record_reconciliation_event(
                "gateway_status_mismatch",
                data=gateway_data,
                order=order,
                payment=candidate,
                gateway_order_id=gateway_order_id,
                gross_amount=amount,
            )
            db.session.commit()
            raise RuntimeError("Respons gateway tidak sesuai dengan Payment")
        transaction_id = gateway_data.get("transaction_id")
        if (
            candidate.transaction_id
            and transaction_id
            and candidate.transaction_id != transaction_id
        ):
            _record_reconciliation_event(
                "gateway_transaction_id_mismatch",
                data=gateway_data,
                order=order,
                payment=candidate,
                gateway_order_id=gateway_order_id,
                details={
                    "expected_transaction_id": candidate.transaction_id,
                },
            )
            db.session.commit()
            raise RuntimeError("Transaction ID gateway tidak sesuai")

        locked_order = (
            Order.query
            .filter_by(id=candidate.order_id)
            .with_for_update()
            .first()
        )
        payment = (
            Payment.query
            .filter_by(id=candidate.id)
            .with_for_update()
            .first()
        )
        if not locked_order or not payment:
            raise RuntimeError("Order atau Payment tidak ditemukan")
        try:
            recognized, tickets, became_paid = _apply_gateway_status(
                locked_order,
                payment,
                gateway_data,
            )
            if not recognized:
                _record_reconciliation_event(
                    "unsupported_gateway_status",
                    data=gateway_data,
                    order=locked_order,
                    payment=payment,
                    gross_amount=amount,
                )
                db.session.commit()
                raise RuntimeError("Status gateway tidak didukung")
            db.session.commit()
        except Exception:
            db.session.rollback()
            raise

        if became_paid:
            safe_notify(notify_payment_success, locked_order, payment)
        if tickets:
            safe_notify(notify_tickets_issued, locked_order, tickets)
        return {
            "transaction_status": gateway_data.get("transaction_status"),
            "payment": payment,
        }

# =========================================================
# GET ALL PAYMENTS - SUPER ADMIN
# =========================================================

@jwt_required()
def get_payments():
    user, error_response = get_authenticated_user()

    if error_response:
        return error_response

    current_app.logger.warning(
        "DEBUG PAYMENT ACCESS | user_id=%s | role=%r | role_id=%r",
        user.id,
        getattr(user, "role", None),
        getattr(user, "role_id", None),
    )

    if not is_super_admin(user):
        return jsonify({
            "status": "error",
            "message": "Akses khusus Super Admin"
        }), 403

    try:
        page = request.args.get("page", default=1, type=int)
        per_page = request.args.get(
            "per_page",
            default=20,
            type=int
        )

        if page is None or per_page is None:
            return jsonify({
                "status": "error",
                "message": "Parameter pagination tidak valid"
            }), 400

        if page < 1 or per_page < 1:
            return jsonify({
                "status": "error",
                "message": "Page dan per_page harus lebih dari 0"
            }), 400

        per_page = min(per_page, 100)

        status = request.args.get(
            "status", ""
        ).strip().lower()

        keyword = request.args.get(
            "search", ""
        ).strip()

        valid_statuses = {
            "pending",
            "success",
            "failed",
            "expired"
        }

        query = Payment.query

        if status:
            if status not in valid_statuses:
                return jsonify({
                    "status": "error",
                    "message": "Filter status tidak valid"
                }), 400

            query = query.filter(
                Payment.status == status
            )

        if keyword:
            pattern = f"%{keyword}%"

            query = query.outerjoin(
                Order,
                Payment.order_id == Order.id
            )

            query = query.outerjoin(
                User,
                Order.user_id == User.id
            )

            query = query.filter(
                or_(
                    cast(Payment.id, String).ilike(pattern),
                    cast(Payment.order_id, String).ilike(pattern),
                    Payment.transaction_id.ilike(pattern),
                    Payment.provider.ilike(pattern),
                    Order.order_number.ilike(pattern),
                    User.full_name.ilike(pattern),
                    User.email.ilike(pattern)
                )
            )

        total = query.count()

        payments = (
            query
            .order_by(
                Payment.created_at.desc(),
                Payment.id.desc()
            )
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )

        payment_data = []

        for payment in payments:
            item = payment.to_dict()
            order = payment.order

            item["order"] = None
            item["user"] = None

            if order:
                item["order"] = {
                    "id": order.id,
                    "order_number": order.order_number,
                    "status": order.status,
                    "total": (
                        float(order.total)
                        if order.total is not None
                        else 0
                    )
                }

                customer = order.user

                if customer:
                    item["user"] = {
                        "id": customer.id,
                        "full_name": getattr(
                            customer,
                            "full_name",
                            None
                        ),
                        "email": getattr(
                            customer,
                            "email",
                            None
                        )
                    }

                # Jangan kirim raw_response ke daftar admin.
                # Isinya dapat memuat data internal gateway.
                item.pop("raw_response", None)

            payment_data.append(item)

        return jsonify({
            "status": "success",
            "message": "Data pembayaran berhasil diambil",
            "data": {
                "payments": payment_data,
                "pagination": {
                    "page": page,
                    "per_page": per_page,
                    "total": total,
                    "total_pages": (
                        (total + per_page - 1) // per_page
                    )
                }
            }
        }), 200

    except Exception:
        current_app.logger.exception(
            "Gagal mengambil daftar pembayaran"
        )

        return jsonify({
            "status": "error",
            "message": "Gagal mengambil daftar pembayaran"
        }), 500


# =========================================================
# PAYMENT SUMMARY - SUPER ADMIN
# =========================================================

@jwt_required()
def get_payment_summary():
    user, error_response = get_authenticated_user()

    if error_response:
        return error_response

    if not is_super_admin(user):
        return jsonify({
            "status": "error",
            "message": "Akses khusus Super Admin"
        }), 403

    try:
        total = Payment.query.count()

        pending = Payment.query.filter_by(
            status="pending"
        ).count()

        success = Payment.query.filter_by(
            status="success"
        ).count()

        failed = Payment.query.filter_by(
            status="failed"
        ).count()

        expired = Payment.query.filter_by(
            status="expired"
        ).count()

        from sqlalchemy import func

        revenue = (
            db.session.query(
                func.coalesce(
                    func.sum(Payment.amount), 0
                )
            )
            .filter(
                Payment.status == "success"
            )
            .scalar()
        )

        return jsonify({
            "status": "success",
            "message": "Ringkasan pembayaran berhasil diambil",
            "data": {
                "total_payments": total,
                "pending": pending,
                "success": success,
                "failed": failed,
                "expired": expired,
                "total_revenue": float(revenue or 0)
            }
        }), 200

    except Exception:
        current_app.logger.exception(
            "Gagal mengambil ringkasan pembayaran"
        )

        return jsonify({
            "status": "error",
            "message": "Gagal mengambil ringkasan pembayaran"
        }), 500


# =========================================================
# CREATE PAYMENT
# =========================================================

@jwt_required()
def create_payment():
    identity = get_jwt_identity()

    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return jsonify({
            "status": "error",
            "message": "User ID pada token tidak valid"
        }), 401

    data = request.get_json(silent=True) or {}
    order_id = data.get("order_id")

    if not order_id:
        return jsonify({
            "status": "error",
            "message": "Order ID wajib diisi"
        }), 400

    try:
        order_id = int(order_id)
    except (TypeError, ValueError):
        return jsonify({
            "status": "error",
            "message": "Order ID tidak valid"
        }), 400

    try:
        expire_pending_orders(order_id=order_id, user_id=user_id)
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Gagal memeriksa expiration sebelum membuat pembayaran"
        )
        return jsonify({
            "status": "error",
            "message": "Gagal memeriksa status order",
        }), 500

    order = (
        Order.query
        .filter_by(id=order_id)
        .with_for_update()
        .first()
    )

    if not order:
        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    if int(order.user_id) != user_id:
        return jsonify({
            "status": "error",
            "message": "Anda tidak memiliki order ini"
        }), 403

    payment_history = (
        Payment.query
        .filter_by(order_id=order.id, provider="midtrans")
        .order_by(Payment.id.asc())
        .with_for_update()
        .all()
    )
    existing_payment = next(
        (payment for payment in reversed(payment_history)
         if payment.status == "pending"),
        None,
    )
    internal_payment = (
        Payment.query
        .filter_by(
            order_id=order.id,
            provider="internal",
            status="success",
        )
        .order_by(Payment.id.desc())
        .first()
    )

    if existing_payment:
        if order.status != "pending":
            return jsonify({
                "status": "error",
                "message": "Order sudah ditutup sementara sesi gateway masih tercatat",
                "order_status": order.status,
            }), 409
        if existing_payment.amount != order.total:
            return jsonify({
                "status": "error",
                "message": "Nominal sesi pembayaran tidak sesuai total order",
            }), 409
        if not payment_has_complete_reservations(order, existing_payment):
            return jsonify({
                "status": "error",
                "message": "Reservasi sesi pembayaran tidak lengkap; perlu rekonsiliasi",
            }), 409

        response = existing_payment.raw_response or {}
        session_state = response.get("session_state")
        redirect_url = _payment_redirect_url(response)
        if order.expired_at and order.expired_at < datetime.utcnow():
            return jsonify({
                "status": "pending",
                "message": (
                    "Status sesi pembayaran sedang diverifikasi. "
                    "Reservasi tetap ditahan sampai status gateway diketahui."
                ),
                "data": {"payment": existing_payment.to_dict()},
            }), 202
        if redirect_url:
            return jsonify({
                "status": "success",
                "message": "Payment untuk order ini sudah dibuat",
                "data": {
                    "payment": existing_payment.to_dict(),
                    "snap_token": response.get("token"),
                    "redirect_url": redirect_url,
                },
            }), 200
        if session_state in ("creating", "unknown", "gateway_pending"):
            return jsonify({
                "status": "pending",
                "message": (
                    "Status sesi pembayaran sedang diverifikasi. "
                    "Reservasi tetap ditahan sampai status gateway diketahui."
                ),
                "data": {"payment": existing_payment.to_dict()},
            }), 202
        return jsonify({
            "status": "pending",
            "message": "Sesi gateway belum tersimpan dan sedang direkonsiliasi",
            "data": {"payment": existing_payment.to_dict()},
        }), 202

    if (
        order.status == "paid"
        and internal_payment
        and internal_payment.paid_at is not None
        and order.total == 0
    ):
        return jsonify({
            "status": "success",
            "message": "Order gratis sudah dikonfirmasi",
            "data": {
                "payment": internal_payment.to_dict(),
                "snap_token": None,
                "redirect_url": None,
                "free_order": True,
            },
        }), 200

    if any(
        payment.status == "success" or payment.paid_at is not None
        for payment in payment_history
    ):
        return jsonify({
            "status": "error",
            "message": "Order sudah memiliki pembayaran berhasil",
            "order_status": order.status,
        }), 409

    retryable_terminal = (
        order.status == "cancelled"
        and bool(payment_history)
        and payment_history[-1].status in ("failed", "expired")
    )
    if order.status != "pending" and not retryable_terminal:
        return jsonify({
            "status": "error",
            "message": "Order tidak dapat dibayar",
            "order_status": order.status,
        }), 400
    if (
        not retryable_terminal
        and order.expired_at
        and order.expired_at < datetime.utcnow()
    ):
        order.status = "expired"
        db.session.commit()
        return jsonify({
            "status": "error",
            "message": "Order sudah kedaluwarsa",
            "order_status": "expired",
        }), 409
    user = order.user
    if not user:
        return jsonify({
            "status": "error",
            "message": "User pemilik order tidak ditemukan",
        }), 404

    if not order.legacy_pricing:
        try:
            recalculate_order_total(order)
            db.session.flush()
        except ValueError as error:
            db.session.rollback()
            return jsonify({
                "status": "error",
                "message": str(error),
            }), 409
        except Exception:
            db.session.rollback()
            current_app.logger.exception(
                "Gagal menghitung ulang total order sebelum pembayaran"
            )
            return jsonify({
                "status": "error",
                "message": "Gagal memvalidasi total order",
            }), 500

    if order.total is None or order.total < 0:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": "Total order tidak valid",
        }), 400
    if Decimal(str(order.total)) != Decimal(str(order.total)).to_integral_value():
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": (
                "Nominal order lama memiliki pecahan rupiah dan tidak dapat "
                "dikirim ke Midtrans tanpa rekonsiliasi"
            ),
        }), 409

    if order.total == 0:
        payment = Payment(
            order_id=order.id,
            provider="internal",
            status="success",
            amount=Decimal("0"),
            transaction_id=f"FREE-{order.id}",
            paid_at=datetime.utcnow(),
        )
        try:
            if retryable_terminal:
                order.expired_at = datetime.utcnow() + timedelta(minutes=15)
            for previous_payment in payment_history:
                if previous_payment.status in ("failed", "expired"):
                    release_payment_reservations(order.id, previous_payment.id)
            db.session.add(payment)
            db.session.flush()
            reserve_payment_inventory(order, payment)
            valid, reason = confirm_payment_reservations(order, payment)
            if not valid:
                raise ValueError(f"Order gratis tidak dapat dikonfirmasi: {reason}")
            order.status = "paid"
            owner_name = (
                getattr(user, "full_name", None)
                or getattr(user, "name", None)
            )
            generated_tickets = generate_tickets_for_order(order, owner_name)
            db.session.commit()
        except ValueError as error:
            db.session.rollback()
            return jsonify({
                "status": "error",
                "message": str(error),
            }), 409
        except Exception:
            db.session.rollback()
            current_app.logger.exception("Gagal menyelesaikan order gratis")
            return jsonify({
                "status": "error",
                "message": "Gagal menyelesaikan order gratis",
            }), 500

        safe_notify(notify_payment_success, order, payment)
        if generated_tickets:
            safe_notify(notify_tickets_issued, order, generated_tickets)
        return jsonify({
            "status": "success",
            "message": "Order gratis berhasil dikonfirmasi",
            "data": {
                "payment": payment.to_dict(),
                "snap_token": None,
                "redirect_url": None,
                "free_order": True,
            },
        }), 201

    customer = {
        "first_name": (
            getattr(user, "full_name", None)
            or getattr(user, "name", None)
            or "Customer"
        ),
        "last_name": "",
        "email": getattr(user, "email", None),
        "phone": getattr(user, "phone", None),
    }

    payment_started_at = datetime.utcnow()
    payment_expires_at = (
        payment_started_at + timedelta(minutes=15)
        if retryable_terminal or order.expired_at is None
        else order.expired_at
    )
    expiry_minutes = int(
        (payment_expires_at - payment_started_at).total_seconds() // 60
    )
    if expiry_minutes < 1:
        return jsonify({
            "status": "error",
            "message": (
                "Sisa waktu order kurang dari satu menit; "
                "buat order baru sebelum memulai pembayaran"
            ),
            "order_status": order.status,
        }), 409
    payment_expiry = {
        "start_time": datetime.now(
            timezone(timedelta(hours=7))
        ).strftime("%Y-%m-%d %H:%M:%S %z"),
        "unit": "minute",
        "duration": expiry_minutes,
    }

    payment = Payment(
        order_id=order.id,
        provider="midtrans",
        status="pending",
        amount=order.total,
    )
    try:
        for previous_payment in payment_history:
            if previous_payment.status in ("failed", "expired"):
                release_payment_reservations(order.id, previous_payment.id)

        db.session.add(payment)
        db.session.flush()
        payment.gateway_order_id = f"GS-{payment.id}"
        payment.raw_response = {"session_state": "creating"}
        order.status = "pending"
        order.expired_at = payment_expires_at
        reserve_payment_inventory(order, payment)
        db.session.commit()
    except ValueError as error:
        db.session.rollback()
        return jsonify({
            "status": "error",
            "message": str(error),
        }), 409
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Gagal menyimpan Payment dan reservasi sebelum request Midtrans"
        )
        return jsonify({
            "status": "error",
            "message": "Gagal menyiapkan sesi pembayaran",
        }), 500

    try:
        transaction = create_snap_transaction(
            order_id=payment.gateway_order_id,
            gross_amount=order.total,
            customer=customer,
            expiry=payment_expiry,
        )
        redirect_url = _payment_redirect_url(transaction)
        if not redirect_url:
            raise RuntimeError("Midtrans tidak mengembalikan redirect URL")
        transaction = {
            **transaction,
            "redirect_url": redirect_url,
        }
    except Exception as error:
        try:
            durable_payment = db.session.get(Payment, payment.id)
            if durable_payment:
                _merge_payment_response(durable_payment, "session_state", "unknown")
                _merge_payment_response(
                    durable_payment,
                    "session_error_type",
                    type(error).__name__,
                )
                db.session.commit()
        except Exception:
            db.session.rollback()
            current_app.logger.exception(
                "Gagal menyimpan status hasil request Midtrans yang tidak diketahui"
            )
        current_app.logger.warning(
            "Hasil pembuatan sesi Midtrans tidak diketahui untuk payment %s (%s)",
            payment.id,
            type(error).__name__,
        )
        return jsonify({
            "status": "pending",
            "message": (
                "Hasil pembuatan sesi belum dapat dipastikan. "
                "Reservasi dipertahankan dan sesi akan direkonsiliasi."
            ),
            "data": {"payment": payment.to_dict()},
        }), 202

    try:
        durable_payment = (
            Payment.query
            .filter_by(id=payment.id)
            .with_for_update()
            .first()
        )
        if not durable_payment:
            raise RuntimeError("Payment hilang setelah sesi gateway dibuat")
        existing_response = durable_payment.raw_response
        if not isinstance(existing_response, dict):
            existing_response = {}
        durable_payment.raw_response = {
            **existing_response,
            **transaction,
            "session_state": (
                "settled"
                if durable_payment.status == "success"
                else "ready"
            ),
        }
        db.session.commit()
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Sesi Midtrans dibuat tetapi response gagal disimpan untuk payment %s",
            payment.id,
        )
        return jsonify({
            "status": "pending",
            "message": (
                "Sesi gateway sudah dibuat tetapi belum tersimpan. "
                "Reservasi dipertahankan untuk rekonsiliasi."
            ),
            "data": {"payment": payment.to_dict()},
        }), 202

    return jsonify({
        "status": "success",
        "message": "Payment berhasil dibuat",
        "data": {
            "payment": durable_payment.to_dict(),
            "snap_token": transaction.get("token"),
            "redirect_url": redirect_url,
        },
    }), 201


# =========================================================
# MIDTRANS NOTIFICATION
# =========================================================

def payment_notification():
    data = request.get_json(silent=True)

    if not data:
        return jsonify({
            "status": "error",
            "message": "Notification kosong"
        }), 400

    order_number = data.get("order_id")
    status_code = data.get("status_code")
    gross_amount = data.get("gross_amount")
    signature_key = data.get("signature_key")

    if not all([
        order_number,
        status_code,
        gross_amount,
        signature_key
    ]):
        return jsonify({
            "status": "error",
            "message": "Data notification tidak lengkap"
        }), 400

    server_key = current_app.config.get(
        "MIDTRANS_SERVER_KEY"
    )

    if not server_key:
        return jsonify({
            "status": "error",
            "message": "Midtrans server key belum dikonfigurasi"
        }), 500

    signature_string = (
        str(order_number)
        + str(status_code)
        + str(gross_amount)
        + str(server_key)
    )

    expected_signature = hashlib.sha512(
        signature_string.encode("utf-8")
    ).hexdigest()

    if not hmac.compare_digest(
        expected_signature,
        str(signature_key)
    ):
        return jsonify({
            "status": "error",
            "message": "Signature notification tidak valid"
        }), 403

    try:
        notification_amount = Decimal(str(gross_amount))
    except (InvalidOperation, TypeError, ValueError):
        return jsonify({
            "status": "error",
            "message": "Gross amount tidak valid"
        }), 400

    payment_candidate = (
        Payment.query
        .filter_by(
            gateway_order_id=str(order_number),
            provider="midtrans",
        )
        .first()
    )
    if payment_candidate is None:
        legacy_order = Order.query.filter_by(
            order_number=str(order_number)
        ).first()
        legacy_candidates = []
        if legacy_order:
            legacy_candidates = (
                Payment.query
                .filter_by(
                    order_id=legacy_order.id,
                    provider="midtrans",
                    gateway_order_id=None,
                    amount=notification_amount,
                )
                .order_by(Payment.id.asc())
                .with_for_update()
                .all()
            )
        if len(legacy_candidates) == 1:
            payment_candidate = legacy_candidates[0]
        else:
            try:
                _record_reconciliation_event(
                    (
                        "legacy_callback_ambiguous"
                        if legacy_candidates
                        else "payment_callback_unmatched"
                    ),
                    data=data,
                    order=legacy_order,
                    gateway_order_id=str(order_number),
                    gross_amount=notification_amount,
                    details={
                        "candidate_count": len(legacy_candidates),
                        "status_code": str(status_code),
                    },
                )
                db.session.commit()
            except Exception:
                db.session.rollback()
                current_app.logger.exception(
                    "Gagal menyimpan callback Midtrans yang tidak dapat dicocokkan"
                )
                return jsonify({
                    "status": "error",
                    "message": "Callback belum dapat dicatat untuk rekonsiliasi",
                }), 500
            return jsonify({
                "status": "pending",
                "message": "Callback dicatat untuk rekonsiliasi manual",
            }), 202

    order = (
        Order.query
        .filter_by(id=payment_candidate.order_id)
        .with_for_update()
        .first()
    )
    payment = (
        Payment.query
        .filter_by(id=payment_candidate.id)
        .with_for_update()
        .first()
    )
    if not order or not payment:
        return jsonify({
            "status": "error",
            "message": "Order atau payment tidak ditemukan"
        }), 404

    if notification_amount != Decimal(str(payment.amount)):
        try:
            _record_reconciliation_event(
                "callback_amount_mismatch",
                data=data,
                order=order,
                payment=payment,
                gross_amount=notification_amount,
            )
            db.session.commit()
        except Exception:
            db.session.rollback()
            current_app.logger.exception(
                "Gagal mencatat callback dengan nominal berbeda"
            )
            return jsonify({
                "status": "error",
                "message": "Callback belum dapat dicatat",
            }), 500
        return jsonify({
            "status": "pending",
            "message": "Nominal callback berbeda; pembayaran ditahan untuk rekonsiliasi",
        }), 202

    transaction_id = data.get("transaction_id")
    if (
        payment.transaction_id
        and transaction_id
        and payment.transaction_id != transaction_id
    ):
        try:
            _record_reconciliation_event(
                "callback_transaction_id_mismatch",
                data=data,
                order=order,
                payment=payment,
                gross_amount=notification_amount,
            )
            db.session.commit()
        except Exception:
            db.session.rollback()
            current_app.logger.exception(
                "Gagal mencatat transaction ID callback yang berbeda"
            )
            return jsonify({
                "status": "error",
                "message": "Callback belum dapat dicatat",
            }), 500
        return jsonify({
            "status": "pending",
            "message": "Transaction ID berbeda; callback ditahan untuk rekonsiliasi",
        }), 202

    try:
        recognized, generated_tickets, became_paid = _apply_gateway_status(
            order,
            payment,
            data,
        )
        if not recognized:
            _record_reconciliation_event(
                "unsupported_gateway_status",
                data=data,
                order=order,
                payment=payment,
                gross_amount=notification_amount,
            )
        db.session.commit()
    except Exception:
        db.session.rollback()

        current_app.logger.exception(
            "Gagal memproses notifikasi Midtrans"
        )

        return jsonify({
            "status": "error",
            "message": "Gagal memproses notification payment",
        }), 500

    if became_paid:
        safe_notify(notify_payment_success, order, payment)

    if generated_tickets:
        safe_notify(notify_tickets_issued, order, generated_tickets)

    if not recognized:
        return jsonify({
            "status": "pending",
            "message": "Status callback tidak dikenali; dicatat untuk rekonsiliasi",
        }), 202
    return jsonify({
        "status": "success",
        "message": "Notification berhasil diproses",
    }), 200


# =========================================================
# GET TRANSACTION STATUS
# =========================================================

@jwt_required()
def transaction_status():
    identity = get_jwt_identity()

    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return jsonify({
            "status": "error",
            "message": "User ID pada token tidak valid"
        }), 401

    data = request.get_json(silent=True) or {}

    order_id = (
        data.get("order_id")
        or request.args.get("order_id")
    )

    if not order_id:
        return jsonify({
            "status": "error",
            "message": "Order ID wajib diisi"
        }), 400

    try:
        order_id = int(order_id)
    except (TypeError, ValueError):
        return jsonify({
            "status": "error",
            "message": "Order ID tidak valid"
        }), 400

    order = db.session.get(Order, order_id)

    if not order:
        return jsonify({
            "status": "error",
            "message": "Order tidak ditemukan"
        }), 404

    if int(order.user_id) != user_id:
        return jsonify({
            "status": "error",
            "message": "Anda tidak memiliki order ini"
        }), 403

    payment = (
        Payment.query
        .filter_by(order_id=order.id, provider="midtrans")
        .order_by(Payment.id.desc())
        .first()
    )
    if not payment:
        return jsonify({
            "status": "error",
            "message": "Transaksi Midtrans untuk order ini belum dibuat",
        }), 404

    payment_id = payment.id
    try:
        expire_pending_orders(order_id=order.id, user_id=user_id)
        db.session.expire_all()
        payment = db.session.get(Payment, payment_id)
        if not payment:
            raise RuntimeError("Payment tidak ditemukan")
        result = sync_payment_with_gateway(payment.id)
        db.session.expire_all()
        order = db.session.get(Order, order_id)
        payment = db.session.get(Payment, payment_id)
        if not order or not payment:
            raise RuntimeError("Order atau Payment tidak ditemukan")
    except Exception:
        db.session.rollback()
        db.session.expire_all()
        order = db.session.get(Order, order_id)
        payment = db.session.get(Payment, payment_id)
        current_app.logger.exception(
            "Gagal menyinkronkan status transaksi Midtrans"
        )
        return jsonify({
            "status": "pending",
            "message": (
                "Status transaksi belum dapat dipastikan dari Midtrans."
            ),
            "data": {
                "order_status": order.status if order else "unknown",
                "payment_status": payment.status if payment else "unknown",
            },
        }), 503

    return jsonify({
        "status": "success",
        "data": {
            "order": order.to_dict(),
            "payment": {
                "id": payment.id,
                "status": payment.status,
                "amount": float(payment.amount),
                "transaction_id": payment.transaction_id,
                "payment_method": payment.payment_method,
                "paid_at": (
                    payment.paid_at.isoformat()
                    if payment.paid_at
                    else None
                ),
            },
            "midtrans": {
                "transaction_status": result.get("transaction_status"),
                "fraud_status": result.get("fraud_status"),
            },
        }
    }), 200


@jwt_required()
def reconcile_pending_payments():
    if get_jwt().get("role") not in ("super_admin", "superadmin"):
        return jsonify({
            "status": "error",
            "message": "Hanya Super Admin yang dapat menjalankan rekonsiliasi",
        }), 403

    try:
        expired_orders = expire_pending_orders()
    except Exception:
        db.session.rollback()
        current_app.logger.exception(
            "Gagal meng-expire order sebelum rekonsiliasi pembayaran"
        )
        return jsonify({
            "status": "error",
            "message": "Gagal memeriksa order kedaluwarsa",
        }), 500

    now = datetime.utcnow()
    payments = (
        Payment.query
        .filter(
            Payment.provider == "midtrans",
            Payment.status.in_(("pending", "expired")),
        )
        .order_by(Payment.created_at.asc(), Payment.id.asc())
        .limit(200)
        .all()
    )
    results = {
        "expired_orders": expired_orders,
        "checked": 0,
        "updated": 0,
        "pending": 0,
        "unresolved": 0,
    }

    for candidate in payments:
        raw_response = candidate.raw_response or {}
        locally_expired = (
            candidate.status == "expired"
            and isinstance(raw_response, dict)
            and raw_response.get("local_expiration") is True
        )
        if candidate.status != "pending" and not locally_expired:
            continue
        state = raw_response.get("session_state") if isinstance(raw_response, dict) else None
        is_expired_locally = bool(
            candidate.order
            and candidate.order.expired_at
            and candidate.order.expired_at < now
        )
        is_stale = bool(
            candidate.created_at
            and candidate.created_at < now - timedelta(seconds=60)
        )
        if state not in ("creating", "unknown", "gateway_pending") and not (
            is_stale or is_expired_locally
        ):
            continue

        results["checked"] += 1
        gateway_order_id = (
            candidate.gateway_order_id
            or candidate.order.order_number
        )
        try:
            gateway_data = get_transaction_status(gateway_order_id)
        except Exception as error:
            try:
                _record_reconciliation_event(
                    "gateway_status_unknown",
                    order=candidate.order,
                    payment=candidate,
                    gateway_order_id=gateway_order_id,
                    details={"exception_type": type(error).__name__},
                )
                db.session.commit()
            except Exception:
                db.session.rollback()
                current_app.logger.exception(
                    "Gagal mencatat status gateway yang tidak diketahui"
                )
            results["unresolved"] += 1
            continue

        if not isinstance(gateway_data, dict):
            _record_reconciliation_event(
                "gateway_status_invalid",
                order=candidate.order,
                payment=candidate,
                gateway_order_id=gateway_order_id,
            )
            db.session.commit()
            results["unresolved"] += 1
            continue

        expected_amount = Decimal(str(candidate.amount))
        try:
            actual_amount = Decimal(str(gateway_data.get("gross_amount")))
        except (InvalidOperation, TypeError, ValueError):
            actual_amount = None

        if (
            gateway_data.get("order_id") != gateway_order_id
            or actual_amount != expected_amount
        ):
            _record_reconciliation_event(
                "gateway_status_mismatch",
                data=gateway_data,
                order=candidate.order,
                payment=candidate,
                gateway_order_id=gateway_order_id,
                gross_amount=actual_amount,
            )
            db.session.commit()
            results["unresolved"] += 1
            continue

        order = (
            Order.query
            .filter_by(id=candidate.order_id)
            .with_for_update()
            .first()
        )
        payment = (
            Payment.query
            .filter_by(id=candidate.id)
            .with_for_update()
            .first()
        )
        payment_locally_expired = bool(
            payment
            and payment.status == "expired"
            and isinstance(payment.raw_response, dict)
            and payment.raw_response.get("local_expiration") is True
        )
        if not order or not payment or (
            payment.status != "pending" and not payment_locally_expired
        ):
            db.session.rollback()
            continue

        try:
            recognized, generated_tickets, became_paid = _apply_gateway_status(
                order,
                payment,
                gateway_data,
            )
            if not recognized:
                _record_reconciliation_event(
                    "unsupported_gateway_status",
                    data=gateway_data,
                    order=order,
                    payment=payment,
                    gross_amount=actual_amount,
                )
                results["unresolved"] += 1
            else:
                _record_reconciliation_event(
                    "gateway_status_reconciled",
                    data=gateway_data,
                    order=order,
                    payment=payment,
                    gross_amount=actual_amount,
                )
                results["updated"] += 1
                if gateway_data.get("transaction_status") == "pending":
                    results["pending"] += 1
            db.session.commit()
        except Exception:
            db.session.rollback()
            current_app.logger.exception(
                "Gagal menerapkan hasil rekonsiliasi payment %s",
                candidate.id,
            )
            results["unresolved"] += 1
            continue

        if became_paid:
            safe_notify(notify_payment_success, order, payment)
        if generated_tickets:
            safe_notify(notify_tickets_issued, order, generated_tickets)

    return jsonify({
        "status": "success",
        "message": "Rekonsiliasi pembayaran selesai",
        "data": results,
    }), 200


@jwt_required()
def get_payment_reconciliation_events():
    if get_jwt().get("role") not in ("super_admin", "superadmin"):
        return jsonify({
            "status": "error",
            "message": "Hanya Super Admin yang dapat melihat rekonsiliasi",
        }), 403

    events = (
        PaymentReconciliationEvent.query
        .order_by(PaymentReconciliationEvent.id.desc())
        .limit(100)
        .all()
    )
    return jsonify({
        "status": "success",
        "data": [event.to_dict() for event in events],
    }), 200


# =========================================================
# MAP PAYMENT METHOD
# =========================================================

def map_payment_method(payment_type):
    mapping = {
        "bank_transfer": "va",
        "echannel": "va",
        "cstore": "cash",
        "credit_card": "credit_card",
        "gopay": "ewallet",
        "shopeepay": "ewallet",
        "qris": "qris",
        "dana": "dana",
        "ovo": "ovo",
        "kredivo": "kredivo",
        "akulaku": "akulaku",
    }

    return mapping.get(payment_type)
