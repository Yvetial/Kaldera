"""Peringatan CAP (F2) — hanya membaca cache hasil poller."""

from __future__ import annotations

from datetime import datetime

from flask import Blueprint, current_app, jsonify, request

from ..magma.cap import parse_alert
from ..models import CapAlert
from ..utils import error, freshness, is_stale, iso, utcnow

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
    kind = (request.args.get("kind") or "").strip().lower()
    if kind and kind not in {"ven", "vona"}:
        return error("kind harus 'ven' atau 'vona'.", 422)

    query = CapAlert.query
    if kind:
        query = query.filter_by(kind=kind)
    alerts = query.order_by(CapAlert.sent.desc().nullslast()).limit(limit).all()
    stamps = [item.fetched_at for item in alerts if item.fetched_at]
    sent = [item.sent for item in alerts if item.sent]
    return jsonify(
        {
            "data": [_alert_public(item) for item in alerts],
            **freshness(
                max(stamps) if stamps else None,
                max(sent) if sent else None,
                kind="cap",
            ),
            "note": "Isi peringatan mengikuti CAP MAGMA apa adanya.",
        }
    )


def _jsonable(value):
    if isinstance(value, dict):
        return {key: _jsonable(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_jsonable(item) for item in value]
    if isinstance(value, datetime):
        return iso(value)
    return value


@bp.get("/api/alerts/<identifier>")
def alert_detail(identifier: str):
    """Satu peringatan CAP dari cache, plus isi CAP terurai bila tersimpan."""
    if not identifier or len(identifier) > 80:
        return error("Peringatan tidak ditemukan.", 404)
    row = CapAlert.query.filter_by(identifier=identifier).first()
    if row is None:
        return error("Peringatan tidak ditemukan.", 404)

    payload = _alert_public(row)
    payload["cap"] = None
    if row.raw_xml:
        try:
            payload["cap"] = _jsonable(parse_alert(row.raw_xml))
        except ValueError:
            payload["cap"] = None
    return jsonify(
        {
            "data": payload,
            **freshness(row.fetched_at, row.sent, kind="cap"),
            "note": "Isi CAP ditampilkan apa adanya dari MAGMA.",
        }
    )
