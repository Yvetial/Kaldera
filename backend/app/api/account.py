"""Akun pendaki dan sinkronisasi riwayat pendakian.

Akun ini hanya menyimpan catatan perjalanan milik pendaki (jejak GPS, statistik
sesi, tautan rencana). Tidak ada akses ke data MAGMA/PVMBG maupun hak pengelola.
"""

from __future__ import annotations

import logging

from flask import Blueprint, current_app, g, jsonify, request
from sqlalchemy.exc import IntegrityError

from ..extensions import db, limiter
from ..models import HikerAccount, HikeRecord
from ..security.auth import (
    hash_password,
    issue_hiker_token,
    require_hiker,
    verify_password,
)
from ..models import HikerAccount, HikeRecord, Mountain, Trail
from ..security.validators import HikeRecordInput, LoginRequest, RegisterRequest, validate
from ..utils import as_utc, error, iso, utcnow

log = logging.getLogger(__name__)
bp = Blueprint("account", __name__)

TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60
MAX_RECORDS_PER_ACCOUNT = 500


def account_public(account: HikerAccount) -> dict:
    return {
        "id": account.id,
        "email": account.email,
        "display_name": account.display_name,
        "created_at": iso(account.created_at),
    }


def record_public(record: HikeRecord) -> dict:
    return {
        "id": record.id,
        "client_record_id": record.client_record_id,
        "plan_token": record.plan_token,
        "trail_id": record.trail_id,
        "mountain_name": record.mountain_name,
        "trail_name": record.trail_name,
        "started_at": iso(record.started_at),
        "ended_at": iso(record.ended_at),
        "track": record.track or [],
        "stats": record.stats or {},
        "created_at": iso(record.created_at),
        "updated_at": iso(record.updated_at),
    }


def _find_by_email(email: str) -> HikerAccount | None:
    return HikerAccount.query.filter(
        db.func.lower(HikerAccount.email) == email.strip().lower()
    ).first()


@bp.post("/api/account/register")
@limiter.limit("10 per hour")
def register():
    model, failure = validate(RegisterRequest)
    if failure:
        return failure
    if _find_by_email(model.email) is not None:
        return error("Email sudah terdaftar. Silakan masuk.", 409)

    account = HikerAccount(
        email=model.email,
        password_hash=hash_password(model.password),
        display_name=model.display_name or model.email.split("@")[0],
    )
    db.session.add(account)
    try:
        db.session.commit()
    except IntegrityError:
        # Dua pendaftaran bersamaan: yang kalah balapan diberi jawaban tegas.
        db.session.rollback()
        return error("Email sudah terdaftar. Silakan masuk.", 409)

    return (
        jsonify(
            {
                "data": {
                    "token": issue_hiker_token(account),
                    "expires_in": TOKEN_TTL_SECONDS,
                    "account": account_public(account),
                }
            }
        ),
        201,
    )


@bp.post("/api/account/login")
@limiter.limit(lambda: current_app.config.get("RATE_LIMIT_LOGIN", "10 per hour"))
def login():
    model, failure = validate(LoginRequest)
    if failure:
        return failure

    account = _find_by_email(model.email)
    if account is None or not verify_password(account, model.password):
        log.warning("Login pendaki gagal ip=%s", request.remote_addr)
        return error("Email atau kata sandi salah.", 401)

    return jsonify(
        {
            "data": {
                "token": issue_hiker_token(account),
                "expires_in": TOKEN_TTL_SECONDS,
                "account": account_public(account),
            }
        }
    )


@bp.get("/api/account/me")
@require_hiker
def me():
    return jsonify({"data": account_public(g.hiker)})

@bp.get("/api/account/hikes")
@require_hiker
def list_hikes():
    records = (
        HikeRecord.query.filter_by(account_id=g.hiker.id)
        .order_by(HikeRecord.started_at.desc(), HikeRecord.id.desc())
        .limit(100)
        .all()
    )
    return jsonify({"data": [record_public(item) for item in records]})


def _owned_record(record_id: int) -> HikeRecord | None:
    """Ambil catatan hanya jika milik akun yang sedang masuk."""
    record = db.session.get(HikeRecord, record_id)
    if record is None or record.account_id != g.hiker.id:
        return None
    return record


@bp.post("/api/account/hikes")
@require_hiker
def upsert_hike():
    """Simpan/segarkan satu sesi pendakian secara idempoten.

    Kunci idempotensi adalah `(account_id, client_record_id)`; mengunggah ulang
    catatan yang sama setelah offline akan memperbarui, bukan menduplikasi.
    """
    model, failure = validate(HikeRecordInput)
    if failure:
        return failure

    record = HikeRecord.query.filter_by(
        account_id=g.hiker.id, client_record_id=model.client_record_id
    ).first()
    created = record is None
    if created:
        if HikeRecord.query.filter_by(account_id=g.hiker.id).count() >= MAX_RECORDS_PER_ACCOUNT:
            return error("Batas jumlah catatan pendakian tercapai.", 409)
        record = HikeRecord(account_id=g.hiker.id, client_record_id=model.client_record_id)
        db.session.add(record)
        try:
            # Cek balapan di sini: dua unggahan bersamaan tidak boleh jadi 500.
            db.session.flush()
        except IntegrityError:
            db.session.rollback()
            record = HikeRecord.query.filter_by(
                account_id=g.hiker.id, client_record_id=model.client_record_id
            ).first()
            if record is None:
                raise
            created = False

    # Nama gunung/jalur dilengkapi server: pendaki bisa menyimpan tanpa pernah
    # mengunduh paket offline, sedangkan ringkasan summit membutuhkan namanya.
    trail = db.session.get(Trail, model.trail_id) if model.trail_id else None
    mountain = db.session.get(Mountain, trail.mountain_id) if trail else None
    record.plan_token = model.plan_token
    record.trail_id = model.trail_id
    record.mountain_name = model.mountain_name or (mountain.name if mountain else None)
    record.trail_name = model.trail_name or (trail.name if trail else None)
    record.started_at = as_utc(model.started_at)
    record.ended_at = as_utc(model.ended_at)
    record.track = [point.model_dump() for point in model.track]
    record.stats = model.stats
    record.updated_at = utcnow()
    db.session.commit()

    return jsonify({"data": record_public(record)}), (201 if created else 200)


@bp.get("/api/account/hikes/<int:record_id>")
@require_hiker
def get_hike(record_id: int):
    record = _owned_record(record_id)
    if record is None:
        return error("Catatan pendakian tidak ditemukan.", 404)
    return jsonify({"data": record_public(record)})


@bp.delete("/api/account/hikes/<int:record_id>")
@require_hiker
def delete_hike(record_id: int):
    record = _owned_record(record_id)
    if record is None:
        return error("Catatan pendakian tidak ditemukan.", 404)
    db.session.delete(record)
    db.session.commit()
    return jsonify({"data": {"deleted": record_id}})
