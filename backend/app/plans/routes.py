"""Rencana pendakian, check-in, penutupan, dan SOS (F7/F9, Plan §9)."""

import re
import threading
from datetime import timedelta

from flask import Blueprint, current_app, jsonify
from sqlalchemy.exc import IntegrityError

from ..extensions import db, limiter
from ..models import Checkin, HikePlan, SosEvent, Trail
from ..security.auth import get_plan, new_plan_token
from ..security.validators import CheckinCreate, PlanCreate, SosCreate, validate
from ..utils import as_utc, error, iso, utcnow
from .notify import send_email
from .overdue import deadline

# Batas jumlah check-in yang dikirim pada detail rencana.
MAX_CHECKINS = 200

bp = Blueprint("plans", __name__)

PLAN_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


def _token_ok(token: str) -> bool:
    """Tolak token berbentuk aneh sebelum menyentuh basis data."""
    return bool(token and PLAN_TOKEN_RE.fullmatch(token))

def plan_public(plan: HikePlan) -> dict:
    """Data rencana untuk pemegang token. Kontak tepercaya tidak dibuka."""
    return {
        "token": plan.token,
        "hiker_name": plan.hiker_name,
        "contact_name": plan.contact_name,
        "has_contact_email": bool(plan.contact_email),
        "has_contact_phone": bool(plan.contact_phone),
        "trail": (
            {
                "id": plan.trail.id,
                "name": plan.trail.name,
                "magma_code": plan.trail.mountain.magma_code if plan.trail.mountain else None,
            }
            if plan.trail
            else None
        ),
        "start_at": iso(plan.start_at),
        "expected_down_at": iso(plan.expected_down_at),
        "tolerance_minutes": plan.tolerance_minutes,
        "deadline": iso(deadline(plan)),
        "status": plan.status,
        "last_known": {
            "lat": plan.last_known_lat,
            "lon": plan.last_known_lon,
            "at": iso(plan.last_known_at),
        },
        "created_at": iso(plan.created_at),
        "closed_at": iso(plan.closed_at),
    }


@bp.post("/api/plans")
@limiter.limit(lambda: current_app.config["RATE_LIMIT_PLAN_CREATE"])
def create_plan():
    model, failure = validate(PlanCreate)
    if failure:
        return failure

    trail = db.session.get(Trail, model.trail_id)
    if trail is None:
        return error("Jalur tidak ditemukan.", 404)
    if trail.closed_by_manager:
        return error(
            "Jalur ditutup oleh pengelola. Rencana tidak dapat dibuat.",
            409,
            closed_reason=trail.closed_reason,
            closed_at=iso(trail.closed_at),
        )

    start_at = as_utc(model.start_at)
    expected_down_at = as_utc(model.expected_down_at)
    max_tolerance = current_app.config["PLAN_MAX_TOLERANCE_MINUTES"]
    if model.tolerance_minutes > max_tolerance:
        return error(f"Toleransi maksimal {max_tolerance} menit.", 422)
    if expected_down_at - start_at > timedelta(days=7):
        return error("Rencana maksimal 7 hari.", 422)
    if start_at < utcnow() - timedelta(days=1):
        return error("Waktu mulai tidak boleh lebih dari 24 jam lalu.", 422)

    plan = HikePlan(
        token=new_plan_token(),
        trail_id=trail.id,
        hiker_name=model.hiker_name,
        contact_name=model.contact.name,
        contact_email=model.contact.email,
        contact_phone=model.contact.phone,
        start_at=start_at,
        expected_down_at=expected_down_at,
        tolerance_minutes=model.tolerance_minutes,
        status="active",
    )
    db.session.add(plan)
    db.session.commit()

    return (
        jsonify(
            {
                "data": {
                    **plan_public(plan),
                    # Tautan rencana berisi token acak; tanpa hak pengelola.
                    "plan_url": f"/rencana/{plan.token}",
                    "note": "Simpan tautan ini. Pendaki tanpa akun memakai "
                            "token untuk check-in dan SOS.",
                }
            }
        ),
        201,
    )


