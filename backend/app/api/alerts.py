"""Peringatan CAP (F2) — hanya membaca cache hasil poller."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

from ..models import CapAlert
from ..utils import error, freshness, iso, is_stale, utcnow

bp = Blueprint("alerts", __name__)


def _alert_public(alert: CapAlert) -> dict:
    threshold = current_app.config["STALE_THRESHOLDS"]["cap"]
    return {
        "identifier": alert.identifier,
        "kind": alert.kind,
        "title": alert.title,
        "summary": alert.summary,
        "sent": iso(alert.sent),
        "expires": iso(alert.expires),
        "link": alert.link,
        "fetched_at": iso(alert.fetched_at),
        "stale": is_stale(alert.fetched_at, threshold),
        "expired": bool(alert.expires and alert.expires < utcnow()),
    }


@bp.get("/api/alerts")
def list_alerts():
    limit = request.args.get("limit", default=50, type=int)
    if not 1 <= limit <= 200:
        return error("limit harus antara 1 dan 200.", 422)

    alerts = CapAlert.query.order_by(CapAlert.sent.desc().nullslast()).limit(limit).all()
    stamps = [item.fetched_at for item in alerts if item.fetched_at]
    return jsonify(
        {
            "data": [_alert_public(item) for item in alerts],
            **freshness(max(stamps) if stamps else None, kind="cap"),
            "note": "Isi peringatan mengikuti CAP MAGMA apa adanya.",
        }
    )
