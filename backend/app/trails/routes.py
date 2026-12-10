"""Endpoint jalur, kondisi cuaca, dan perbandingan (Plan §9)."""

from __future__ import annotations

from datetime import timedelta

from flask import Blueprint, current_app, jsonify, request

from ..decision.gate import evaluate
from ..extensions import db
from ..models import Mountain, Poi, Trail, Volcano
from ..utils import error, freshness, is_stale, iso, parse_datetime, utcnow
from ..weather import WeatherError, forecast
from .compare import compare

bp = Blueprint("trails", __name__)


def _find_mountain(value: str | None):
    if not value:
        return None
    if value.isdigit():
        return db.session.get(Mountain, int(value))
    return Mountain.query.filter(db.func.lower(Mountain.name) == value.strip().lower()).first()


def _trail_payload(trail: Trail) -> dict:
    return {
        "id": trail.id,
        "name": trail.name,
        "mountain": trail.mountain.name if trail.mountain else None,
        "magma_code": trail.mountain.magma_code if trail.mountain else None,
        "geometry": trail.geometry or [],
        "distance_km": trail.distance_km,
        "ascent_m": trail.ascent_m,
        "data_source": trail.data_source,
        "verified_at": trail.verified_at.isoformat() if trail.verified_at else None,
        "closed_by_manager": bool(trail.closed_by_manager),
        "closed_reason": trail.closed_reason,
        "closed_at": iso(trail.closed_at),
    }


@bp.get("/api/trails")
def list_trails():
    query = Trail.query
    mountain = _find_mountain(request.args.get("mountain"))
    if request.args.get("mountain") and mountain is None:
        return error("Gunung tidak ditemukan.", 404)
    if mountain is not None:
        query = query.filter_by(mountain_id=mountain.id)
    trails = query.order_by(Trail.name).all()
    return jsonify(
        {
            "data": [_trail_payload(trail) for trail in trails],
            "source": "Data jalur KALDERA (OSM/GPX kurasi), bukan data MAGMA.",
            "note": "Tanggal verifikasi dan sumber data wajib ditampilkan.",
        }
    )


@bp.get("/api/trails/<int:trail_id>")
def trail_detail(trail_id: int):
    trail = db.session.get(Trail, trail_id)
    if trail is None:
        return error("Jalur tidak ditemukan.", 404)

    points = trail.exposure_points.order_by("point_index").all()
    pois = Poi.query.filter_by(trail_id=trail.id).all()
    payload = _trail_payload(trail)
    payload["exposure_points"] = [
        {
            "index": point.point_index,
            "lat": point.latitude,
            "lon": point.longitude,
            "krb_level": point.krb_level,
            "ground_movement_zone": point.ground_movement_zone,
        }
        for point in points
    ]
    payload["pois"] = [
        {
            "kind": poi.kind,
            "name": poi.name,
            "lat": poi.latitude,
            "lon": poi.longitude,
            "validation_status": poi.validation_status,
            "source": poi.source,
        }
        for poi in pois
    ]
    payload["exposure_computed_at"] = iso(points[0].computed_at) if points else None
    return jsonify({"data": payload})


