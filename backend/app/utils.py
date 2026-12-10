"""Utilitas waktu, respons, dan geometri.

Konvensi waktu di seluruh backend: simpan naive UTC, tampilkan ISO 8601 dengan
akhiran Z. Konversi ke WIB/WITA/WIT hanya dilakukan di lapisan tampilan.
"""

from __future__ import annotations

import math
from datetime import date, datetime, timezone
from typing import Any

from flask import current_app, jsonify

SOURCE_NAME = "MAGMA Indonesia, PVMBG"
SOURCE_DISCLAIMER = "Bukan kanal peringatan resmi PVMBG."


def utcnow() -> datetime:
    """Waktu sekarang sebagai naive UTC (aman untuk SQLite)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def iso(value: datetime | date | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        value = as_utc(value)
        return value.replace(microsecond=0).isoformat() + "Z"
    return value.isoformat()


def parse_datetime(value: str | None) -> datetime | None:
    """Terima `Y-m-d H:i:s`, ISO 8601 Z, atau ISO 8601 dengan offset."""
    if not value:
        return None
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    for parser in (datetime.fromisoformat,):
        try:
            return as_utc(parser(text))
        except ValueError:
            continue
    for fmt in ("%Y-%m-%d %H:%M:%S", "%d-%m-%Y", "%Y-%m-%d"):
        try:
            parsed = datetime.strptime(text, fmt)
            return as_utc(parsed)
        except ValueError:
            continue
    return None


def is_stale(fetched_at: datetime | None, max_age_seconds: int, now: datetime | None = None) -> bool:
    if fetched_at is None:
        return True
    reference = as_utc(fetched_at)
    now = as_utc(now) or utcnow()
    return (now - reference).total_seconds() > max_age_seconds


def freshness(
    fetched_at: datetime | None,
    source_time: datetime | date | None = None,
    kind: str = "volcano",
) -> dict[str, Any]:
    """Blok wajib untuk setiap respons data kebencanaan (Plan §9)."""
    max_age = current_app.config["STALE_THRESHOLDS"].get(
        kind, current_app.config["STALE_THRESHOLDS"]["volcano"]
    )
    return {
        "source": SOURCE_NAME,
        "source_url": current_app.config.get("MAGMA_BASE_URL"),
        "source_time": iso(source_time),
        "fetched_at": iso(fetched_at),
        "stale": is_stale(fetched_at, max_age),
        "disclaimer": SOURCE_DISCLAIMER,
    }


def disaster_response(
    data: Any,
    fetched_at: datetime | None,
    source_time: datetime | date | None = None,
    kind: str = "volcano",
    **extra: Any,
):
    payload = {"data": data, **freshness(fetched_at, source_time, kind)}
    payload.update(extra)
    return jsonify(payload)


def error(message: str, status: int = 400, **extra: Any):
    body = {"error": message}
    body.update(extra)
    return jsonify(body), status


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(a))


def get_magma_client():
    from .magma.client import MagmaClient

    client = current_app.extensions.get("magma_client")
    if client is None:
        client = MagmaClient(current_app.config)
        current_app.extensions["magma_client"] = client
    return client
