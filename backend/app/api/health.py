"""Health check dan info layanan.

Health check sengaja tidak memakai token MAGMA dan tidak menembak jaringan:
hanya memeriksa basis data, penjadwal, dan status token yang sudah diketahui.
Dengan begitu endpoint ini aman dipakai monitoring tiap beberapa detik.
"""

from __future__ import annotations

import time

from flask import Blueprint, current_app, jsonify

from ..extensions import db, limiter
from ..models import Volcano
from ..utils import is_stale
from ..utils import iso, utcnow

bp = Blueprint("health", __name__)


@bp.get("/api/health")
@limiter.exempt
def health():
    started = time.perf_counter()
    try:
        db.session.execute(db.text("SELECT 1"))
        database = "ok"
    except Exception:  # noqa: BLE001 - health check tidak boleh melempar
        database = "error"
    db_ms = round((time.perf_counter() - started) * 1000, 1)

    scheduler = current_app.extensions.get("scheduler")
    jobs = {}
    for name, entry in (current_app.extensions.get("poller_state") or {}).items():
        jobs[name] = {
            "last_run": entry.get("last_run"),
            "last_ok": entry.get("last_ok"),
            "ok": entry.get("ok"),
            "error": entry.get("error"),
        }

    client = current_app.extensions.get("magma_client")
    if client is None:
        try:
            from ..utils import get_magma_client

            client = get_magma_client()
        except Exception:  # noqa: BLE001 - health tidak boleh gagal
            client = None
    # Data kebencanaan basi harus terlihat di monitoring, bukan hanya hijau
    # karena `SELECT 1` berhasil.
    freshness = {"newest_fetched_at": None, "stale": None}
    poller_enabled = bool(current_app.config["POLLER_ENABLED"])
    if database == "ok":
        try:
            newest = db.session.query(db.func.max(Volcano.fetched_at)).scalar()
            threshold = current_app.config["STALE_THRESHOLDS"]["volcano"]
            stale = is_stale(newest, threshold) if poller_enabled and newest is not None else None
            freshness = {
                "newest_fetched_at": iso(newest) if newest is not None else None,
                "stale": stale,
                "stale_after_seconds": threshold,
            }
        except Exception:  # noqa: BLE001 - health tidak boleh melempar
            freshness = {"newest_fetched_at": None, "stale": None}

    scheduler_missing = poller_enabled and not bool(scheduler and scheduler.running)
    healthy = database == "ok" and freshness["stale"] is not True and not scheduler_missing
    payload = {
        "status": "ok" if healthy else "degraded",
        "database": database,
        "database_ms": db_ms,
        "magma_mode": current_app.config["MAGMA_MODE"],
        "poller_enabled": bool(current_app.config["POLLER_ENABLED"]),
        "scheduler_running": bool(scheduler and scheduler.running),
        "weather_enabled": bool(current_app.config["WEATHER_ENABLED"]),
        "jobs": jobs,
        "data_freshness": freshness,
        "scheduler_missing": scheduler_missing,
        "time": iso(utcnow()),
    }
    if client is not None:
        payload["magma"] = client.token_status()
    return jsonify(payload), 200 if healthy else 503


@bp.get("/")
@limiter.exempt
def index():
    return jsonify(
        {
            "name": "KALDERA API",
            "tagline": "Know the Risk. Track the Mountain. Stay Safe.",
            "note": "Semua data MAGMA disajikan dari cache backend. "
            "Aplikasi ini bukan kanal peringatan resmi PVMBG.",
            "endpoints": {
                "health": "/api/health",
                "volcanoes": "/api/volcanoes",
                "volcano_visual": "/api/volcanoes/{code}/visual",
                "alerts": "/api/alerts",
                "hazards": "/api/hazards",
                "press": "/api/press",
                "trails": "/api/trails",
                "compare": "/api/compare?trails=1,2",
                "source": "/api/source",
                "offline": "/api/offline",
                "plans": "/api/plans",
                "sos": "/api/sos",
                "manager_login": "/api/auth/login",
            },
        }
    )
