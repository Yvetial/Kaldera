"""Klien prakiraan cuaca per jam Open-Meteo dengan cache SQLite lokal.

Sumber: Open-Meteo (CC-BY 4.0). Hanya empat variabel yang dipakai model
hipotermia: temperature_2m, wind_speed_10m, precipitation,
relative_humidity_2m. Tidak ada API proprietary.
"""

from __future__ import annotations

import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

import httpx

from ..ml.features import WEATHER_ATTRIBUTION, WEATHER_ATTRIBUTION_URL, WEATHER_SOURCE

HOURLY_FIELDS = (
    "temperature_2m",
    "wind_speed_10m",
    "precipitation",
    "relative_humidity_2m",
)
DEFAULT_BASE_URL = "https://api.open-meteo.com/v1/forecast"
DEFAULT_CACHE_PATH = Path(__file__).resolve().parents[2] / ".cache" / "hypothermia_weather.sqlite3"
CACHE_SECONDS = 3 * 60 * 60


class WeatherClientError(RuntimeError):
    """Open-Meteo tidak dapat dihubungi dan tidak ada cache yang bisa dipakai."""


def _iso_local(value: str) -> str:
    text = str(value).strip()
    if not text:
        return text
    if "+" in text[10:] or text.endswith("Z"):
        return text
    if len(text) == 16:
        return text + ":00+07:00"
    return text + "+07:00"


class WeatherClient:
    def __init__(
        self,
        *,
        base_url: str = DEFAULT_BASE_URL,
        cache_path: str | Path = DEFAULT_CACHE_PATH,
        cache_seconds: int = CACHE_SECONDS,
        timeout: float = 12.0,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.base_url = base_url
        self.cache_path = Path(cache_path)
        self.cache_seconds = int(cache_seconds)
        self.timeout = float(timeout)
        self._transport = transport
        self._lock = threading.Lock()

    @classmethod
    def from_config(cls, config) -> "WeatherClient":
        return cls(
            base_url=config.get("OPENMETEO_BASE_URL", DEFAULT_BASE_URL),
            cache_path=config.get("HYPOTHERMIA_CACHE_DB", DEFAULT_CACHE_PATH),
            cache_seconds=int(config.get("HYPOTHERMIA_CACHE_SECONDS", CACHE_SECONDS)),
            timeout=float(config.get("MAGMA_TIMEOUT_SECONDS", 12)),
        )

    def _connect(self) -> sqlite3.Connection:
        self.cache_path.parent.mkdir(parents=True, exist_ok=True)
        connection = sqlite3.connect(self.cache_path, timeout=5)
        connection.execute(
            "CREATE TABLE IF NOT EXISTS forecast_cache ("
            " key TEXT PRIMARY KEY, fetched_at REAL NOT NULL, payload TEXT NOT NULL)"
        )
        return connection

    def _read_cache(self, key: str) -> tuple[dict[str, Any], float] | None:
        with self._lock:
            connection = self._connect()
            try:
                row = connection.execute(
                    "SELECT fetched_at, payload FROM forecast_cache WHERE key = ?", (key,)
                ).fetchone()
            finally:
                connection.close()
        if row is None:
            return None
        try:
            return json.loads(row[1]), float(row[0])
        except (TypeError, ValueError):
            return None

    def _write_cache(self, key: str, payload: dict[str, Any]) -> None:
        with self._lock:
            connection = self._connect()
            try:
                connection.execute(
                    "INSERT INTO forecast_cache (key, fetched_at, payload) VALUES (?, ?, ?) "
                    "ON CONFLICT(key) DO UPDATE SET fetched_at=excluded.fetched_at, payload=excluded.payload",
                    (key, time.time(), json.dumps(payload, ensure_ascii=False)),
                )
                connection.commit()
            finally:
                connection.close()

    def forecast(
        self,
        *,
        latitude: float,
        longitude: float,
        elevation_m: float | None = None,
        forecast_days: int = 3,
    ) -> dict[str, Any]:
        key = (
            f"openmeteo:{float(latitude):.3f}:{float(longitude):.3f}:"
            f"{'' if elevation_m is None else round(float(elevation_m))}:{int(forecast_days)}"
        )
        cached = self._read_cache(key)
        if cached is not None:
            payload, fetched_at = cached
            if time.time() - fetched_at <= self.cache_seconds:
                return self._result(payload, cached=True, fetched_at=fetched_at)

        try:
            payload = self._fetch(latitude, longitude, elevation_m, forecast_days)
        except (httpx.HTTPError, ValueError, KeyError) as exc:
            if cached is not None:
                payload, fetched_at = cached
                return self._result(
                    payload, cached=True, stale=True, fetched_at=fetched_at,
                    error=type(exc).__name__,
                )
            raise WeatherClientError(
                f"Open-Meteo tidak dapat dihubungi: {type(exc).__name__}"
            ) from exc

        self._write_cache(key, payload)
        return self._result(payload, cached=False, fetched_at=time.time())

    def _fetch(
        self,
        latitude: float,
        longitude: float,
        elevation_m: float | None,
        forecast_days: int,
    ) -> dict[str, Any]:
        params: dict[str, Any] = {
            "latitude": float(latitude),
            "longitude": float(longitude),
            "hourly": ",".join(HOURLY_FIELDS),
            "timezone": "Asia/Jakarta",
            "forecast_days": int(forecast_days),
        }
        if elevation_m is not None:
            params["elevation"] = round(float(elevation_m))
        with httpx.Client(timeout=self.timeout, transport=self._transport) as client:
            response = client.get(self.base_url, params=params)
            response.raise_for_status()
            payload = response.json()
        if not isinstance(payload, dict) or not (payload.get("hourly") or {}).get("time"):
            raise ValueError("Respons Open-Meteo tidak memuat data per jam.")
        return payload

    def _result(
        self,
        payload: dict[str, Any],
        *,
        cached: bool,
        fetched_at: float,
        stale: bool = False,
        error: str | None = None,
    ) -> dict[str, Any]:
        hourly = payload.get("hourly") or {}
        times = hourly.get("time") or []

        def series(name: str) -> list[Any]:
            values = hourly.get(name)
            return values if isinstance(values, list) else []

        temperature = series("temperature_2m")
        wind = series("wind_speed_10m")
        rain = series("precipitation")
        humidity = series("relative_humidity_2m")

        rows = []
        for index, moment in enumerate(times):
            rows.append(
                {
                    "time": _iso_local(moment),
                    "temp_c": temperature[index] if index < len(temperature) else None,
                    "wind_kmh": wind[index] if index < len(wind) else None,
                    "rain_mm": rain[index] if index < len(rain) else None,
                    "humidity_pct": humidity[index] if index < len(humidity) else None,
                }
            )

        return {
            "source": WEATHER_SOURCE,
            "attribution": WEATHER_ATTRIBUTION,
            "attribution_url": WEATHER_ATTRIBUTION_URL,
            "elevation_m": payload.get("elevation", None),
            "hourly": rows,
            "cached": bool(cached),
            "stale": bool(stale),
            "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(fetched_at)),
            "error": error,
            "disclaimer": (
                "Indikator risiko cuaca & medan (analisis internal KALDERA). "
                "Bukan status resmi PVMBG."
            ),
        }
