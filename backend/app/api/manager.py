"""Dashboard pengelola (F10). Seluruh endpoint di balik login.

Otorisasi memakai `volcano_codes` milik pengelola: pengelola hanya melihat
rencana, SOS, dan jalur untuk gunung yang dikelolanya. Peran `admin` (atau
daftar kode kosong) melihat semua — dipakai saat demo satu pengelola.
"""

from __future__ import annotations

import logging

from flask import Blueprint, current_app, g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db, limiter
from ..models import (
    CapAlert,
    HikePlan,
    ManagerUser,
    Mountain,
    SosEvent,
    Trail,
    Volcano,
)
from ..plans.overdue import deadline
from ..security.auth import issue_token, require_manager, verify_password
from ..security.validators import LoginRequest, TrailClosure, validate
from ..utils import error, is_stale, iso, utcnow

log = logging.getLogger(__name__)
bp = Blueprint("manager", __name__)

# Hash dummy supaya waktu respons login tidak membocorkan email terdaftar.
_DUMMY_HASH = generate_password_hash("kaldera-dummy-password")


def _codes(user: ManagerUser) -> set[str] | None:
    if user.role == "admin" or not user.volcano_codes:
        return None
    return {str(code).upper() for code in user.volcano_codes}


def _plan_query(user: ManagerUser):
    query = HikePlan.query
    codes = _codes(user)
    if codes is None:
        return query
    return (
        query.join(Trail, HikePlan.trail_id == Trail.id)
        .join(Mountain, Trail.mountain_id == Mountain.id)
        .filter(Mountain.magma_code.in_(codes))
    )


def _can_manage_trail(user: ManagerUser, trail: Trail) -> bool:
    codes = _codes(user)
    if codes is None:
        return True
    code = trail.mountain.magma_code if trail.mountain else None
    return bool(code and code.upper() in codes)


@bp.post("/api/auth/login")
@limiter.limit("10 per hour")
def login():
    model, failure = validate(LoginRequest)
    if failure:
        return failure

    user = ManagerUser.query.filter(
        db.func.lower(ManagerUser.email) == model.email.strip().lower()
    ).first()
    if user is None:
        check_password_hash(_DUMMY_HASH, model.password)
        log.warning("Login pengelola gagal (email tidak dikenal) ip=%s", request.remote_addr)
        return error("Email atau kata sandi salah.", 401)
    if not verify_password(user, model.password):
        log.warning("Login pengelola gagal ip=%s", request.remote_addr)
        return error("Email atau kata sandi salah.", 401)

    return jsonify(
        {
            "data": {
                "token": issue_token(user),
                "expires_in": 12 * 60 * 60,
                "role": user.role,
                "volcano_codes": user.volcano_codes or [],
            }
        }
    )


@bp.get("/api/manager/overview")
@require_manager
def overview():
    threshold = current_app.config["STALE_THRESHOLDS"]["volcano"]
    volcanoes = Volcano.query.all()
    stale_volcanoes = [item for item in volcanoes if is_stale(item.fetched_at, threshold)]

    plan_query = _plan_query(g.manager)
    codes = _codes(g.manager)
    sos_query = SosEvent.query
    if codes is not None:
        sos_query = (
            sos_query.join(HikePlan, SosEvent.plan_id == HikePlan.id)
            .join(Trail, HikePlan.trail_id == Trail.id)
            .join(Mountain, Trail.mountain_id == Mountain.id)
            .filter(Mountain.magma_code.in_(codes))
        )

    counts = {
        "volcanoes": len(volcanoes),
        "volcanoes_stale": len(stale_volcanoes),
        "active_plans": plan_query.filter(HikePlan.status == "active").count(),
        "overdue_plans": plan_query.filter(HikePlan.status == "overdue").count(),
        "sos_open": sos_query.filter(SosEvent.status != "closed").count(),
        "alerts": CapAlert.query.count(),
    }

    plans = (
        plan_query.filter(HikePlan.status.in_(["active", "overdue"]))
        .order_by(HikePlan.expected_down_at.asc())
        .limit(20)
        .all()
    )
    return jsonify(
        {
            "data": {
                "counts": counts,
                "plans": [_plan_row(plan) for plan in plans],
                "stale_volcano_codes": [item.code for item in stale_volcanoes],
                "manager": {
                    "email": g.manager.email,
                    "role": g.manager.role,
                    "volcano_codes": g.manager.volcano_codes or [],
                },
                "server_time": iso(utcnow()),
            }
        }
    )