def _active_plan(token: str) -> HikePlan | None:
    if not _token_ok(token):
        return None
    plan = get_plan(token)
    if plan is None or plan.status == "closed":
        return None
    return plan


def _sos_body(plan: HikePlan, event: SosEvent) -> str:
    position = (
        f"{event.latitude:.5f}, {event.longitude:.5f}"
        if event.latitude is not None and event.longitude is not None
        else "koordinat tidak tersedia"
    )
    return (
        f"SOS dari {plan.hiker_name or 'pendaki'} di jalur "
        f"{plan.trail.name if plan.trail else '-'}.\n"
        f"Waktu klien: {iso(event.client_time)}.\n"
        f"Koordinat terakhir: {position}.\n\n"
        "Ini pemberitahuan dari KALDERA, bukan kanal peringatan resmi PVMBG. "
        "Lakukan verifikasi sebelum bertindak."
    )


def _deliver_sos_sync(plan: HikePlan, event: SosEvent) -> bool:
    """Kirim email SOS di request yang sama; dipakai saat async dimatikan."""
    if not plan.contact_email:
        return False
    return send_email(
        plan.contact_email,
        f"[KALDERA] SOS: {plan.hiker_name or 'pendaki'}",
        _sos_body(plan, event),
    )


def _deliver_sos_async(app, sos_id: int) -> None:
    """Kirim email SOS di latar belakang agar request SOS tidak menunggu SMTP."""
    with app.app_context():
        event = db.session.get(SosEvent, sos_id)
        if event is None or event.status == "forwarded" or event.plan is None:
            return
        if _deliver_sos_sync(event.plan, event):
            event.status = "forwarded"
            db.session.commit()


@bp.get("/api/plans/<token>")
@limiter.limit("60 per minute")
def plan_detail(token: str):
    if not _token_ok(token):
        return error("Rencana tidak ditemukan.", 404)
    plan = get_plan(token)
    if plan is None:
        return error("Rencana tidak ditemukan.", 404)
    checkins = (
        Checkin.query.filter_by(plan_id=plan.id)
        .order_by(Checkin.checked_at.asc())
        # Batasi payload: riwayat panjang tidak perlu dikirim seluruhnya.
        .limit(MAX_CHECKINS)
        .all()
    )
    sos = (
        SosEvent.query.filter_by(plan_id=plan.id)
        .order_by(SosEvent.received_at.desc())
        .limit(20)
        .all()
    )
    return jsonify(
        {
            "data": {
                **plan_public(plan),
                "checkins": [
                    {
                        "client_event_id": item.client_event_id,
                        "kind": item.kind,
                        "checked_at": iso(item.checked_at),
                        "lat": item.latitude,
                        "lon": item.longitude,
                    }
                    for item in checkins
                ],
                "sos": [sos_public(item) for item in sos],
            }
        }
    )


@bp.post("/api/plans/<token>/checkin")
@limiter.limit(lambda: current_app.config["RATE_LIMIT_CHECKIN"])
def plan_checkin(token: str):
    plan = _active_plan(token)
    if plan is None:
        return error("Rencana tidak aktif atau tidak ditemukan.", 404)

    model, failure = validate(CheckinCreate)
    if failure:
        return failure

    existing = Checkin.query.filter_by(
        plan_id=plan.id, client_event_id=model.client_event_id
    ).first()
    if existing is not None:
        return jsonify({"data": plan_public(plan), "duplicate": True, "server_time": iso(utcnow())})

    checked_at = as_utc(model.checked_at) or utcnow()
    # Waktu klien boleh mundur (offline), tetapi tidak boleh di masa depan.
    if checked_at > utcnow() + timedelta(minutes=5):
        checked_at = utcnow()
    checkin = Checkin(
        plan_id=plan.id,
        client_event_id=model.client_event_id,
        checked_at=checked_at,
        latitude=model.latitude,
        longitude=model.longitude,
        kind=model.kind,
    )
    db.session.add(checkin)

    if model.latitude is not None and model.longitude is not None:
        plan.last_known_lat = model.latitude
        plan.last_known_lon = model.longitude
        plan.last_known_at = checked_at

    try:
        db.session.commit()
    except IntegrityError:
        # Balapan dua kiriman (klien offline menyinkronkan ulang): balas
        # idempoten, bukan 500.
        db.session.rollback()
        if Checkin.query.filter_by(plan_id=plan.id, client_event_id=model.client_event_id).first() is None:
            raise
        return jsonify({"data": plan_public(plan), "duplicate": True, "server_time": iso(utcnow())})
    return jsonify({"data": plan_public(plan), "server_time": iso(utcnow())})