def _pick_points(trail: Trail):
    geometry = trail.geometry or []
    coords = []
    for item in geometry:
        if isinstance(item, dict):
            lat, lon = item.get("lat"), item.get("lon")
        else:
            lat, lon = item[0], item[1]
        if lat is not None and lon is not None:
            coords.append((float(lat), float(lon)))
    if not coords:
        return []

    summit = trail.mountain.elevation_m if trail.mountain else None
    base = summit - trail.ascent_m if summit and trail.ascent_m else None
    middle = (base + summit) / 2 if base is not None and summit else None
    picks = [
        ("basecamp", coords[0], base),
        ("tengah", coords[len(coords) // 2], middle),
        ("puncak", coords[-1], summit),
    ]
    return picks


def _window(points: list[dict], start, hours: int = 24) -> list[dict]:
    end = start + timedelta(hours=hours)
    selected = []
    for point in points:
        moment = parse_datetime(str(point.get("time"))) if point.get("time") else None
        if moment is None or start <= moment < end:
            selected.append(point)
    return selected


def _trail_weather(trail: Trail, start) -> dict:
    rules = current_app.extensions["weather_rules"]
    entries = []
    sources: dict[str, dict] = {}
    errors: list[str] = []
    worst = None
    worst_severity = -1

    for label, (lat, lon), elevation in _pick_points(trail):
        try:
            data = forecast(
                "openmeteo",
                point_key=f"trail:{trail.id}:{label}",
                latitude=lat,
                longitude=lon,
                elevation_m=elevation,
            )
        except WeatherError as exc:
            errors.append(f"{label}: {exc}")
            continue

        hourly = _window(data["points"], start)
        classified = rules.classify_window(hourly)
        sources[data["source"]] = {
            "name": data["source"],
            "attribution": data["attribution"],
            "attribution_url": data["attribution_url"],
            "fetched_at": iso(data["fetched_at"]),
            "stale": is_stale(
                data["fetched_at"],
                current_app.config["STALE_THRESHOLDS"]["weather_openmeteo"],
            ),
        }
        entries.append(
            {
                "position": label,
                "lat": lat,
                "lon": lon,
                "elevation_m": elevation,
                "source": data["source"],
                "class": classified["class"],
                "severity": classified["severity"],
                "hourly": classified["hours"],
            }
        )
        severity = classified["severity"]
        if severity is not None and severity > worst_severity:
            worst, worst_severity = classified["class"], severity

    if trail.bmkg_adm4:
        try:
            data = forecast("bmkg", point_key=trail.bmkg_adm4)
            hourly = _window(data["points"], start)
            classified = rules.classify_window(hourly)
            sources[data["source"]] = {
                "name": data["source"],
                "attribution": data["attribution"],
                "attribution_url": data["attribution_url"],
                "fetched_at": iso(data["fetched_at"]),
                "stale": is_stale(
                    data["fetched_at"],
                    current_app.config["STALE_THRESHOLDS"]["weather_bmkg"],
                ),
            }
            entries.append(
                {
                    "position": "wilayah BMKG (adm4)",
                    "lat": None,
                    "lon": None,
                    "elevation_m": None,
                    "source": data["source"],
                    "class": classified["class"],
                    "severity": classified["severity"],
                    "hourly": classified["hours"],
                }
            )
            severity = classified["severity"]
            if severity is not None and severity > worst_severity:
                worst, worst_severity = classified["class"], severity
        except WeatherError as exc:
            errors.append(f"BMKG: {exc}")

    if not entries and errors:
        raise WeatherError("; ".join(errors))

    return {
        "class": worst,
        "severity": worst_severity if worst_severity >= 0 else None,
        "points": entries,
        "sources": list(sources.values()),
        "errors": errors,
        "rules_version": rules.version,
        "thresholds_note": "Ambang tim KALDERA, bukan standar resmi BMKG/PVMBG.",
    }


@bp.get("/api/trails/<int:trail_id>/conditions")
def trail_conditions(trail_id: int):
    trail = db.session.get(Trail, trail_id)
    if trail is None:
        return error("Jalur tidak ditemukan.", 404)

    start = parse_datetime(request.args.get("start")) or utcnow()
    volcano = None
    if trail.mountain and trail.mountain.magma_code:
        volcano = Volcano.query.filter_by(code=trail.mountain.magma_code).first()

    stale = (
        volcano is None
        or is_stale(
            volcano.fetched_at,
            current_app.config["STALE_THRESHOLDS"]["volcano"],
        )
    )

    weather = None
    weather_error = None
    if current_app.config["WEATHER_ENABLED"]:
        try:
            weather = _trail_weather(trail, start)
        except WeatherError as exc:
            weather_error = str(exc)
    else:
        weather_error = "Fitur cuaca dimatikan (WEATHER_ENABLED=false)."

    gate = evaluate(
        level=volcano.level if volcano else None,
        level_label=volcano.level_label if volcano else None,
        level_since=volcano.level_since if volcano else None,
        fetched_at=volcano.fetched_at if volcano else None,
        stale=stale,
        path_closed=bool(trail.closed_by_manager),
        closed_reason=trail.closed_reason,
        closed_at=trail.closed_at,
        closed_source="Pengelola jalur KALDERA",
        weather_class=weather["class"] if weather else None,
    )

    return jsonify(
        {
            "data": {
                "trail": _trail_payload(trail),
                "start": iso(start),
                "gate": gate,
                "weather": weather,
                "weather_error": weather_error,
                "weather_enabled": bool(current_app.config["WEATHER_ENABLED"]),
                **freshness(
                    volcano.fetched_at if volcano else None,
                    volcano.level_since if volcano else None,
                    "volcano",
                ),
            }
        }
    )


@bp.get("/api/compare")
def compare_trails():
    raw = request.args.get("trails", "")
    ids = []
    for chunk in raw.split(","):
        chunk = chunk.strip()
        if chunk.isdigit():
            ids.append(int(chunk))
    if len(ids) < 2:
        return error("Sertakan minimal dua id jalur, mis. ?trails=1,2", 400)

    trails = Trail.query.filter(Trail.id.in_(ids)).all()
    if len(trails) < 2:
        return error("Salah satu jalur tidak ditemukan.", 404)
    order = {trail_id: index for index, trail_id in enumerate(ids)}
    trails.sort(key=lambda trail: order.get(trail.id, 99))

    counts = {
        trail.id: Poi.query.filter_by(trail_id=trail.id, kind="evacuation").count()
        for trail in trails
    }
    return jsonify({"data": compare(trails, counts)})
