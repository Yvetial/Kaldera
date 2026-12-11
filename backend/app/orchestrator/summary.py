"""Ringkasan risiko hipotermia satu gunung untuk kartu beranda.

Versi ringan dari `build_bundle`: satu prakiraan per jalur (pos tertinggi) dan
beberapa jam pertama saja. Dipakai hover card; paket offline tetap memakai
`build_bundle`. `official_magma` tidak disentuh di sini.
"""

from __future__ import annotations

from typing import Any

from ..ml.features import DISCLAIMER, WEATHER_SOURCE
from ..ml.predictor import ModelNotReady, load_artifact, predict_segment_risk
from ..services.weather_client import WeatherClient, WeatherClientError
from ..utils import iso, utcnow
from .bundle_builder import _window, trail_checkpoints

SUMMARY_HOURS_DEFAULT = 6


def _worst(rows: list[dict[str, Any]]) -> dict[str, Any] | None:
    if not rows:
        return None
    return max(rows, key=lambda row: (row["hypothermia_risk_code"], row["confidence"]))


def _trail_risk(trail, volcano, pois, hours, client, artifact):
    checkpoints = trail_checkpoints(trail, volcano, pois)
    if not checkpoints:
        return None, "Jalur belum punya geometri; risiko belum bisa dihitung."
    summit = checkpoints[-1]
    try:
        weather = client.forecast(
            latitude=summit["lat"],
            longitude=summit["lon"],
            elevation_m=summit["elevation_m"],
        )
    except WeatherClientError as exc:
        return None, str(exc)

    hourly = _window(weather.get("hourly") or [], hours)
    ascent = float(getattr(trail, "ascent_m", None) or 0)
    climb_hours = min(8.0, max(0.5, ascent / 300.0))
    rows: list[dict[str, Any]] = []
    for index, hour in enumerate(hourly):
        if hour.get("temp_c") is None:
            continue
        rows.append(
            predict_segment_risk(
                checkpoint_name=summit["name"],
                forecast_time=hour.get("time"),
                elevation_m=float(summit["elevation_m"]),
                forecast={
                    "temp_c": hour.get("temp_c"),
                    "wind_kmh": hour.get("wind_kmh") or 0.0,
                    "rain_mm": hour.get("rain_mm") or 0.0,
                    "humidity_pct": hour.get("humidity_pct"),
                    "elevation_m": weather.get("elevation_m"),
                },
                exposure_hours=0.5 + climb_hours,
                is_open_ridge=summit["is_open_ridge"],
                artifact=artifact,
            )
        )
    return _worst(rows), None


def build_hypothermia_summary(
    *,
    mountain,
    trails,
    volcano,
    pois_by_trail: dict[int, list],
    hours: int = SUMMARY_HOURS_DEFAULT,
    client: WeatherClient | None = None,
    model: dict[str, Any] | None = None,
) -> dict[str, Any]:
    hours = max(1, min(int(hours), 12))
    client = client or WeatherClient()
    artifact = model
    model_error = None
    if artifact is None:
        try:
            artifact = load_artifact()
        except ModelNotReady as exc:
            model_error = str(exc)
            artifact = None

    per_trail: list[dict[str, Any]] = []
    for trail in trails:
        risk, error = (None, model_error or "Model tidak tersedia.")
        if artifact is not None:
            risk, error = _trail_risk(
                trail,
                volcano,
                pois_by_trail.get(getattr(trail, "id", 0), []),
                hours,
                client,
                artifact,
            )
        per_trail.append(
            {
                "id": getattr(trail, "id", None),
                "name": getattr(trail, "name", None),
                "risk": risk,
                "error": error,
            }
        )

    if not per_trail and volcano is not None and artifact is not None:
        risk, error = _summit_risk(volcano, hours, client, artifact)
        per_trail.append(
            {
                "id": None,
                "name": "Puncak (estimasi)",
                "risk": risk,
                "error": error,
                "estimated": True,
            }
        )

    candidates = [item["risk"] for item in per_trail if item["risk"]]
    worst = _worst([row for row in candidates if row])
    if worst is not None:
        owner = next(
            item["name"] for item in per_trail if item["risk"] is worst
        )
        worst = {**worst, "trail_name": owner}

    return {
        "mountain": {
            "id": getattr(mountain, "id", None),
            "name": getattr(mountain, "name", None),
            "magma_code": getattr(mountain, "magma_code", None),
        },
        "hours": hours,
        "risk": worst,
        "trails": per_trail,
        "model_available": artifact is not None,
        "weather_source": WEATHER_SOURCE,
        "note": None if worst is not None else "Risiko hipotermia belum tersedia.",
        "disclaimer": DISCLAIMER,
        "generated_at": iso(utcnow()),
    }

def _summit_risk(volcano, hours, client, artifact):
    """Estimasi satu titik untuk gunung tanpa geometri jalur terdaftar."""
    lat = getattr(volcano, "latitude", None)
    lon = getattr(volcano, "longitude", None)
    if lat is None or lon is None:
        return None, "Koordinat gunung belum tersedia; risiko belum bisa dihitung."
    elevation = float(getattr(volcano, "elevation_m", None) or 3000.0)
    try:
        weather = client.forecast(latitude=lat, longitude=lon, elevation_m=elevation)
    except WeatherClientError as exc:
        return None, str(exc)
    hourly = _window(weather.get("hourly") or [], hours)
    rows = []
    for hour in hourly:
        if hour.get("temp_c") is None:
            continue
        rows.append(
            predict_segment_risk(
                checkpoint_name="Puncak (estimasi)",
                forecast_time=hour.get("time"),
                elevation_m=elevation,
                forecast={
                    "temp_c": hour.get("temp_c"),
                    "wind_kmh": hour.get("wind_kmh") or 0.0,
                    "rain_mm": hour.get("rain_mm") or 0.0,
                    "humidity_pct": hour.get("humidity_pct"),
                    "elevation_m": weather.get("elevation_m"),
                },
                exposure_hours=2.0,
                is_open_ridge=1 if elevation > 2600.0 else 0,
                artifact=artifact,
            )
        )
    return _worst(rows), None

