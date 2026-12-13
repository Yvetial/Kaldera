"""Endpoint langganan Web Push.

Langganan tidak membutuhkan akun: satu perangkat = satu `endpoint`. Posisi kasar
disimpan hanya untuk menilai jangkauan pemberitahuan KALDERA; endpoint ini tidak
pernah menyatakan daerah aman.
"""

from __future__ import annotations

import logging

from flask import Blueprint, current_app, jsonify
from sqlalchemy.exc import IntegrityError

from ..extensions import db, limiter
from ..models import PushSubscription
from ..push import evaluate_position, public_key
from ..security.validators import PushPositionInput, PushSubscribeInput, validate
from ..utils import iso, utcnow

log = logging.getLogger(__name__)
bp = Blueprint("push", __name__)

MAX_SUBSCRIPTIONS = 5000


def _subscription_public(sub: PushSubscription) -> dict:
    return {
        "endpoint": sub.endpoint,
        "latitude": sub.latitude,
        "longitude": sub.longitude,
        "updated_at": iso(sub.updated_at),
    }


def _zone_payload(lat: float | None, lon: float | None) -> dict | None:
    if lat is None or lon is None:
        return None
    report = evaluate_position(lat, lon)
    return {
        "zone": report["zone"],
        "alerts": [
            {"key": alert["key"], "tone": alert["tone"], "title": alert["title"]}
            for alert in report["alerts"][:5]
        ],
        "source": report["source"],
        "source_time": report["source_time"],
        "fetched_at": report["fetched_at"],
        "stale": report["stale"],
        "disclaimer": report["disclaimer"],
    }


@bp.get("/api/push/config")
@limiter.limit("120 per hour")
def config():
    """Kunci publik VAPID + ketersediaan push; aman untuk klien mana pun."""
    key = public_key(current_app._get_current_object())
    return jsonify(
        {
            "data": {
                "enabled": bool(key),
                "public_key": key,
                "digest_hours": int(current_app.config.get("PUSH_DIGEST_HOURS", 24)),
                "disclaimer": "KALDERA tidak menetapkan radius aman; ikuti radius PVMBG.",
            }
        }
    )


@bp.post("/api/push/subscribe")
@limiter.limit(
    lambda: current_app.config.get("RATE_LIMIT_PUSH_SUBSCRIBE", "30 per hour")
)
def subscribe():
    model, failure = validate(PushSubscribeInput)
    if failure:
        return failure

    sub = PushSubscription.query.filter_by(endpoint=model.endpoint).first()
    created = sub is None
    if created:
        if PushSubscription.query.count() >= MAX_SUBSCRIPTIONS:
            return jsonify({"error": "Batas langganan push tercapai."}), 409
        sub = PushSubscription(
            endpoint=model.endpoint, p256dh=model.keys.p256dh, auth=model.keys.auth
        )
        db.session.add(sub)
        try:
            db.session.flush()
        except IntegrityError:
            # Perangkat yang sama mendaftar dua kali bersamaan.
            db.session.rollback()
            sub = PushSubscription.query.filter_by(endpoint=model.endpoint).first()
            if sub is None:
                raise
            created = False

    sub.p256dh = model.keys.p256dh
    sub.auth = model.keys.auth
    if model.position is not None:
        sub.latitude = model.position.lat
        sub.longitude = model.position.lon
    sub.updated_at = utcnow()
    db.session.commit()

    return (
        jsonify(
            {
                "data": {
                    "subscription": _subscription_public(sub),
                    "zone": _zone_payload(sub.latitude, sub.longitude),
                }
            }
        ),
        201 if created else 200,
    )


@bp.post("/api/push/position")
@limiter.limit("120 per hour")
def position():
    model, failure = validate(PushPositionInput)
    if failure:
        return failure

    sub = PushSubscription.query.filter_by(endpoint=model.endpoint).first()
    if sub is None:
        return jsonify({"error": "Langganan tidak dikenal."}), 404
    sub.latitude = model.lat
    sub.longitude = model.lon
    sub.updated_at = utcnow()
    db.session.commit()
    return jsonify({"data": {"zone": _zone_payload(sub.latitude, sub.longitude)}})


@bp.delete("/api/push/subscribe")
@limiter.limit("60 per hour")
def unsubscribe():
    model, failure = validate(PushPositionInput)
    if failure:
        return failure

    sub = PushSubscription.query.filter_by(endpoint=model.endpoint).first()
    if sub is not None:
        db.session.delete(sub)
        db.session.commit()
    return jsonify({"data": {"deleted": 1 if sub is not None else 0}})