@bp.post("/api/plans/<token>/close")
@limiter.limit("30 per minute")
def plan_close(token: str):
    if not _token_ok(token):
        return error("Rencana tidak ditemukan.", 404)
    plan = get_plan(token)
    if plan is None:
        return error("Rencana tidak ditemukan.", 404)
    if plan.status != "closed":
        plan.status = "closed"
        plan.closed_at = utcnow()
        db.session.commit()
    return jsonify({"data": plan_public(plan)})


@bp.post("/api/sos")
@limiter.limit(lambda: current_app.config["RATE_LIMIT_SOS"])
def create_sos():
    model, failure = validate(SosCreate)
    if failure:
        return failure

    plan = _active_plan(model.token)
    if plan is None:
        return error("Rencana tidak aktif atau tidak ditemukan.", 404)

    existing = SosEvent.query.filter_by(
        plan_id=plan.id, client_event_id=model.client_event_id
    ).first()
    if existing is not None:
        return jsonify(
            {
                "data": sos_public(existing),
                "duplicate": True,
                "status_label": (
                    "Diteruskan ke kontak"
                    if existing.status == "forwarded"
                    else "Terkirim ke server"
                ),
            }
        )

    event = SosEvent(
        plan_id=plan.id,
        client_event_id=model.client_event_id,
        latitude=model.latitude,
        longitude=model.longitude,
        client_time=as_utc(model.client_time) or utcnow(),
        status="received",
    )
    db.session.add(event)

    if model.latitude is not None and model.longitude is not None:
        plan.last_known_lat = model.latitude
        plan.last_known_lon = model.longitude
        plan.last_known_at = utcnow()

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        stored = SosEvent.query.filter_by(
            plan_id=plan.id, client_event_id=model.client_event_id
        ).first()
        if stored is None:
            raise
        return (
            jsonify(
                {
                    "data": sos_public(stored),
                    "duplicate": True,
                    "status_label": (
                        "Diteruskan ke kontak"
                        if stored.status == "forwarded"
                        else "Terkirim ke server"
                    ),
                }
            ),
            200,
        )

    # Jujur soal status: "diteruskan" hanya setelah email benar-benar terkirim.
    label = "Terkirim ke server"
    if plan.contact_email and current_app.config.get("SMTP_HOST"):
        if current_app.config.get("EMAIL_ASYNC") and not current_app.config.get("TESTING"):
            app = current_app._get_current_object()
            threading.Thread(
                target=_deliver_sos_async, args=(app, event.id), daemon=True
            ).start()
            label = "Terkirim ke server; email dalam antrean"
        elif _deliver_sos_sync(plan, event):
            event.status = "forwarded"
            db.session.commit()
            label = "Diteruskan ke kontak"

    return jsonify({"data": sos_public(event), "status_label": label}), 201


def sos_public(event: SosEvent) -> dict:
    return {
        "id": event.id,
        "client_event_id": event.client_event_id,
        "lat": event.latitude,
        "lon": event.longitude,
        "client_time": iso(event.client_time),
        "received_at": iso(event.received_at),
        "status": event.status,
    }
