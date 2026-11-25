from flask import request, jsonify
from flask_jwt_extended import jwt_required, get_jwt_identity

from app.extensions import db, bcrypt
from app.models.user import User
from app.services.storage_service import upload_image

# =========================================================
# GET MY PROFILE
# =========================================================

@jwt_required()
def get_my_profile():
    user_id = get_jwt_identity()
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({
            "status": "error",
            "message": "User tidak ditemukan"
        }), 404

    return jsonify({
        "status": "success",
        "data": user.to_dict()
    }), 200


# =========================================================
# UPDATE MY PROFILE (full_name, email, phone, photo)
# =========================================================

@jwt_required()
def update_my_profile():
    user_id = get_jwt_identity()
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({
            "status": "error",
            "message": "User tidak ditemukan"
        }), 404

    data = request.get_json() or {}

    # --- full_name ---
    if "full_name" in data:
        full_name = (data["full_name"] or "").strip()
        if not full_name:
            return jsonify({
                "status": "error",
                "message": "Nama tidak boleh kosong"
            }), 400
        user.full_name = full_name

    # --- email ---
    if "email" in data and data["email"] != user.email:
        new_email = (data["email"] or "").strip().lower()
        if not new_email:
            return jsonify({
                "status": "error",
                "message": "Email tidak boleh kosong"
            }), 400

        existing = User.query.filter_by(email=new_email).first()
        if existing:
            return jsonify({
                "status": "error",
                "message": "Email sudah digunakan"
            }), 409
        user.email = new_email

    # --- phone ---
    if "phone" in data:
        user.phone = data["phone"]

    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Profile berhasil diperbarui",
        "data": user.to_dict()
    }), 200


# =========================================================
# UPLOAD / UPDATE MY PHOTO
# =========================================================

@jwt_required()
def update_my_photo():
    user_id = get_jwt_identity()
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({
            "status": "error",
            "message": "User tidak ditemukan"
        }), 404

    if "photo" not in request.files:
        return jsonify({
            "status": "error",
            "message": "File photo wajib dikirim (field: photo)"
        }), 400

    file = request.files["photo"]
    if file.filename == "":
        return jsonify({
            "status": "error",
            "message": "Nama file kosong"
        }), 400

    # Simpan foto baru (menggunakan upload_image dari storage_service)
    photo_path = upload_image(file, folder="avatars")

    user.photo = photo_path
    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Foto profil berhasil diperbarui",
        "data": user.to_dict()
    }), 200


# =========================================================
# CHANGE MY PASSWORD
# =========================================================

@jwt_required()
def change_my_password():
    user_id = get_jwt_identity()
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({
            "status": "error",
            "message": "User tidak ditemukan"
        }), 404

    data = request.get_json() or {}
    old_password = data.get("old_password")
    new_password = data.get("new_password")

    if not old_password or not new_password:
        return jsonify({
            "status": "error",
            "message": "Old password dan new password wajib diisi"
        }), 400

    if not bcrypt.check_password_hash(user.password, old_password):
        return jsonify({
            "status": "error",
            "message": "Password lama salah"
        }), 401

    if len(new_password) < 8:
        return jsonify({
            "status": "error",
            "message": "Password baru minimal 8 karakter"
        }), 400

    user.password = bcrypt.generate_password_hash(new_password).decode("utf-8")
    db.session.commit()

    return jsonify({
        "status": "success",
        "message": "Password berhasil diubah"
    }), 200