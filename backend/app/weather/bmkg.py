"""Klien BMKG Open Data (prakiraan per 3 jam, per kode wilayah adm4).

Syarat: wajib mencantumkan BMKG sebagai sumber. Endpoint dibatasi 60 permintaan
per menit per IP, jadi hasil selalu lewat cache backend.

Nama field di bawah mengikuti respons BMKG yang lazim, tetapi WAJIB diverifikasi
ulang terhadap dokumentasi sebelum dipakai di demo (Plan §5.2).
"""

from __future__ import annotations

import httpx

from ..utils import utcnow
from . import WeatherError, cached_row, store

SOURCE = "bmkg"
ATTRIBUTION = "Sumber: BMKG"
CACHE_KEY_PREFIX = "bmkg"


class BmkgClient:
    def __init__(self, config):
        self.base_url = config["BMKG_BASE_URL"]
        self.cache_seconds = config["WEATHER_CACHE_SECONDS"]
        self.timeout = config["MAGMA_TIMEOUT_SECONDS"]

    def forecast(self, adm4: str, elevation_m: float | None = None) -> dict:
        point_key = f"{CACHE_KEY_PREFIX}:{adm4}:{elevation_m or 0}"
        row = cached_row(SOURCE, point_key, self.cache_seconds)
        if row is not None:
            return self._result(row.payload, row.fetched_at, cached=True)

        try:
            response = httpx.get(
                self.base_url, params={"adm4": adm4}, timeout=self.timeout
            )
            response.raise_for_status()
            payload = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise WeatherError(f"BMKG tidak dapat dihubungi: {type(exc).__name__}") from None

        normalized = {"points": self.normalize(payload, elevation_m), "raw": payload}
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

    def normalize(self, payload: dict, elevation_m: float | None = None) -> list[dict]:
        points = []
        for day in payload.get("data") or []:
            for group in day.get("cuaca") or []:
                entries = group if isinstance(group, list) else [group]
                for entry in entries:
                    if not isinstance(entry, dict):
                        continue
                    points.append(
                        {
                            "time": entry.get("local_datetime") or entry.get("datetime"),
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

    def _result(self, payload: dict, fetched_at, cached: bool) -> dict:
        return {
            "source": "BMKG Open Data",
            "attribution": ATTRIBUTION,
            "attribution_url": "https://www.bmkg.go.id/",
            "points": payload.get("points", []),
            "fetched_at": fetched_at,
            "issued_at": None,
            "cached": cached,
            "note": "Prakiraan 3 hari per 3 jam; waktu lokal gunung.",
            "as_of": utcnow(),
        }
