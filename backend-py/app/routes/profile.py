from flask import Blueprint

from app.controllers.profile_controller import (
    get_my_profile,
    update_my_profile,
    update_my_photo,
    change_my_password,
)

profile_bp = Blueprint("profile", __name__)


@profile_bp.route("/me", methods=["GET"])
def get_me():
    return get_my_profile()


@profile_bp.route("/me", methods=["PUT", "PATCH"])
def update_me():
    return update_my_profile()


@profile_bp.route("/me/photo", methods=["POST"])
def upload_me_photo():
    return update_my_photo()


@profile_bp.route("/me/password", methods=["PUT", "PATCH"])
def change_password():
    return change_my_password()