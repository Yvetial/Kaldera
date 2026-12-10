"""Health check dan info layanan."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify

from ..extensions import db

bp = Blueprint("health", __name__)


@bp.get("/api/health")
def health():
    try:
        db.session.execute(db.text("SELECT 1"))
        database = "ok"
    except Exception:  # noqa: BLE001 - health check tidak boleh melempar
        database = "error"

    payload = {
        "status": "ok" if database == "ok" else "degraded",
        "database": database,
        "magma_mode": current_app.config["MAGMA_MODE"],
        "poller_enabled": bool(current_app.config["POLLER_ENABLED"]),
        "weather_enabled": bool(current_app.config["WEATHER_ENABLED"]),
    }
    return jsonify(payload), 200 if database == "ok" else 503


@bp.get("/")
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
                "alerts": "/api/alerts",
                "trails": "/api/trails",
                "compare": "/api/compare?trails=1,2",
                "source": "/api/source",
                "offline": "/api/offline",
                "plans": "/api/plans",
                "manager_login": "/api/auth/login",
            },
        }
    )
