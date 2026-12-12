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
from ..models import HikerAccount, HikePlan, ManagerUser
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

# --- Akun pendaki -----------------------------------------------------------
# Token pendaki terpisah dari token pengelola: salt berbeda sehingga token
# salah domain tidak pernah lolos, meskipun `SECRET_KEY` sama.

HIKER_TOKEN_SALT = "kaldera-hiker-session"
HIKER_TOKEN_MAX_AGE = 30 * 24 * 60 * 60  # 30 hari


def _hiker_serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(
        current_app.config["SECRET_KEY"], salt=HIKER_TOKEN_SALT
    )


def issue_hiker_token(account: HikerAccount) -> str:
    return _hiker_serializer().dumps({"uid": account.id, "scope": "hiker"})


def _hiker_from_request() -> HikerAccount | None:
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    token = header[7:].strip()
    try:
        payload = _hiker_serializer().loads(token, max_age=HIKER_TOKEN_MAX_AGE)
    except (BadSignature, SignatureExpired):
        return None
    if not isinstance(payload, dict) or payload.get("scope") != "hiker":
        return None
    uid = payload.get("uid")
    if not isinstance(uid, int):
        return None
    return db.session.get(HikerAccount, uid)


def require_hiker(view):
    @wraps(view)
    def wrapper(*args, **kwargs):
        account = _hiker_from_request()
        if account is None:
            return error("Masuk ke akun pendaki diperlukan.", 401)
        g.hiker = account
        return view(*args, **kwargs)

    return wrapper
