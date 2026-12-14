from flask import request, jsonify
from datetime import date
from sqlalchemy import func

from app.extensions import db
from app.models.voucher import Voucher
from app.models.event import Event
from app.models.order_voucher import OrderVoucher
from app.models.voucher_claim import VoucherClaim
from app.utils.auth import get_current_role, get_current_user_id


VALID_STATUSES = {"draft", "active", "inactive"}


def _can_manage_event(event_id):
    if get_current_role() in ("super_admin", "superadmin"):
        return True
    if get_current_role() != "event_manager" or event_id is None:
        return False
    return Event.query.filter_by(
        id=event_id,
        created_by=get_current_user_id(),
    ).first() is not None


def _can_manage_voucher(voucher):
    return _can_manage_event(voucher.event_id)


def _serialize_error(message, status):
    return jsonify({"status": "error", "message": message}), status


# ==========================
# CREATE
# ==========================

def create_voucher():

    data = request.get_json()

    if not data:
        return jsonify({
            "status": "error",
            "message": "Data wajib diisi"
        }), 400

    event_id = data.get("event_id")
    code = data.get("code")
    voucher_type = data.get("type")
    discount = data.get("discount")
    min_transaction = data.get("min_transaction", 0)
    max_discount = data.get("max_discount")
    quota = data.get("quota")
    start_date = data.get("start_date")
    end_date = data.get("end_date")
    status = data.get("status", "draft")
    allow_combination = data.get("allow_combination", True)

    # ==========================
    # VALIDASI FIELD WAJIB
    # ==========================

    if not all([
        isinstance(code, str) and code.strip(),
        voucher_type,
        discount is not None,
        quota is not None,
        start_date,
        end_date
    ]):
        return jsonify({
            "status": "error",
            "message": "Code, type, discount, quota, start_date, dan end_date wajib diisi"
        }), 400

    # ==========================
    # VALIDASI TYPE
    # ==========================

    if not isinstance(voucher_type, str) or voucher_type not in ["percentage", "fixed"]:
        return jsonify({
            "status": "error",
            "message": "Type harus percentage atau fixed"
        }), 400

    # ==========================
    # CEK EVENT
    # ==========================

    if event_id is not None:
        if isinstance(event_id, bool):
            return _serialize_error("Event ID tidak valid", 400)
        try:
            event_id = int(event_id)
        except (TypeError, ValueError, OverflowError):
            return _serialize_error("Event ID tidak valid", 400)

        event = db.session.get(Event, event_id)

        if not event:
            return jsonify({
                "status": "error",
                "message": "Event tidak ditemukan"
            }), 404
        if not _can_manage_event(event_id):
            return _serialize_error("Anda tidak berhak mengelola event ini", 403)
    elif not _can_manage_event(None):
        return _serialize_error(
            "Voucher umum hanya dapat dikelola oleh Super Admin",
            403,
        )

    if not isinstance(status, str) or status not in VALID_STATUSES:
        return _serialize_error("Status voucher tidak valid", 400)
    if not isinstance(allow_combination, bool):
        return _serialize_error("allow_combination harus berupa boolean", 400)

    # ==========================
    # CEK CODE
    # ==========================

    normalized_code = code.strip().upper()
    existing_voucher = Voucher.query.filter_by(
        code=normalized_code
    ).first()

    if existing_voucher:
        return jsonify({
            "status": "error",
            "message": "Code voucher sudah digunakan"
        }), 409

    # ==========================
    # VALIDASI DISCOUNT
    # ==========================

    try:
        discount_value = float(discount)
        quota_value = int(quota)
        min_transaction_value = float(min_transaction)
    except (TypeError, ValueError, OverflowError):
        return _serialize_error(
            "Discount, kuota, atau minimum transaksi tidak valid",
            400,
        )

    if discount_value <= 0:
        return jsonify({
            "status": "error",
            "message": "Discount harus lebih dari 0"
        }), 400

    if voucher_type == "percentage":

        if discount_value > 100:
            return jsonify({
                "status": "error",
                "message": "Discount percentage tidak boleh lebih dari 100"
            }), 400

    # max_discount hanya digunakan percentage
    if voucher_type == "fixed":
        max_discount = None
    elif max_discount is not None:
        try:
            max_discount = float(max_discount)
        except (TypeError, ValueError, OverflowError):
            return _serialize_error("Maksimum diskon tidak valid", 400)
        if max_discount < 0:
            return _serialize_error("Maksimum diskon tidak boleh negatif", 400)

    # ==========================
    # VALIDASI QUOTA
    # ==========================

    if quota_value < 1:
        return jsonify({
            "status": "error",
            "message": "Quota minimal 1"
        }), 400

    # ==========================
    # VALIDASI TANGGAL
    # ==========================

    try:

        parsed_start_date = date.fromisoformat(start_date)
        parsed_end_date = date.fromisoformat(end_date)

    except (TypeError, ValueError):

        return jsonify({
            "status": "error",
            "message": "Format tanggal harus YYYY-MM-DD"
        }), 400

    if parsed_end_date < parsed_start_date:

        return jsonify({
            "status": "error",
            "message": "End date tidak boleh sebelum start date"
        }), 400

    if min_transaction_value < 0:
        return _serialize_error("Minimum transaksi tidak boleh negatif", 400)

    # ==========================
    # CREATE
    # ==========================

    voucher = Voucher(
        event_id=event_id,
        code=normalized_code,
        type=voucher_type,
        discount=discount_value,
        min_transaction=min_transaction_value,
        max_discount=max_discount,
        quota=quota_value,
        status=status,
        allow_combination=allow_combination,
        start_date=parsed_start_date,
        end_date=parsed_end_date
    )

    db.session.add(voucher)
    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Voucher berhasil ditambahkan",
        "data": voucher.to_dict()
    }), 201


