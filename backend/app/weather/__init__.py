"""Lapisan cuaca KALDERA.

Semua panggilan ke BMKG/Open-Meteo lewat backend dan disimpan di cache. Setiap
hasil membawa atribusi sumber; tidak ada hasil cuaca yang boleh menaikkan
status resmi MAGMA (lihat `decision/gate.py`).

Cache diperbarui di tempat (satu baris per sumber+titik), dan bila sumber sedang
gagal, data lama masih bisa disajikan dengan penanda `stale` (stale-if-error)
alih-alih menghilangkan panel cuaca sama sekali.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from flask import current_app

from ..extensions import db
from ..models import WeatherCache
from ..utils import is_stale, utcnow


class WeatherError(Exception):
    """Sumber cuaca tidak dapat dihubungi atau membalas data tak terpakai."""


def cached_row(
    source: str, point_key: str, max_age_seconds: int, allow_stale: bool = False
) -> WeatherCache | None:
    row = (
        WeatherCache.query.filter_by(source=source, point_key=point_key)
        .order_by(WeatherCache.fetched_at.desc())
        .first()
    )
    if row and (allow_stale or not is_stale(row.fetched_at, max_age_seconds)):
        return row
    return None


def store(
    source: str,
    point_key: str,
    latitude: float | None,
    longitude: float | None,
    elevation_m: float | None,
    payload: dict,
    fetched_at: datetime | None = None,
    issued_at: datetime | None = None,
) -> WeatherCache:
    row = WeatherCache.query.filter_by(source=source, point_key=point_key).first()
    if row is None:
        row = WeatherCache(source=source, point_key=point_key)
        db.session.add(row)
    row.latitude = latitude
    row.longitude = longitude
    row.elevation_m = elevation_m
    row.payload = payload
    row.issued_at = issued_at
    row.fetched_at = fetched_at or utcnow()
    db.session.commit()
    return row


def prune_cache(days: int = 14) -> int:
    """Buang cache cuaca yang tidak disentuh lagi (titik/jalur dihapus)."""
    cutoff = utcnow() - timedelta(days=days)
    deleted = (
        WeatherCache.query.filter(WeatherCache.fetched_at < cutoff)
        .delete(synchronize_session=False)
    )
    db.session.commit()
    return int(deleted)


def forecast(source: str, point_key: str, **kwargs) -> dict:
    """Ambil prakiraan per jam dari cache atau sumbernya."""
    if source == "bmkg":
        from .bmkg import BmkgClient

        return BmkgClient(current_app.config).forecast(point_key, **kwargs)
    if source == "openmeteo":
        from .openmeteo import OpenMeteoClient

        return OpenMeteoClient(current_app.config).forecast(point_key, **kwargs)
    raise WeatherError(f"Sumber cuaca tidak dikenal: {source}")


def stale_flag(fetched_at: datetime | None, kind: str = "weather_bmkg") -> bool:
    threshold = current_app.config["STALE_THRESHOLDS"][kind]
    return is_stale(fetched_at, threshold)
