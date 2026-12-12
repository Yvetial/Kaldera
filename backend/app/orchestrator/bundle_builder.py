"""Penyusun paket offline KALDERA: cuaca pendukung + risiko hipotermia per pos.

`official_magma` diteruskan apa adanya dari cache MAGMA/PVMBG. Model hipotermia
hanya menulis ke `supporting_weather` dan `trails[].segment_hypothermia_risk`.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from ..ml.features import DISCLAIMER, WEATHER_SOURCE
from ..ml.predictor import ModelNotReady, load_artifact
from ..services.weather_client import WeatherClient, WeatherClientError
from ..utils import iso

WIB = timezone(timedelta(hours=7))
MAX_CHECKPOINTS = 5
MAX_RISK_HOURS = 12
DEFAULT_HOURS = 24


def _coords(geometry) -> list[tuple[float, float]]:
    coords: list[tuple[float, float]] = []
    for item in geometry or []:
        try:
            if isinstance(item, dict):
                lat, lon = item.get("lat"), item.get("lon")
            else:
                lat, lon = item[0], item[1]
            if lat is not None and lon is not None:
                coords.append((float(lat), float(lon)))
        except (TypeError, ValueError, IndexError):
            continue
    return coords


def trail_checkpoints(trail, volcano, pois=()) -> list[dict[str, Any]]:
    """Ambil <=5 titik sepanjang geometri dengan elevasi terinterpolasi.

    Posisi memakai fraksi jarak geometri; nama diambil dari POI terdekat bila
    tersedia, selain itu "Pos n"/"Puncak".
    """
    coords = _coords(getattr(trail, "geometry", None))
    if not coords:
        return []

    summit = float(getattr(volcano, "elevation_m", None) or 0) or None
    ascent = float(getattr(trail, "ascent_m", None) or 0)
    base = max(0.0, summit - ascent) if summit else 1200.0
    if summit is None:
        summit = base + ascent or 3000.0

    fractions = [0.0, 0.25, 0.5, 0.75, 1.0][:MAX_CHECKPOINTS]
    indexes = [min(len(coords) - 1, round(fraction * (len(coords) - 1))) for fraction in fractions]
    # Deduplikasi sambil mempertahankan urutan (geometri bisa pendek).
    seen: set[int] = set()
    unique: list[int] = []
    for index in indexes:
        if index not in seen:
            seen.add(index)
            unique.append(index)
    indexes = unique

    poi_names = []
    for poi in pois or ():
        name = getattr(poi, "name", None)
        lat, lon = getattr(poi, "latitude", None), getattr(poi, "longitude", None)
        if name and lat is not None and lon is not None:
            poi_names.append((str(name), float(lat), float(lon)))

    checkpoints = []
    for order, index in enumerate(indexes):
        fraction = index / max(1, len(coords) - 1)
        lat, lon = coords[index]
        elevation = base + (summit - base) * fraction
        if order == len(indexes) - 1 and len(indexes) > 1:
            name = "Puncak"
        else:
            name = f"Pos {order + 1}"

        best: tuple[float, str] | None = None
        for poi_name, poi_lat, poi_lon in poi_names:
            distance = (poi_lat - lat) ** 2 + (poi_lon - lon) ** 2
            if best is None or distance < best[0]:
                best = (distance, poi_name)
        if best is not None and best[0] <= 0.0004:
            name = best[1]

        checkpoints.append(
            {
                "name": name,
                "lat": lat,
                "lon": lon,
                "elevation_m": round(float(elevation), 1),
                "fraction": fraction,
                "is_open_ridge": 1 if elevation > 2600.0 else 0,
            }
        )
    return checkpoints


def _window(hourly: list[dict[str, Any]], hours: int) -> list[dict[str, Any]]:
    now = datetime.now(WIB).replace(minute=0, second=0, microsecond=0)
    end = now + timedelta(hours=hours)
    selected = []
    for row in hourly:
        try:
            moment = datetime.fromisoformat(str(row.get("time")))
        except (TypeError, ValueError):
            continue
        if moment.tzinfo is None:
            moment = moment.replace(tzinfo=WIB)
        if now <= moment < end:
            selected.append(row)
    return selected or hourly[:hours]


def _official_magma(volcano) -> dict[str, Any]:
    if volcano is None:
        return {
            "available": False,
            "source": "MAGMA Indonesia, PVMBG",
            "note": "Status resmi MAGMA belum tersedia di cache.",
        }
    return {
        "available": True,
        "source": "MAGMA Indonesia, PVMBG",
        "attribution": "Badan Geologi / PVMBG",
        "code": volcano.code,
        "name": volcano.name,
        "level": volcano.level,
        "level_label": volcano.level_label,
        "level_since": volcano.level_since.isoformat() if volcano.level_since else None,
        "fetched_at": iso(volcano.fetched_at),
        "note": (
            "Nilai status diteruskan apa adanya dari MAGMA/PVMBG. "
            "Analisis KALDERA tidak mengubah level, KRB, atau ZKGT."
        ),
    }


def build_bundle(
    *,
    mountain,
    trails,
    volcano,
    pois_by_trail: dict[int, list],
    hours: int = DEFAULT_HOURS,
    client: WeatherClient | None = None,
    model: dict[str, Any] | None = None,
) -> dict[str, Any]:
    hours = max(1, min(int(hours), 72))
    risk_hours = min(hours, MAX_RISK_HOURS)
    client = client or WeatherClient()
    artifact = model
    model_error: str | None = None
    if artifact is None:
        try:
            artifact = load_artifact()
        except ModelNotReady as exc:
            model_error = str(exc)
            artifact = None

    supporting_points: list[dict[str, Any]] = []
    trail_payloads: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    primary_hourly: list[dict[str, Any]] = []

    forecast_cache: dict[tuple[float, float, float], dict[str, Any]] = {}
    for trail in trails:
        checkpoints = trail_checkpoints(
            trail, volcano, pois_by_trail.get(getattr(trail, "id", 0), [])
        )
        risk_rows: list[dict[str, Any]] = []
        trail_error: str | None = None

        for checkpoint in checkpoints:
            if artifact is None or not checkpoints:
                break
            key = (
                round(checkpoint["lat"], 3),
                round(checkpoint["lon"], 3),
                round(checkpoint["elevation_m"] / 100.0) * 100.0,
            )
            try:
                if key not in forecast_cache:
                    forecast_cache[key] = client.forecast(
                        latitude=checkpoint["lat"],
                        longitude=checkpoint["lon"],
                        elevation_m=checkpoint["elevation_m"],
                    )
                weather = forecast_cache[key]
            except WeatherClientError as exc:
                trail_error = str(exc)
                errors.append({"trail": getattr(trail, "name", ""), "error": str(exc)})
                break

            hourly = _window(weather.get("hourly") or [], risk_hours)
            if hourly and not primary_hourly:
                primary_hourly = hourly
            if not hourly:
                continue

            elevation = float(checkpoint["elevation_m"])
            ascent = float(getattr(trail, "ascent_m", None) or 0)
            climb_hours = min(8.0, max(0.5, ascent / 300.0))
            exposure_start = 0.5 + climb_hours * float(checkpoint["fraction"])
            grid_elevation = weather.get("elevation_m")

            for index, hour in enumerate(hourly):
                if hour.get("temp_c") is None:
                    continue
                try:
                    prediction = _predict(
                        artifact,
                        checkpoint_name=checkpoint["name"],
                        elevation_m=elevation,
                        hour=hour,
                        grid_elevation=grid_elevation,
                        exposure_hours=exposure_start + 0.75 * index,
                        is_open_ridge=checkpoint["is_open_ridge"],
                    )
                except (ValueError, KeyError) as exc:
                    trail_error = f"Prediksi gagal: {type(exc).__name__}"
                    break
                risk_rows.append(prediction)
                if len(risk_rows) >= MAX_CHECKPOINTS * risk_hours:
                    break

            if trail_error:
                break

        if checkpoints:
            reference = checkpoints[0]
            try:
                weather = forecast_cache.get(
                    (
                        round(reference["lat"], 3),
                        round(reference["lon"], 3),
                        round(reference["elevation_m"] / 100.0) * 100.0,
                    )
                )
                if weather:
                    supporting_points.append(
                        {
                            "trail_id": getattr(trail, "id", None),
                            "checkpoint_name": reference["name"],
                            "elevation_m": reference["elevation_m"],
                            "source": weather["source"],
                            "attribution": weather["attribution"],
                            "attribution_url": weather["attribution_url"],
                            "cached": weather.get("cached", False),
                            "stale": weather.get("stale", False),
                            "hourly": _window(weather.get("hourly") or [], hours),
                        }
                    )
            except (KeyError, TypeError):
                pass

        trail_payloads.append(
            {
                "id": getattr(trail, "id", None),
                "name": getattr(trail, "name", None),
                "distance_km": getattr(trail, "distance_km", None),
                "ascent_m": getattr(trail, "ascent_m", None),
                "segment_hypothermia_risk": risk_rows,
                "hypothermia_model": "HGB v1.0",
                "model_available": artifact is not None,
                "error": trail_error,
                "disclaimer": DISCLAIMER,
            }
        )

    # Gunung tanpa jalur terkurasi tetap mendapat analisis puncak supaya paket
    # offline tidak kosong: status MAGMA + cuaca + risiko di titik puncak.
    summit_analysis = None
    if not trail_payloads and volcano is not None and volcano.latitude is not None:
        summit_analysis = _summit_analysis(
            artifact,
            volcano=volcano,
            client=client,
            hours=hours,
            risk_hours=risk_hours,
            errors=errors,
        )
        if summit_analysis and summit_analysis.get("hourly"):
            primary_hourly = summit_analysis["hourly"]

    return {
        "mountain": {
            "id": getattr(mountain, "id", None),
            "name": getattr(mountain, "name", None),
            "magma_code": getattr(mountain, "magma_code", None),
            "package_version": getattr(mountain, "package_version", None),
        },
        "official_magma": _official_magma(volcano),
        "supporting_weather": {
            "source": WEATHER_SOURCE,
            "attribution": "Weather data by Open-Meteo.com",
            "attribution_url": "https://open-meteo.com/",
            "hours": hours,
            "hourly": primary_hourly,
            "points": supporting_points,
            "hypothermia_model": {
                "algorithm": "HistGradientBoostingClassifier",
                "version": (artifact or {}).get("model_version"),
                "available": artifact is not None,
                "macro_f1_test": (artifact or {}).get("macro_f1_test"),
                "error": model_error,
            },
            "hypothermia_disclaimer": DISCLAIMER,
            "errors": errors,
        },
        "trails": trail_payloads,
        "summit_analysis": summit_analysis,
        "analysis_disclaimer": DISCLAIMER,
    }


def _summit_analysis(
    artifact: dict[str, Any] | None,
    *,
    volcano,
    client: WeatherClient,
    hours: int,
    risk_hours: int,
    errors: list[dict[str, str]],
) -> dict[str, Any] | None:
    """Cuaca + risiko di puncak untuk gunung yang belum punya jalur terkurasi."""
    latitude = getattr(volcano, "latitude", None)
    longitude = getattr(volcano, "longitude", None)
    if latitude is None or longitude is None:
        return None
    elevation = float(getattr(volcano, "elevation_m", None) or 0.0)
    try:
        weather = client.forecast(
            latitude=latitude, longitude=longitude, elevation_m=elevation
        )
    except WeatherClientError as exc:
        errors.append({"trail": "Puncak", "error": str(exc)})
        return None

    hourly = _window(weather.get("hourly") or [], hours)
    risk_rows: list[dict[str, Any]] = []
    if artifact is not None:
        grid_elevation = weather.get("elevation_m")
        for index, hour in enumerate(_window(weather.get("hourly") or [], risk_hours)):
            if hour.get("temp_c") is None:
                continue
            try:
                risk_rows.append(
                    _predict(
                        artifact,
                        checkpoint_name="Puncak",
                        elevation_m=elevation,
                        hour=hour,
                        grid_elevation=grid_elevation,
                        exposure_hours=1.0 + 0.5 * index,
                        is_open_ridge=1 if elevation > 2600.0 else 0,
                    )
                )
            except (ValueError, KeyError):
                break

    return {
        "trail_id": None,
        "checkpoint_name": "Puncak",
        "elevation_m": elevation,
        "source": weather["source"],
        "attribution": weather["attribution"],
        "attribution_url": weather["attribution_url"],
        "cached": weather.get("cached", False),
        "stale": weather.get("stale", False),
        "hourly": hourly,
        "segment_hypothermia_risk": risk_rows,
        "model_available": artifact is not None,
    }


def _predict(
    artifact: dict[str, Any],
    *,
    checkpoint_name: str,
    elevation_m: float,
    hour: dict[str, Any],
    grid_elevation: float | None,
    exposure_hours: float,
    is_open_ridge: int,
) -> dict[str, Any]:
    from ..ml.predictor import predict_segment_risk

    forecast = {
        "temp_c": hour.get("temp_c"),
        "wind_kmh": hour.get("wind_kmh") or 0.0,
        "rain_mm": hour.get("rain_mm") or 0.0,
        "humidity_pct": hour.get("humidity_pct"),
        "elevation_m": grid_elevation,
    }
    return predict_segment_risk(
        checkpoint_name=checkpoint_name,
        forecast_time=hour.get("time"),
        elevation_m=elevation_m,
        forecast=forecast,
        exposure_hours=exposure_hours,
        is_open_ridge=is_open_ridge,
        artifact=artifact,
    )
