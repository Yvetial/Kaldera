"""Klien Open-Meteo Forecast API (per jam, koreksi ketinggian built-in).

Atribusi wajib: "Weather data by Open-Meteo.com" dengan tautan.
Data CC BY 4.0. Pemakaian gratis hanya untuk non-komersial.
"""

from __future__ import annotations

import httpx

from ..utils import utcnow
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


class OpenMeteoClient:
    def __init__(self, config):
        self.base_url = config["OPENMETEO_BASE_URL"]
        self.cache_seconds = config["WEATHER_CACHE_SECONDS"]
        self.timeout = config["MAGMA_TIMEOUT_SECONDS"]

    def forecast(
        self,
        point_key: str,
        latitude: float,
        longitude: float,
        elevation_m: float | None = None,
        forecast_days: int = 3,
    ) -> dict:
        key = f"openmeteo:{point_key}"
        row = cached_row(SOURCE, key, self.cache_seconds)
        if row is not None:
            return self._result(row.payload, row.fetched_at, cached=True)

        params = {
            "latitude": latitude,
            "longitude": longitude,
            "hourly": ",".join(HOURLY_FIELDS),
            "timezone": "Asia/Jakarta",
            "forecast_days": forecast_days,
        }
        if elevation_m is not None:
            params["elevation"] = elevation_m

        try:
            response = httpx.get(self.base_url, params=params, timeout=self.timeout)
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise WeatherError(
                f"Open-Meteo tidak dapat dihubungi: {type(exc).__name__}"
            ) from None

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

    def normalize(self, payload: dict) -> list[dict]:
        hourly = payload.get("hourly") or {}
        times = hourly.get("time") or []
        points = []
        for index, time_value in enumerate(times):
            def value(field):
                series = hourly.get(field) or []
                return series[index] if index < len(series) else None

            points.append(
                {
                    "time": time_value,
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

    def _result(self, payload: dict, fetched_at, cached: bool) -> dict:
        return {
            "source": "Open-Meteo",
            "attribution": ATTRIBUTION,
            "attribution_url": ATTRIBUTION_URL,
            "points": payload.get("points", []),
            "fetched_at": fetched_at,
            "issued_at": None,
            "cached": cached,
            "note": "Prakiraan per jam dengan koreksi ketinggian.",
            "as_of": utcnow(),
        }