# ==========================
# GET ALL
# ==========================

def get_vouchers():

    query = Voucher.query
    if get_current_role() not in ("super_admin", "superadmin"):
        query = query.join(Event, Event.id == Voucher.event_id).filter(
            Event.created_by == get_current_user_id()
        )
    vouchers = query.order_by(
        Voucher.id.desc()
    ).all()

    return jsonify({
        "status": "success",
        "data": [
            voucher.to_dict()
            for voucher in vouchers
        ]
    }), 200


# ==========================
# GET DETAIL
# ==========================

def get_voucher(id):

    voucher = db.session.get(
        Voucher,
        id
    )

    if not voucher:

        return jsonify({
            "status": "error",
            "message": "Voucher tidak ditemukan"
        }), 404
    if not _can_manage_voucher(voucher):
        return _serialize_error("Voucher tidak ditemukan", 404)

    return jsonify({
        "status": "success",
        "data": voucher.to_dict()
    }), 200


# ==========================
# UPDATE
# ==========================

def update_voucher(id):

    voucher = (
        Voucher.query
        .filter_by(id=id)
        .with_for_update()
        .first()
    )

    if not voucher:

        return jsonify({
            "status": "error",
            "message": "Voucher tidak ditemukan"
        }), 404
    if not _can_manage_voucher(voucher):
        return _serialize_error("Voucher tidak ditemukan", 404)

    data = request.get_json()

    if not data:

        return jsonify({
            "status": "error",
            "message": "Data wajib diisi"
        }), 400

    # ==========================
    # EVENT
    # ==========================

    if "event_id" in data:

        event_id = data.get("event_id")

        if event_id is not None:
            if isinstance(event_id, bool):
                return _serialize_error("Event ID tidak valid", 400)
            try:
                event_id = int(event_id)
            except (TypeError, ValueError, OverflowError):
                return _serialize_error("Event ID tidak valid", 400)

            event = db.session.get(
                Event,
                event_id
            )

            if not event:

                return jsonify({
                    "status": "error",
                    "message": "Event tidak ditemukan"
                }), 404
            if not _can_manage_event(event_id):
                return _serialize_error(
                    "Anda tidak berhak mengelola event ini",
                    403,
                )
        elif not _can_manage_event(None):
            return _serialize_error(
                "Voucher umum hanya dapat dikelola oleh Super Admin",
                403,
            )

        voucher.event_id = event_id

    # ==========================
    # CODE
    # ==========================

    if "code" in data:

        code = data.get("code")
        if not isinstance(code, str) or not code.strip():
            return _serialize_error("Code voucher tidak valid", 400)
        code = code.strip().upper()

        existing_voucher = Voucher.query.filter(
            Voucher.code == code,
            Voucher.id != id
        ).first()

        if existing_voucher:

            return jsonify({
                "status": "error",
                "message": "Code voucher sudah digunakan"
            }), 409

        voucher.code = code

    # ==========================
    # TYPE
    # ==========================

    if "type" in data:

        voucher_type = data.get("type")

        if not isinstance(voucher_type, str) or voucher_type not in [
            "percentage",
            "fixed"
        ]:

            return jsonify({
                "status": "error",
                "message": "Type harus percentage atau fixed"
            }), 400

        voucher.type = voucher_type

    # ==========================
    # DISCOUNT
    # ==========================

    if "discount" in data:

        discount = data.get("discount")

        try:
            discount_value = float(discount)
        except (TypeError, ValueError, OverflowError):
            return _serialize_error("Discount tidak valid", 400)
        if discount_value <= 0:

            return jsonify({
                "status": "error",
                "message": "Discount harus lebih dari 0"
            }), 400

        voucher.discount = discount

    # ==========================
    # VALIDASI PERCENTAGE
    # ==========================

    if voucher.type == "percentage":

        if float(voucher.discount) > 100:

            return jsonify({
                "status": "error",
                "message": "Discount percentage tidak boleh lebih dari 100"
            }), 400

    # Kalau fixed, max discount tidak diperlukan
    if voucher.type == "fixed":

        voucher.max_discount = None

    # ==========================
    # MIN TRANSACTION
    # ==========================

    if "min_transaction" in data:

        min_transaction = data.get(
            "min_transaction"
        )

        try:
            min_transaction_value = float(min_transaction)
        except (TypeError, ValueError, OverflowError):
            return _serialize_error("Minimum transaksi tidak valid", 400)
        if min_transaction_value < 0:

            return jsonify({
                "status": "error",
                "message": "Minimum transaction tidak boleh negatif"
            }), 400

        voucher.min_transaction = min_transaction_value

    # ==========================
    # MAX DISCOUNT
    # ==========================

    if "max_discount" in data:

        if voucher.type == "percentage":
            max_discount = data.get("max_discount")
            if max_discount is not None:
                try:
                    max_discount = float(max_discount)
                except (TypeError, ValueError, OverflowError):
                    return _serialize_error("Maksimum diskon tidak valid", 400)
                if max_discount < 0:
                    return _serialize_error("Maksimum diskon tidak boleh negatif", 400)
            voucher.max_discount = max_discount

    # ==========================
    # QUOTA
    # ==========================

    if "quota" in data:

        quota = data.get("quota")

        try:
            quota_value = int(quota)
        except (TypeError, ValueError, OverflowError):
            return _serialize_error("Kuota tidak valid", 400)
        if quota_value < 1:

            return jsonify({
                "status": "error",
                "message": "Quota minimal 1"
            }), 400
        active_claim_count = (
            db.session.query(func.count(VoucherClaim.id))
            .filter(
                VoucherClaim.voucher_id == voucher.id,
                VoucherClaim.status.in_(("reserved", "redeemed", "legacy")),
            )
            .scalar()
        )
        if quota_value < active_claim_count:
            return _serialize_error(
                "Kuota tidak boleh lebih kecil dari klaim aktif",
                409,
            )
        voucher.quota = quota_value

    if "allow_combination" in data:
        allow_combination = data.get("allow_combination")
        if not isinstance(allow_combination, bool):
            return _serialize_error("allow_combination harus berupa boolean", 400)
        voucher.allow_combination = allow_combination

    if "status" in data:
        status = data.get("status")
        if not isinstance(status, str) or status not in VALID_STATUSES:
            return _serialize_error("Status voucher tidak valid", 400)
        voucher.status = status

    # ==========================
    # START DATE
    # ==========================

    if "start_date" in data:

        try:

            voucher.start_date = date.fromisoformat(data.get("start_date"))
        except (TypeError, ValueError):

            return jsonify({
                "status": "error",
                "message": "Format start_date harus YYYY-MM-DD"
            }), 400

    # ==========================
    # END DATE
    # ==========================

    if "end_date" in data:

        try:

            voucher.end_date = date.fromisoformat(data.get("end_date"))
        except (TypeError, ValueError):

            return jsonify({
                "status": "error",
                "message": "Format end_date harus YYYY-MM-DD"
            }), 400

    # ==========================
    # VALIDASI RANGE DATE
    # ==========================

    if voucher.end_date < voucher.start_date:

        return jsonify({
            "status": "error",
            "message": "End date tidak boleh sebelum start date"
        }), 400

    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Voucher berhasil diupdate",
        "data": voucher.to_dict()
    }), 200


