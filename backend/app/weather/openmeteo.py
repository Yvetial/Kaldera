"""Klien Open-Meteo Forecast API (per jam, koreksi ketinggian built-in).

Atribusi wajib: "Weather data by Open-Meteo.com" dengan tautan.
Data CC BY 4.0. Pemakaian gratis hanya untuk non-komersial.

Waktu diminta dalam UTC (`timezone=UTC`) dan dinormalkan ke ISO 8601 UTC agar
konsisten dengan BMKG dan dengan jendela waktu `start`. Bila panggilan gagal,
cache lama dipakai dengan `stale=True` (stale-if-error) supaya panel cuaca tidak
hilang; umur data tetap terlihat oleh klien.
"""

from __future__ import annotations

import httpx

from .. import http as shared_http
from ..utils import is_stale, parse_datetime, utcnow
from . import WeatherError, cached_row, store

SOURCE = "openmeteo"
ATTRIBUTION = "Weather data by Open-Meteo.com"
ATTRIBUTION_URL = "https://open-meteo.com/"
HOURLY_FIELDS = [
    "temperature_2m",
    "precipitation",
    "precipitation_probability",
    "wind_speed_10m",
    "wind_gusts_10m",
    "cloud_cover",
    "visibility",
    "weather_code",
]


def _utc_iso(value: str | None) -> str | None:
    moment = parse_datetime(value)
    if moment is None:
        return value
    return moment.replace(microsecond=0).isoformat() + "Z"


class OpenMeteoClient:
    def __init__(self, config):
        self.base_url = config["OPENMETEO_BASE_URL"]
        self.cache_seconds = config["WEATHER_CACHE_SECONDS"]
        self.timeout = config["MAGMA_TIMEOUT_SECONDS"]
        self.stale_threshold = config["STALE_THRESHOLDS"]["weather_openmeteo"]
        self.allow_stale = config.get("WEATHER_STALE_FALLBACK", True)

    def forecast(
        self,
        point_key: str,
        latitude: float,
        longitude: float,
        elevation_m: float | None = None,
        forecast_days: int = 3,
    ) -> dict:
        key = f"openmeteo:v2:{point_key}"
        row = cached_row(SOURCE, key, self.cache_seconds)
        if row is not None:
            return self._result(row.payload, row.fetched_at, cached=True)

        params = {
            "latitude": latitude,
            "longitude": longitude,
            "hourly": ",".join(HOURLY_FIELDS),
            "timezone": "UTC",
            "forecast_days": forecast_days,
        }
        if elevation_m is not None:
            params["elevation"] = elevation_m

        try:
            response = shared_http.client().get(
                self.base_url, params=params, timeout=self.timeout
            )
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            fallback = self._fallback(key, exc)
            if fallback is not None:
                return fallback
            status = getattr(getattr(exc, "response", None), "status_code", None)
            reason = f"HTTP {status}" if status else type(exc).__name__
            raise WeatherError(f"Open-Meteo tidak dapat dihubungi: {reason}") from None

        normalized = {"points": self.normalize(payload), "raw": payload}
        if not normalized["points"]:
            raise WeatherError("Respons Open-Meteo tidak memuat titik prakiraan.")
        row = store(
            SOURCE,
            key,
            latitude=latitude,
            longitude=longitude,
            elevation_m=elevation_m,
            payload=normalized,
        )
        return self._result(normalized, row.fetched_at, cached=False)

    def _fallback(self, key: str, exc: Exception) -> dict | None:
        if not self.allow_stale:
            return None
        old = cached_row(SOURCE, key, 0, allow_stale=True)
        if old is None:
            return None
        return self._result(
            old.payload,
            old.fetched_at,
            cached=True,
            stale=True,
            error=type(exc).__name__,
        )

    def normalize(self, payload: dict) -> list[dict]:
        hourly = payload.get("hourly") or {}
        times = hourly.get("time") or []
        points = []
        for index, time_value in enumerate(times):
            def value(field, index=index):
                series = hourly.get(field) or []
                return series[index] if index < len(series) else None

            points.append(
                {
                    "time": _utc_iso(time_value),
                    "temperature_c": value("temperature_2m"),
                    "rain_mm": value("precipitation"),
                    "rain_probability": value("precipitation_probability"),
                    "wind_speed_kmh": value("wind_speed_10m"),
                    "wind_gust_kmh": value("wind_gusts_10m"),
                    "cloud_cover_pct": value("cloud_cover"),
                    "visibility_m": value("visibility"),
                    "weather_code": value("weather_code"),
                    "description": None,
                }
            )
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
            "source": "Open-Meteo",
            "attribution": ATTRIBUTION,
            "attribution_url": ATTRIBUTION_URL,
            "points": payload.get("points", []),
            "fetched_at": fetched_at,
            "issued_at": None,
            "cached": cached,
            "stale": is_stale(fetched_at, self.stale_threshold) if stale is None else stale,
            "error": error,
            "note": "Prakiraan per jam dengan koreksi ketinggian; waktu UTC.",
            "as_of": utcnow(),
        }
