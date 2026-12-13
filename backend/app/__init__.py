"""Application factory KALDERA (Flask).

Arsitektur mengikuti Plan §6/§11: klien tidak pernah memanggil MAGMA; worker
mengisi cache di basis data, dan API ini hanya membaca cache tersebut.

Lapisan keamanan yang dipasang di sini:
- `ProxyFix` dengan jumlah hop tepercaya eksplisit, supaya rate limit per IP
  benar di belakang Caddy (tanpa ini semua klien berbagi IP proxy).
- Validasi konfigurasi saat start: `SECRET_KEY` default dan kredensial MAGMA
  yang hilang ditolak di production, bukan gagal diam-diam saat request.
- Header keamanan + kebijakan cache: data publik boleh di-cache singkat,
  endpoint berisi token/PII selalu `no-store`.
"""

from __future__ import annotations

import atexit
import logging
import os
import re
import sys

from flask import Flask, jsonify, request

from .config import Config
from .extensions import db, limiter
from .utils import error

log = logging.getLogger(__name__)

SENSITIVE_PREFIXES = (
    "/api/plans",
    "/api/manager",
    "/api/sos",
    "/api/auth",
    "/api/account",
    "/api/push",
)


_PLAN_TOKEN_PATH = re.compile(r"(/api/plans/)[^/]+")


def _redacted_path(path: str) -> str:
    """Sembunyikan token rencana sebelum menulis path ke log."""
    return _PLAN_TOKEN_PATH.sub(r"\1<token>", path)


def create_app(config_object=None) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_object or Config)

    app.json.ensure_ascii = False
    app.json.sort_keys = False

    _validate_config(app)
    _configure_proxy(app)

    db.init_app(app)
    limiter.init_app(app)

    _register_blueprints(app)
    _register_error_handlers(app)
    _register_hooks(app)
    _load_weather_rules(app)
    _init_database(app)

    from .cli import register_cli

    register_cli(app)

    if not app.config.get("TESTING") and app.config.get("RUN_SCHEDULER", True) and not _running_cli():
        _configure_logging()
        from .magma.poller import start_scheduler
        from .push.dispatch import start_push_scheduler

        start_scheduler(app)
        start_push_scheduler(app)
        # Matikan penjadwal dengan rapi (tunggu job berjalan) saat proses keluar,
        # supaya siklus tidak terputus di tengah tulis DB atau panggilan jaringan.
        atexit.register(_shutdown_schedulers, app)

    return app


def _running_cli() -> bool:
    """Perintah CLI (init-db, seed, poll-magma) tidak boleh menyalakan penjadwal."""
    if os.environ.get("FLASK_RUN_FROM_CLI") == "true":
        return True
    return bool(sys.argv) and os.path.basename(sys.argv[0]) == "flask"


def _shutdown_schedulers(app: Flask) -> None:
    for key in ("scheduler", "push_scheduler"):
        scheduler = app.extensions.get(key)
        if scheduler is None or not getattr(scheduler, "running", False):
            continue
        try:
            scheduler.shutdown(wait=True)
        except Exception:  # noqa: BLE001 - proses sedang keluar
            pass


def _validate_config(app: Flask) -> None:
    cfg = app.config
    if cfg.get("TESTING"):
        return

    if cfg["MAGMA_MODE"] not in {"mock", "live"}:
        raise RuntimeError("MAGMA_MODE harus 'mock' atau 'live'.")

    if cfg["IS_PRODUCTION"]:
        key = str(cfg["SECRET_KEY"])
        weak = ("dev-only", "change-me", "ganti-", "rahasia", "secret", "example")
        if len(key) < 32 or any(marker in key.lower() for marker in weak):
            raise RuntimeError(
                "SECRET_KEY produksi lemah. Isi SECRET_KEY acak minimal 32 karakter di .env."
            )
        if cfg["MAGMA_MODE"] == "mock" and not cfg.get("ALLOW_MOCK_IN_PRODUCTION"):
            raise RuntimeError(
                "MAGMA_MODE=mock tidak boleh di produksi (data contoh terlihat resmi). "
                "Pakai MAGMA_MODE=live atau set ALLOW_MOCK_IN_PRODUCTION=1 untuk demo."
            )
        if cfg.get("AUTO_CREATE_DB"):
            raise RuntimeError(
                "AUTO_CREATE_DB harus false di produksi. Jalankan 'flask --app run.py init-db' saat rilis."
            )
        if cfg["FORCE_HTTPS"] and int(cfg.get("TRUSTED_PROXY_HOPS", 0)) < 1:
            raise RuntimeError(
                "FORCE_HTTPS aktif tanpa TRUSTED_PROXY_HOPS: header X-Forwarded-* akan "
                "diabaikan sehingga HSTS dan pembatasan per-IP salah. Set TRUSTED_PROXY_HOPS=1 "
                "di belakang Caddy."
            )
        if "memory" in str(cfg["RATELIMIT_STORAGE_URI"]):
            log.warning(
                "RATELIMIT_STORAGE_URI berbasis memori: batas laju tidak dibagi "
                "antar proses. Gunakan Redis (atau satu proses API) di production."
            )

    if cfg["MAGMA_MODE"] == "live" and not (
        cfg["MAGMA_APP_ID"] and cfg["MAGMA_SECRET_KEY"]
    ):
        message = (
            "MAGMA_MODE=live tetapi MAGMA_APP_ID/MAGMA_SECRET_KEY kosong; "
            "API hanya akan menyajikan cache/snapshot."
        )
        if cfg["IS_PRODUCTION"]:
            raise RuntimeError(message)
        log.warning(message)


