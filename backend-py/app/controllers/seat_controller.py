from datetime import datetime, timedelta

from flask import request, jsonify
from sqlalchemy.exc import SQLAlchemyError

from app.extensions import db
from app.models.seat import Seat
from app.models.ticket_category import TicketCategory


# =========================================================
# GET ALL
# =========================================================

def get_seats():

    ticket_category_id = request.args.get(
        "ticket_category_id"
    )

    query = Seat.query

    if ticket_category_id:
        query = query.filter_by(
            ticket_category_id=ticket_category_id
        )

    seats = query.order_by(
        Seat.id.asc()
    ).all()

    return jsonify({
        "status": "success",
        "data": [
            seat.to_dict()
            for seat in seats
        ]
    }), 200


# =========================================================
# GET DETAIL
# =========================================================

def get_seat(id):

    seat = db.session.get(
        Seat,
        id
    )

    if not seat:
        return jsonify({
            "status": "error",
            "message": "Seat tidak ditemukan"
        }), 404

    return jsonify({
        "status": "success",
        "data": seat.to_dict()
    }), 200


# =========================================================
# CREATE
# =========================================================

def create_seat():

    data = request.get_json()

    if not data:
        return jsonify({
            "status": "error",
            "message": "Request body wajib diisi"
        }), 400

    ticket_category_id = data.get(
        "ticket_category_id"
    )

    seat_code = data.get(
        "seat_code"
    )

    if not ticket_category_id:
        return jsonify({
            "status": "error",
            "message": "Ticket category ID wajib diisi"
        }), 400

    if not seat_code:
        return jsonify({
            "status": "error",
            "message": "Seat code wajib diisi"
        }), 400

    # Lock the category row so concurrent seat creation cannot exceed stock.
    category = TicketCategory.query.filter_by(
        id=ticket_category_id
    ).with_for_update().first()

    if not category:
        return jsonify({
            "status": "error",
            "message": "Ticket category tidak ditemukan"
        }), 404

    # Cek seat code sudah digunakan
    existing_seat = Seat.query.filter_by(
        ticket_category_id=ticket_category_id,
        seat_code=seat_code
    ).first()

    if existing_seat:
        return jsonify({
            "status": "error",
            "message": "Seat code sudah digunakan"
        }), 409

    current_count = Seat.query.filter_by(
        ticket_category_id=ticket_category_id
    ).count()
    remaining_stock = max(category.stock - current_count, 0)

    if remaining_stock == 0:
        return jsonify({
            "status": "error",
            "message": "Stok kategori sudah penuh",
            "data": {
                "stock": category.stock,
                "current_count": current_count,
                "remaining_stock": 0
            }
        }), 409

    seat = Seat(
        ticket_category_id=ticket_category_id,
        seat_code=seat_code,
        status="available"
    )

    db.session.add(seat)
    try:
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        raise

    return jsonify({
        "status": "success",
        "message": "Seat berhasil ditambahkan",
        "data": seat.to_dict()
    }), 201


# =========================================================
# BULK CREATE
# =========================================================

def create_seats_bulk():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "status": "error",
            "message": "Request body wajib berupa object JSON"
        }), 400

    raw_category_id = data.get("ticket_category_id")

    if (
        isinstance(raw_category_id, bool)
        or not str(raw_category_id or "").isdigit()
        or int(raw_category_id) <= 0
    ):
        return jsonify({
            "status": "error",
            "message": "Ticket category ID tidak valid"
        }), 400

    ticket_category_id = int(raw_category_id)
    seat_codes = data.get("seat_codes")

    if not isinstance(seat_codes, list) or not seat_codes:
        return jsonify({
            "status": "error",
            "message": "Seat codes wajib berupa array yang tidak kosong"
        }), 400

    normalized_codes = []

    for seat_code in seat_codes:
        if not isinstance(seat_code, str):
            return jsonify({
                "status": "error",
                "message": "Setiap seat code harus berupa teks"
            }), 400

        normalized_code = seat_code.strip()

        if not normalized_code or len(normalized_code) > 20:
            return jsonify({
                "status": "error",
                "message": "Seat code wajib diisi dan maksimal 20 karakter"
            }), 400

        normalized_codes.append(normalized_code)

    if len(set(normalized_codes)) != len(normalized_codes):
        return jsonify({
            "status": "error",
            "message": "Request berisi seat code duplikat"
        }), 409

    category = TicketCategory.query.filter_by(
        id=ticket_category_id
    ).with_for_update().first()

    if not category:
        return jsonify({
            "status": "error",
            "message": "Ticket category tidak ditemukan"
        }), 404

    current_count = Seat.query.filter_by(
        ticket_category_id=ticket_category_id
    ).count()
    remaining_stock = max(category.stock - current_count, 0)

    if len(normalized_codes) > remaining_stock:
        return jsonify({
            "status": "error",
            "message": "Jumlah kursi yang diminta melebihi sisa stok kategori",
            "data": {
                "stock": category.stock,
                "current_count": current_count,
                "remaining_stock": remaining_stock
            }
        }), 409

    existing_seats = Seat.query.filter(
        Seat.ticket_category_id == ticket_category_id,
        Seat.seat_code.in_(normalized_codes)
    ).all()

    if existing_seats:
        return jsonify({
            "status": "error",
            "message": "Satu atau lebih seat code sudah digunakan"
        }), 409

    seats = [
        Seat(
            ticket_category_id=ticket_category_id,
            seat_code=seat_code,
            status="available"
        )
        for seat_code in normalized_codes
    ]

    try:
        db.session.add_all(seats)
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        raise

    return jsonify({
        "status": "success",
        "message": f"{len(seats)} kursi berhasil dibuat",
        "data": {
            "ticket_category_id": ticket_category_id,
            "created": len(seats),
            "total_seats": current_count + len(seats),
            "stock": category.stock,
            "remaining_stock": remaining_stock - len(seats)
        }
    }), 201


