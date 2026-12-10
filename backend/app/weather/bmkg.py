"""Klien BMKG Open Data (prakiraan per 3 jam, per kode wilayah adm4).

Syarat: wajib mencantumkan BMKG sebagai sumber. Endpoint dibatasi 60 permintaan
per menit per IP, jadi hasil selalu lewat cache backend.

Waktu BMKG adalah waktu lokal (WIB/WITA/WIT). `forecast()` menerima offset zona
dari gunung yang bersangkutan dan menormalkan setiap titik ke ISO 8601 UTC,
supaya perbandingan jendela waktu dengan Open-Meteo tidak bergeser.
"""

from __future__ import annotations

from datetime import timedelta

import httpx

from .. import http as shared_http
from ..utils import is_stale, parse_datetime, utcnow
from . import WeatherError, cached_row, store

SOURCE = "bmkg"
ATTRIBUTION = "Sumber: BMKG"
CACHE_KEY_PREFIX = "bmkg"


def _to_utc(value: str | None, offset_hours: int) -> str | None:
    moment = parse_datetime(value)
    if moment is None:
        return value
    return (moment - timedelta(hours=offset_hours)).replace(microsecond=0).isoformat() + "Z"


class BmkgClient:
    def __init__(self, config):
        self.base_url = config["BMKG_BASE_URL"]
        self.cache_seconds = config["WEATHER_CACHE_SECONDS"]
        self.timeout = config["MAGMA_TIMEOUT_SECONDS"]
        self.stale_threshold = config["STALE_THRESHOLDS"]["weather_bmkg"]
        self.allow_stale = config.get("WEATHER_STALE_FALLBACK", True)

    def forecast(
        self, adm4: str, elevation_m: float | None = None, utc_offset_hours: int = 7
    ) -> dict:
        point_key = f"{CACHE_KEY_PREFIX}:v2:{adm4}:{elevation_m or 0}:{utc_offset_hours}"
        row = cached_row(SOURCE, point_key, self.cache_seconds)
        if row is not None:
            return self._result(row.payload, row.fetched_at, cached=True)

        try:
            response = shared_http.client().get(
                self.base_url, params={"adm4": adm4}, timeout=self.timeout
            )
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            fallback = self._fallback(point_key, exc)
            if fallback is not None:
                return fallback
            raise WeatherError(f"BMKG tidak dapat dihubungi: {type(exc).__name__}") from None

        normalized = {
            "points": self.normalize(payload, utc_offset_hours),
            "raw": payload,
        }
        if not normalized["points"]:
            raise WeatherError("Respons BMKG tidak memuat titik prakiraan.")
        row = store(
            SOURCE,
            point_key,
            latitude=None,
            longitude=None,
            elevation_m=elevation_m,
            payload=normalized,
        )
        return self._result(normalized, row.fetched_at, cached=False)

    def _fallback(self, point_key: str, exc: Exception) -> dict | None:
        if not self.allow_stale:
            return None
        old = cached_row(SOURCE, point_key, 0, allow_stale=True)
        if old is None:
            return None
        return self._result(
            old.payload,
            old.fetched_at,
            cached=True,
            stale=True,
            error=type(exc).__name__,
        )

    def normalize(self, payload: dict, utc_offset_hours: int = 7) -> list[dict]:
        points = []
        for day in payload.get("data") or []:
            for group in day.get("cuaca") or []:
                entries = group if isinstance(group, list) else [group]
                for entry in entries:
                    if not isinstance(entry, dict):
                        continue
                    local_time = entry.get("local_datetime") or entry.get("datetime")
                    points.append(
                        {
                            "time": _to_utc(local_time, utc_offset_hours),
                            "local_time": local_time,
                            "temperature_c": entry.get("t"),
                            "humidity_pct": entry.get("hu"),
                            "rain_mm": entry.get("tp"),
                            "rain_probability": None,
                            "wind_speed_kmh": entry.get("ws"),
                            "wind_gust_kmh": None,
                            "cloud_cover_pct": entry.get("tcc"),
                            "visibility_m": entry.get("vs"),
                            "weather_code": None,
                            "description": entry.get("weather_desc"),
                        }
                    )
        points.sort(key=lambda item: item["time"] or "")
        return points

    def _result(
        self,
        payload: dict,
        fetched_at,
        cached: bool,
        stale: bool | None = None,
        error: str | None = None,
    ) -> dict:
        return {
            "source": "BMKG Open Data",
            "attribution": ATTRIBUTION,
            "attribution_url": "https://www.bmkg.go.id/",
            "points": payload.get("points", []),
            "fetched_at": fetched_at,
            "issued_at": None,
            "cached": cached,
            "stale": is_stale(fetched_at, self.stale_threshold) if stale is None else stale,
            "error": error,
            "note": "Prakiraan 3 hari per 3 jam; waktu dinormalkan ke UTC.",
            "as_of": utcnow(),
        }