def _plan_row(plan: HikePlan) -> dict:
    """Baris dashboard: kontak tepercaya boleh dilihat pengelola."""
    return {
        "id": plan.id,
        "token": plan.token,
        "hiker_name": plan.hiker_name,
        "contact": {
            "name": plan.contact_name,
            "email": plan.contact_email,
            "phone": plan.contact_phone,
        },
        "trail": {"id": plan.trail.id, "name": plan.trail.name} if plan.trail else None,
        "start_at": iso(plan.start_at),
        "expected_down_at": iso(plan.expected_down_at),
        "deadline": iso(deadline(plan)),
        "status": plan.status,
        "last_known": {
            "lat": plan.last_known_lat,
            "lon": plan.last_known_lon,
            "at": iso(plan.last_known_at),
        },
        "overdue_notified_at": iso(plan.overdue_notified_at),
    }


@bp.get("/api/manager/plans")
@require_manager
def plans():
    status = request.args.get("status")
    if status and status not in {"active", "overdue", "closed"}:
        return error("status harus active, overdue, atau closed.", 422)
    query = _plan_query(g.manager)
    if status:
        query = query.filter(HikePlan.status == status)
    rows = query.order_by(HikePlan.created_at.desc()).limit(100).all()
    return jsonify({"data": [_plan_row(plan) for plan in rows]})


def _sos_row(event: SosEvent) -> dict:
    return {
        "id": event.id,
        "plan_id": event.plan_id,
        "hiker_name": event.plan.hiker_name if event.plan else None,
        "trail": event.plan.trail.name if event.plan and event.plan.trail else None,
        "lat": event.latitude,
        "lon": event.longitude,
        "client_time": iso(event.client_time),
        "received_at": iso(event.received_at),
        "status": event.status,
    }


@bp.get("/api/manager/sos")
@require_manager
def sos_list():
    query = SosEvent.query
    codes = _codes(g.manager)
    if codes is not None:
        query = (
            query.join(HikePlan, SosEvent.plan_id == HikePlan.id)
            .join(Trail, HikePlan.trail_id == Trail.id)
            .join(Mountain, Trail.mountain_id == Mountain.id)
            .filter(Mountain.magma_code.in_(codes))
        )
    rows = query.order_by(SosEvent.received_at.desc()).limit(100).all()
    return jsonify({"data": [_sos_row(event) for event in rows]})


@bp.post("/api/manager/sos/<int:sos_id>/close")
@require_manager
def close_sos(sos_id: int):
    event = db.session.get(SosEvent, sos_id)
    if event is None:
        return error("SOS tidak ditemukan.", 404)
    plan = event.plan
    if plan is None or plan.trail is None or not _can_manage_trail(g.manager, plan.trail):
        return error("Tidak berwenang menutup SOS untuk gunung ini.", 403)
    if event.status != "closed":
        event.status = "closed"
        db.session.commit()
    return jsonify({"data": _sos_row(event)})


@bp.post("/api/manager/trails/<int:trail_id>/closure")
@require_manager
def set_trail_closure(trail_id: int):
    trail = db.session.get(Trail, trail_id)
    if trail is None:
        return error("Jalur tidak ditemukan.", 404)
    if not _can_manage_trail(g.manager, trail):
        return error("Tidak berwenang menutup jalur di gunung ini.", 403)

    model, failure = validate(TrailClosure)
    if failure:
        return failure

    trail.closed_by_manager = model.closed
    trail.closed_reason = model.reason if model.closed else None
    trail.closed_at = utcnow() if model.closed else None
    db.session.commit()

    return jsonify(
        {
            "data": {
                "trail_id": trail.id,
                "name": trail.name,
                "closed": trail.closed_by_manager,
                "reason": trail.closed_reason,
                "closed_at": iso(trail.closed_at),
                "source": "Pengelola jalur KALDERA",
            }
        }
    )
