"""Autentikasi pengelola dan token rencana pendaki.

- Pengelola: kata sandi di-hash (werkzeug), sesi berupa token bertanda tangan
  dengan masa berlaku; semua endpoint /api/manager wajib token ini.
- Pendaki: tautan rencana memakai token acak (bukan akun, tanpa hak admin).
"""

from __future__ import annotations

import secrets
from functools import wraps

from flask import current_app, g, request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db
from ..models import HikePlan, ManagerUser
from ..utils import error

TOKEN_SALT = "kaldera-manager-session"
TOKEN_MAX_AGE = 12 * 60 * 60


def hash_password(password: str) -> str:
    return generate_password_hash(password)


def verify_password(user: ManagerUser, password: str) -> bool:
    return check_password_hash(user.password_hash, password)


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(current_app.config["SECRET_KEY"], salt=TOKEN_SALT)


def issue_token(user: ManagerUser) -> str:
    return _serializer().dumps({"uid": user.id, "role": user.role})


def _user_from_request() -> ManagerUser | None:
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    token = header[7:].strip()
    try:
        payload = _serializer().loads(token, max_age=TOKEN_MAX_AGE)
    except (BadSignature, SignatureExpired):
        return None
    if not isinstance(payload, dict) or not isinstance(payload.get("uid"), int):
        return None
    user = db.session.get(ManagerUser, payload["uid"])
    if user is None or user.role not in {"manager", "admin"}:
        return None
    return user


def require_manager(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        user = _user_from_request()
        if user is None:
            return error("Login pengelola diperlukan.", 401)
        g.manager = user
        return view(*args, **kwargs)

    return wrapper


def new_plan_token() -> str:
    return secrets.token_urlsafe(current_app.config["PLAN_TOKEN_BYTES"])


def get_plan(token: str) -> HikePlan | None:
    if not token:
        return None
    return HikePlan.query.filter_by(token=token).first()