# =========================================================
# UPDATE
# =========================================================

def update_seat(id):

    seat = db.session.get(
        Seat,
        id
    )

    if not seat:
        return jsonify({
            "status": "error",
            "message": "Seat tidak ditemukan"
        }), 404

    data = request.get_json()

    if not data:
        return jsonify({
            "status": "error",
            "message": "Request body wajib diisi"
        }), 400

    # Jangan sembarangan mengubah seat
    # yang sedang locked / booked

    if seat.status in ["locked", "booked"]:

        return jsonify({
            "status": "error",
            "message": (
                "Seat yang sedang locked atau booked "
                "tidak dapat diedit"
            )
        }), 400

    if "ticket_category_id" in data:

        category = db.session.get(
            TicketCategory,
            data["ticket_category_id"]
        )

        if not category:
            return jsonify({
                "status": "error",
                "message": "Ticket category tidak ditemukan"
            }), 404

        seat.ticket_category_id = (
            data["ticket_category_id"]
        )

    if "seat_code" in data:

        existing_seat = Seat.query.filter(
            Seat.ticket_category_id
            == seat.ticket_category_id,
            Seat.seat_code
            == data["seat_code"],
            Seat.id != seat.id
        ).first()

        if existing_seat:
            return jsonify({
                "status": "error",
                "message": "Seat code sudah digunakan"
            }), 409

        seat.seat_code = data["seat_code"]

    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Seat berhasil diupdate",
        "data": seat.to_dict()
    }), 200


# =========================================================
# DELETE
# =========================================================

def delete_seat(id):

    seat = db.session.get(
        Seat,
        id
    )

    if not seat:
        return jsonify({
            "status": "error",
            "message": "Seat tidak ditemukan"
        }), 404

    if seat.status == "booked":

        return jsonify({
            "status": "error",
            "message": (
                "Seat yang sudah booked "
                "tidak dapat dihapus"
            )
        }), 400

    db.session.delete(seat)
    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Seat berhasil dihapus"
    }), 200


# =========================================================
# LOCK SEAT
# =========================================================

def lock_seat(id):

    seat = db.session.get(
        Seat,
        id
    )

    if not seat:
        return jsonify({
            "status": "error",
            "message": "Seat tidak ditemukan"
        }), 404

    # Ambil user dari JWT
    from flask_jwt_extended import get_jwt_identity

    user_id = get_jwt_identity()

    now = datetime.utcnow()

    # =====================================================
    # CEK LOCK EXPIRED
    # =====================================================

    if (
        seat.status == "locked"
        and seat.locked_at
        and now >= seat.locked_at + timedelta(minutes=10)
    ):

        seat.status = "available"
        seat.locked_by = None
        seat.locked_at = None

        db.session.commit()

    # =====================================================
    # SEAT BOOKED
    # =====================================================

    if seat.status == "booked":

        return jsonify({
            "status": "error",
            "message": "Seat sudah dibooking"
        }), 409

    # =====================================================
    # SEAT LOCKED USER LAIN
    # =====================================================

    if (
        seat.status == "locked"
        and str(seat.locked_by) != str(user_id)
    ):

        return jsonify({
            "status": "error",
            "message": "Seat sedang dipilih user lain"
        }), 409

    # =====================================================
    # LOCK
    # =====================================================

    seat.status = "locked"
    seat.locked_by = user_id
    seat.locked_at = now

    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Seat berhasil dikunci selama 10 menit",
        "data": seat.to_dict()
    }), 200


# =========================================================
# UNLOCK SEAT
# =========================================================

def unlock_seat(id):

    seat = db.session.get(
        Seat,
        id
    )

    if not seat:
        return jsonify({
            "status": "error",
            "message": "Seat tidak ditemukan"
        }), 404

    from flask_jwt_extended import get_jwt_identity

    user_id = get_jwt_identity()

    if seat.status != "locked":

        return jsonify({
            "status": "error",
            "message": "Seat tidak sedang dikunci"
        }), 400

    if str(seat.locked_by) != str(user_id):

        return jsonify({
            "status": "error",
            "message": "Kamu tidak memiliki lock seat ini"
        }), 403

    seat.status = "available"
    seat.locked_by = None
    seat.locked_at = None

    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Seat berhasil dilepas",
        "data": seat.to_dict()
    }), 200