def set_voucher_status(id):
    voucher = (
        Voucher.query
        .filter_by(id=id)
        .with_for_update()
        .first()
    )
    if not voucher:
        return _serialize_error("Voucher tidak ditemukan", 404)
    if not _can_manage_voucher(voucher):
        return _serialize_error("Voucher tidak ditemukan", 404)

    data = request.get_json(silent=True) or {}
    status = data.get("status")
    if status not in VALID_STATUSES:
        return _serialize_error("Status voucher tidak valid", 400)

    voucher.status = status
    db.session.commit()
    return jsonify({
        "status": "success",
        "message": "Status voucher berhasil diperbarui",
        "data": voucher.to_dict(),
    }), 200


# ==========================
# DELETE
# ==========================

def delete_voucher(id):

    voucher = db.session.get(
        Voucher,
        id
    )

    if not voucher:

        return jsonify({
            "status": "error",
            "message": "Voucher tidak ditemukan"
        }), 404
    if not _can_manage_voucher(voucher):
        return _serialize_error("Voucher tidak ditemukan", 404)

    has_order_snapshot = OrderVoucher.query.filter_by(
        voucher_id=voucher.id
    ).first() is not None
    has_claim = VoucherClaim.query.filter_by(
        voucher_id=voucher.id
    ).first() is not None
    if has_order_snapshot or has_claim:
        return _serialize_error(
            "Voucher memiliki riwayat; nonaktifkan voucher agar histori tetap utuh",
            409,
        )

    db.session.delete(voucher)
    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Voucher berhasil dihapus"
    }), 200