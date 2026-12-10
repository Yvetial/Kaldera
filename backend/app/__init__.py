"""Application factory KALDERA (Flask).

Arsitektur mengikuti Plan §6/§11: klien tidak pernah memanggil MAGMA; worker
mengisi cache di basis data, dan API ini hanya membaca cache tersebut.
"""

from __future__ import annotations

import logging

from flask import Flask, jsonify, request

from .config import Config
from .extensions import db, limiter
from .utils import error

log = logging.getLogger(__name__)


def create_app(config_object=None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_object or Config)

    app.json.ensure_ascii = False
    app.json.sort_keys = False

    db.init_app(app)
    limiter.init_app(app)

    _register_blueprints(app)
    _register_error_handlers(app)
    _register_hooks(app)
    _load_weather_rules(app)
    _init_database(app)

    from .cli import register_cli

    register_cli(app)

    if not app.config.get("TESTING"):
        from .magma.poller import start_scheduler

        start_scheduler(app)

    return app


def _register_blueprints(app: Flask) -> None:
    from .api import alerts, health, manager, offline, source, volcanoes
    from .plans.routes import bp as plans_bp
    from .trails.routes import bp as trails_bp

    for blueprint in (
        health.bp,
        volcanoes.bp,
        alerts.bp,
        trails_bp,
        source.bp,
        offline.bp,
        plans_bp,
        manager.bp,
    ):
        app.register_blueprint(blueprint)


def _register_error_handlers(app: Flask) -> None:
    @app.errorhandler(404)
    def not_found(_):
        return error("Endpoint tidak ditemukan.", 404)

    @app.errorhandler(405)
    def method_not_allowed(_):
        return error("Metode tidak diizinkan.", 405)

    @app.errorhandler(413)
    def payload_too_large(_):
        limit_mb = app.config["MAX_CONTENT_LENGTH"] // (1024 * 1024)
        return error(f"Badan permintaan melebihi {limit_mb} MB.", 413)

    @app.errorhandler(429)
    def rate_limited(exc):
        response = jsonify(
            {
                "error": "Terlalu banyak permintaan.",
                "detail": getattr(exc, "description", None),
            }
        )
        response.status_code = 429
        retry_after = getattr(exc, "retry_after", None)
        if retry_after:
            response.headers["Retry-After"] = str(int(retry_after))
        return response

    @app.errorhandler(500)
    def internal_error(_):
        log.exception("Kesalahan server pada %s", request.path)
        return error("Kesalahan server.", 500)


def _register_hooks(app: Flask) -> None:
    @app.after_request
    def security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("X-Frame-Options", "DENY")
        return response


def _load_weather_rules(app: Flask) -> None:
    from .weather.rules import WeatherRules

    path = app.config["WEATHER_RULES_PATH"]
    if path.exists():
        app.extensions["weather_rules"] = WeatherRules.load(path)
    elif app.config["WEATHER_ENABLED"]:
        raise RuntimeError(f"WEATHER_ENABLED aktif tetapi {path} tidak ditemukan.")
    else:
        # Fitur cuaca mati: aturan kosong tidak akan pernah dipakai.
        app.extensions["weather_rules"] = WeatherRules()


def _init_database(app: Flask) -> None:
    if not app.config.get("AUTO_CREATE_DB", True):
        return
    with app.app_context():
        db.create_all()