def _configure_proxy(app: Flask) -> None:
    hops = int(app.config.get("TRUSTED_PROXY_HOPS") or 0)
    if hops <= 0:
        return
    from werkzeug.middleware.proxy_fix import ProxyFix

    # Hanya percayai sejumlah hop yang benar-benar milik kita (Caddy).
    app.wsgi_app = ProxyFix(
        app.wsgi_app, x_for=hops, x_proto=hops, x_host=hops, x_port=hops
    )


def _configure_logging() -> None:
    if not logging.getLogger().handlers:
        logging.basicConfig(
            level=logging.INFO,
            format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        )
    # Log per request dari httpx/apscheduler terlalu bising untuk operasional.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("apscheduler").setLevel(logging.WARNING)


def _register_blueprints(app: Flask) -> None:
    from .api import (
        account,
        alerts,
        analysis,
        bundles,
        geo,
        hazards,
        health,
        manager,
        offline,
        push,
        source,
        terrain,
        volcanoes,
    )
    from .plans.routes import bp as plans_bp
    from .trails.routes import bp as trails_bp

    for blueprint in (
        health.bp,
        volcanoes.bp,
        analysis.bp,
        alerts.bp,
        hazards.bp,
        geo.bp,
        trails_bp,
        source.bp,
        offline.bp,
        bundles.bp,
        terrain.bp,
        plans_bp,
        manager.bp,
        account.bp,
        push.bp,
    ):
        app.register_blueprint(blueprint)


def _register_error_handlers(app: Flask) -> None:
    @app.errorhandler(400)
    def bad_request(exc):
        return error(getattr(exc, "description", "Permintaan tidak valid."), 400)

    @app.errorhandler(404)
    def not_found(_):
        return error("Endpoint tidak ditemukan.", 404)

    @app.errorhandler(405)
    def method_not_allowed(exc):
        response, status = error("Metode tidak diizinkan.", 405)
        allow = getattr(exc, "valid_methods", None)
        if allow:
            response.headers["Allow"] = ", ".join(sorted(allow))
        return response, status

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
    def internal_error(exc):
        # Path bisa memuat token rencana; jangan catat utuh.
        log.error("Kesalahan server pada %s", _redacted_path(request.path), exc_info=exc)
        return error("Kesalahan server.", 500)


def _register_hooks(app: Flask) -> None:
    @app.after_request
    def security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault(
            "Permissions-Policy", "geolocation=(self), camera=(), microphone=(), payment=()"
        )
        if app.config.get("FORCE_HTTPS") or request.is_secure:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )

        if not response.headers.get("Cache-Control"):
            path = request.path
            # Respons galat tidak boleh di-cache publik; `/api/geo` memuat
            # koordinat pengguna sehingga juga tidak boleh disimpan bersama.
            if (
                request.method != "GET"
                or response.status_code >= 400
                or path.startswith(SENSITIVE_PREFIXES)
                or path.startswith("/api/geo")
                or path == "/api/health"
            ):
                response.headers["Cache-Control"] = "no-store"
            else:
                seconds = int(app.config.get("PUBLIC_CACHE_SECONDS", 60))
                response.headers["Cache-Control"] = (
                    f"public, max-age={seconds}, stale-while-revalidate={seconds * 2}"
                )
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
