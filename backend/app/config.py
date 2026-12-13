"""Konfigurasi KALDERA dari variabel lingkungan.

Tidak ada kredensial yang ditulis di kode. Nilai default di sini hanya untuk
pengembangan lokal dan tidak boleh dipakai di demo publik.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import ClassVar

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
PROJECT_ROOT = BACKEND_DIR.parent


def env_path(name: str, default: Path) -> Path:
    """Path dari env diselesaikan terhadap akar proyek, bukan direktori kerja.

    Tanpa ini, menjalankan server dari `backend/` menghasilkan lokasi berbeda
    (mis. kunci VAPID baru dibuat diam-diam sehingga seluruh langganan push mati).
    """
    raw = os.getenv(name, "").strip()
    path = Path(raw) if raw else default
    return path if path.is_absolute() else (PROJECT_ROOT / path)

load_dotenv(PROJECT_ROOT / ".env")


def env_bool(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, "").strip())
    except (TypeError, ValueError):
        return default


def env_list(name: str, default: str = "") -> list[str]:
    raw = os.getenv(name, default)
    return [item.strip().upper() for item in raw.split(",") if item.strip()]


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-me")

    # Lingkungan: production menolak nilai default yang tidak aman.
    APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
    IS_PRODUCTION = APP_ENV == "production"
    # Jumlah hop reverse proxy tepercaya (Caddy=1). 0 berarti tidak ada proxy.
    TRUSTED_PROXY_HOPS = env_int("TRUSTED_PROXY_HOPS", 0)
    FORCE_HTTPS = env_bool("FORCE_HTTPS", False)
    PUBLIC_CACHE_SECONDS = env_int("PUBLIC_CACHE_SECONDS", 60)

    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'kaldera.db'}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    # Pool lebih longgar: analisis realtime memakai beberapa koneksi sekaligus.
    SQLALCHEMY_ENGINE_OPTIONS: ClassVar[dict] = {
        "pool_pre_ping": True,
        "pool_size": 10,
        "max_overflow": 20,
        "pool_timeout": 10,
    }
    MAX_CONTENT_LENGTH = 2 * 1024 * 1024  # 2 MB, batas unggah GPX

    # --- MAGMA ---
    MAGMA_BASE_URL = os.getenv("MAGMA_BASE_URL", "https://vsi.esdm.go.id/data").rstrip("/")
    MAGMA_APP_ID = os.getenv("MAGMA_APP_ID", "")
    MAGMA_SECRET_KEY = os.getenv("MAGMA_SECRET_KEY", "")
    MAGMA_MODE = os.getenv("MAGMA_MODE", "mock").strip().lower()
    MAGMA_TIMEOUT_SECONDS = env_int("MAGMA_TIMEOUT_SECONDS", 15)
    MAGMA_MAX_RETRIES = env_int("MAGMA_MAX_RETRIES", 3)
    MAGMA_FIXTURE_DIR = env_path(
        "MAGMA_FIXTURE_DIR", BACKEND_DIR / "tests" / "fixtures" / "magma"
    )
    # Token dipakai ulang antar-restart; berkas dibuat dengan izin 0600.
    MAGMA_TOKEN_FILE = env_path("MAGMA_TOKEN_FILE", BACKEND_DIR / ".cache" / "magma_token.json")
    WATCHED_VOLCANO_CODES = env_list("WATCHED_VOLCANO_CODES", "KRA,SMR,MER")

    # Interval polling (detik). Tidak ada yang di bawah 60 detik.
    POLLER_ENABLED = env_bool("POLLER_ENABLED", False)
    POLL_INTERVALS: ClassVar[dict[str, int]] = {
        "volcano_list": 24 * 60 * 60,
        "status_date": 10 * 60,
        "var": 30 * 60,
        "ven": 5 * 60,
        "vona": 5 * 60,
        "cap_feed": 60,
        "ground_movement": 10 * 60,
        "earthquake": 10 * 60,
        "press": 30 * 60,
        "visual": 15 * 60,
        "helicorder": 15 * 60,
        "statistics": 60 * 60,
        "rektek": 60 * 60,
    }

    # --- Cuaca ---
    WEATHER_ENABLED = env_bool("WEATHER_ENABLED", False)
    BMKG_BASE_URL = os.getenv(
        "BMKG_BASE_URL", "https://api.bmkg.go.id/publik/prakiraan-cuaca"
    )
    OPENMETEO_BASE_URL = os.getenv(
        "OPENMETEO_BASE_URL", "https://api.open-meteo.com/v1/forecast"
    )
    HYPOTHERMIA_CACHE_DB = env_path(
        "HYPOTHERMIA_CACHE_DB", BACKEND_DIR / ".cache" / "hypothermia_weather.sqlite3"
    )
    HYPOTHERMIA_CACHE_SECONDS = env_int("HYPOTHERMIA_CACHE_SECONDS", 3 * 60 * 60)
    WEATHER_CACHE_SECONDS = 3 * 60 * 60
    WEATHER_FETCH_WORKERS = env_int("WEATHER_FETCH_WORKERS", 4)
    WEATHER_STALE_FALLBACK = env_bool("WEATHER_STALE_FALLBACK", True)
    WEATHER_RULES_PATH = env_path(
        "WEATHER_RULES_PATH", PROJECT_ROOT / "config" / "weather_rules.yaml"
    )

    # --- Ambang kedaluwarsa data (detik) ---
    STALE_THRESHOLDS: ClassVar[dict[str, int]] = {
        "volcano": env_int("STALE_VOLCANO_SECONDS", 30 * 60),
        "cap": env_int("STALE_CAP_SECONDS", 5 * 60),
        "var": env_int("STALE_VAR_SECONDS", 2 * 60 * 60),
        "ven": env_int("STALE_VEN_SECONDS", 2 * 60 * 60),
        "vona": env_int("STALE_VONA_SECONDS", 2 * 60 * 60),
        "hazard": env_int("STALE_HAZARD_SECONDS", 60 * 60),
        "press": env_int("STALE_PRESS_SECONDS", 6 * 60 * 60),
        "visual": env_int("STALE_VISUAL_SECONDS", 30 * 60),
        "helicorder": env_int("STALE_HELICORDER_SECONDS", 30 * 60),
        "statistics": env_int("STALE_STATISTICS_SECONDS", 2 * 60 * 60),
        "weather_bmkg": env_int("STALE_WEATHER_SECONDS", 6 * 60 * 60),
        "weather_openmeteo": env_int("STALE_WEATHER_SECONDS", 6 * 60 * 60),
    }

    # --- Rencana pendakian ---
    PLAN_TOKEN_BYTES = 24
    PLAN_RETENTION_DAYS = env_int("PLAN_RETENTION_DAYS", 7)
    PLAN_MAX_TOLERANCE_MINUTES = env_int("PLAN_MAX_TOLERANCE_MINUTES", 720)
    OVERDUE_CHECK_SECONDS = env_int("OVERDUE_CHECK_SECONDS", 60)

    # --- SMTP ---
    SMTP_HOST = os.getenv("SMTP_HOST", "")
    SMTP_PORT = env_int("SMTP_PORT", 587)
    SMTP_USER = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")
    SMTP_FROM = os.getenv("SMTP_FROM", "kaldera@localhost")
    SMTP_TIMEOUT_SECONDS = env_int("SMTP_TIMEOUT_SECONDS", 8)
    SMTP_STARTTLS = env_bool("SMTP_STARTTLS", True)
    EMAIL_ASYNC = env_bool("EMAIL_ASYNC", True)

    # --- Web Push (notifikasi ke ponsel) ---
    # Nonaktif tanpa kunci VAPID. Di pengembangan kunci dibuat otomatis dan
    # disimpan di instance/ (0600) supaya langganan browser tetap valid.
    PUSH_ENABLED = env_bool("PUSH_ENABLED", True)
    VAPID_SUBJECT = os.getenv("VAPID_SUBJECT", "mailto:kaldera@localhost")
    VAPID_PUBLIC_KEY = os.getenv("VAPID_PUBLIC_KEY", "")
    VAPID_PRIVATE_KEY = os.getenv("VAPID_PRIVATE_KEY", "")
    VAPID_KEY_FILE = env_path("VAPID_KEY_FILE", BACKEND_DIR / "instance" / "vapid.json")
    # Jeda penilaian langganan; satu siklus mengirim paling banyak satu notifikasi.
    PUSH_INTERVAL_SECONDS = env_int("PUSH_INTERVAL_SECONDS", 5 * 60)
    # Ringkasan "di luar/di dalam jangkauan pemberitahuan" paling sering sekali sehari.
    PUSH_DIGEST_HOURS = env_int("PUSH_DIGEST_HOURS", 24)
    # Status gunung dipantau bila berada dalam radius ini dari posisi terakhir.
    PUSH_VOLCANO_RADIUS_KM = env_int("PUSH_VOLCANO_RADIUS_KM", 50)
    RATE_LIMIT_PUSH_SUBSCRIBE = "30 per hour"

    # --- Path data ---
    DATA_DIR = env_path("DATA_DIR", PROJECT_ROOT / "data")
    SNAPSHOT_DIR = env_path("SNAPSHOT_DIR", BACKEND_DIR / "snapshots")
    # Di produksi skema dibuat lewat `flask init-db`, bukan saat start.
    AUTO_CREATE_DB = env_bool("AUTO_CREATE_DB", APP_ENV != "production")
    # Hanya untuk demo publik yang memang memakai fixture MAGMA.
    ALLOW_MOCK_IN_PRODUCTION = env_bool("ALLOW_MOCK_IN_PRODUCTION", False)
    # Job pemeliharaan (overdue, retensi, prune) berjalan tanpa poller MAGMA.
    MAINTENANCE_ENABLED = env_bool("MAINTENANCE_ENABLED", True)
    # Matikan pada worker WSGI non-penjadwal saat gunicorn -w >1.
    RUN_SCHEDULER = env_bool("RUN_SCHEDULER", True)

    # --- Batas laju ---
    RATELIMIT_ENABLED = env_bool("RATELIMIT_ENABLED", True)
    # Skema "kaldera-memory" = MemoryStorage dengan penjadwalan timer aman thread.
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "kaldera-memory://")
    RATELIMIT_DEFAULT = os.getenv("RATELIMIT_DEFAULT", "200 per minute")
    RATELIMIT_HEADERS_ENABLED = True
    RATE_LIMIT_PLAN_CREATE = "10 per hour"
    RATE_LIMIT_CHECKIN = "60 per minute"
    RATE_LIMIT_SOS = "10 per minute"
    RATE_LIMIT_LOGIN = "10 per hour"


class TestConfig(Config):
    TESTING = True
    # SQLite in-memory memakai StaticPool; argumen pool tidak berlaku.
    SQLALCHEMY_ENGINE_OPTIONS: ClassVar[dict] = {}
    SECRET_KEY = "test-secret-key"
    SQLALCHEMY_DATABASE_URI = "sqlite://"
    MAGMA_MODE = "mock"
    POLLER_ENABLED = False
    WEATHER_ENABLED = False
    RATELIMIT_ENABLED = False
    EMAIL_ASYNC = False
    PUSH_ENABLED = False
