"""Dashboard pengelola (F10). Seluruh endpoint di balik login."""

from __future__ import annotations

from flask import Blueprint, current_app, g, jsonify, request

from ..extensions import db, limiter
from ..models import (
    CapAlert,
    HikePlan,
    ManagerUser,
    SosEvent,
    Trail,
    Volcano,
)
from ..security.auth import issue_token, require_manager, verify_password
from ..security.validators import LoginRequest, TrailClosure, validate
from ..utils import error, iso, is_stale, utcnow
from ..plans.overdue import deadline

bp = Blueprint("manager", __name__)


@bp.post("/api/auth/login")
@limiter.limit("10 per hour")
def login():
    model, failure = validate(LoginRequest)
    if failure:
        return failure

    user = ManagerUser.query.filter(
        db.func.lower(ManagerUser.email) == model.email.strip().lower()
    ).first()
    if user is None or not verify_password(user, model.password):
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

    counts = {
        "volcanoes": len(volcanoes),
        "volcanoes_stale": len(stale_volcanoes),
        "active_plans": HikePlan.query.filter(HikePlan.status == "active").count(),
        "overdue_plans": HikePlan.query.filter(HikePlan.status == "overdue").count(),
        "sos_open": SosEvent.query.filter(SosEvent.status != "closed").count(),
        "alerts": CapAlert.query.count(),
    }

    plans = (
        HikePlan.query.filter(HikePlan.status.in_(["active", "overdue"]))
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
    query = HikePlan.query
    if status:
        query = query.filter_by(status=status)
    rows = query.order_by(HikePlan.created_at.desc()).limit(100).all()
    return jsonify({"data": [_plan_row(plan) for plan in rows]})


@bp.get("/api/manager/sos")
@require_manager
def sos_list():
    rows = SosEvent.query.order_by(SosEvent.received_at.desc()).limit(100).all()
    return jsonify(
        {
            "data": [
                {
                    "id": event.id,
                    "plan_id": event.plan_id,
                    "hiker_name": event.plan.hiker_name if event.plan else None,
                    "lat": event.latitude,
                    "lon": event.longitude,
                    "client_time": iso(event.client_time),
                    "received_at": iso(event.received_at),
                    "status": event.status,
                }
                for event in rows
            ]
        }
    )


@bp.post("/api/manager/trails/<int:trail_id>/closure")
@require_manager
def set_trail_closure(trail_id: int):
    trail = db.session.get(Trail, trail_id)
    if trail is None:
        return error("Jalur tidak ditemukan.", 404)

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
