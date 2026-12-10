"""Endpoint jalur, kondisi cuaca, dan perbandingan (Plan §9).

Perbaikan penting di lapisan ini:
- titik prakiraan diambil paralel (bounded) agar request tidak menunggu 4
  panggilan HTTP berurutan;
- semua waktu prakiraan dinormalisasi ke UTC sebelum dibandingkan dengan
  `start`, sehingga jendela waktu tidak bergeser 7 jam;
- elevasi puncak/basecamp diambil dari cache MAGMA (`Volcano`), bukan dari
  `Mountain` yang tidak menyimpan elevasi;
- ambang suhu puncak hanya diterapkan pada titik puncak.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from flask import Blueprint, current_app, jsonify, request

from ..decision.gate import evaluate
from ..extensions import db, limiter
from ..models import Mountain, Poi, Trail, Volcano
from ..utils import error, freshness, is_stale, iso, parse_datetime, utcnow
from ..weather import WeatherError, forecast
from .compare import compare
from .exposure import points_from_rows, summarize

bp = Blueprint("trails", __name__)

MAX_WINDOW_HOURS = 72


def _volcano(trail: Trail) -> Volcano | None:
    """Gunung MAGMA untuk jalur ini (kode dari `Mountain.magma_code`)."""
    if not trail.mountain or not trail.mountain.magma_code:
        return None
    return Volcano.query.filter_by(code=trail.mountain.magma_code).first()


def _crater(trail: Trail) -> tuple[float, float] | None:
    volcano = _volcano(trail)
    if volcano is None or volcano.latitude is None or volcano.longitude is None:
        return None
    return (volcano.latitude, volcano.longitude)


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
    payload["exposure"] = summarize(points_from_rows(points), crater=_crater(trail))
    payload["exposure_computed_at"] = iso(points[0].computed_at) if points else None
    return jsonify({"data": payload})


def _pick_points(trail: Trail):
    """Ambil basecamp/tengah/puncak dari geometri + elevasi cache MAGMA."""
    coords = []
    for item in trail.geometry or []:
        try:
            if isinstance(item, dict):
                lat, lon = item.get("lat"), item.get("lon")
            else:
                lat, lon = item[0], item[1]
            if lat is not None and lon is not None:
                coords.append((float(lat), float(lon)))
        except (TypeError, ValueError, IndexError):
            continue
    if not coords:
        return []

    volcano = _volcano(trail)
    summit = volcano.elevation_m if volcano else None
    ascent = trail.ascent_m or 0
    base = max(0.0, summit - ascent) if summit is not None else None
    middle = ((base or 0) + summit) / 2 if base is not None and summit is not None else None
    return [
        ("basecamp", coords[0], base),
        ("tengah", coords[len(coords) // 2], middle),
        ("puncak", coords[-1], summit),
    ]


def _window(points: list[dict], start, hours: int) -> list[dict]:
    end = start + timedelta(hours=hours)
    selected = []
    for point in points:
        moment = parse_datetime(str(point.get("time"))) if point.get("time") else None
        if moment is None or start <= moment < end:
            selected.append(point)
    return selected


def _classify(rules, hours: list[dict], is_summit: bool) -> dict:
    if is_summit:
        return rules.classify_window(hours)
    # Suhu puncak tidak boleh dipakai menilai basecamp/tengah.
    prepared = [{**hour, "summit_temp_c": None} for hour in hours]
    return rules.classify_window(prepared)


def _weather_source(data: dict, threshold: int) -> dict:
    return {
        "name": data["source"],
        "attribution": data["attribution"],
        "attribution_url": data["attribution_url"],
        "fetched_at": iso(data["fetched_at"]),
        "stale": bool(data.get("stale") if data.get("stale") is not None else is_stale(data["fetched_at"], threshold)),
        "last_error": data.get("error"),
    }


def _trail_weather(trail: Trail, start, hours: int) -> dict:
    rules = current_app.extensions["weather_rules"]
    app = current_app._get_current_object()
    threshold_openmeteo = current_app.config["STALE_THRESHOLDS"]["weather_openmeteo"]
    threshold_bmkg = current_app.config["STALE_THRESHOLDS"]["weather_bmkg"]
    workers = max(1, int(current_app.config.get("WEATHER_FETCH_WORKERS", 4)))

    picks = _pick_points(trail)
    volcano = _volcano(trail)
    offset = 7
    if volcano and isinstance(volcano.raw, dict):
        offset = int((volcano.raw.get("since") or {}).get("timezone_type") or 7)

    def fetch(label, lat, lon, elevation, source):
        # Setiap thread mendapat app context sendiri (sesi DB per thread).
        with app.app_context():
            if source == "openmeteo":
                return forecast(
                    "openmeteo",
                    point_key=f"trail:{trail.id}:{label}",
                    latitude=lat,
                    longitude=lon,
                    elevation_m=elevation,
                )
            return forecast(
                "bmkg",
                point_key=trail.bmkg_adm4,
                utc_offset_hours=offset,
            )

    jobs = [
        (label, (lat, lon), elevation, "openmeteo")
        for label, (lat, lon), elevation in picks
    ]
    if trail.bmkg_adm4:
        jobs.append(("wilayah BMKG (adm4)", (None, None), None, "bmkg"))

    entries: list[dict] = []
    sources: dict[str, dict] = {}
    errors: list[str] = []
    worst = None
    worst_severity = -1

    with ThreadPoolExecutor(max_workers=min(workers, len(jobs) or 1)) as pool:
        futures = [
            (
                label,
                (lat, lon),
                elevation,
                source,
                pool.submit(fetch, label, lat, lon, elevation, source),
            )
            for label, (lat, lon), elevation, source in jobs
        ]
        for label, (lat, lon), elevation, source, future in futures:
            try:
                data = future.result()
            except WeatherError as exc:
                errors.append(f"{label}: {exc}")
                continue

            threshold = threshold_bmkg if source == "bmkg" else threshold_openmeteo
            sources[data["source"]] = _weather_source(data, threshold)
            hourly = _window(data["points"], start, hours)
            classified = _classify(rules, hourly, is_summit=(label == "puncak"))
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

    if not entries and errors:
        raise WeatherError("; ".join(errors))

    return {
        "class": worst,
        "severity": worst_severity if worst_severity >= 0 else None,
        "points": entries,
        "sources": list(sources.values()),
        "errors": errors,
        "window_hours": hours,
        "rules_version": rules.version,
        "thresholds_note": "Ambang tim KALDERA, bukan standar resmi BMKG/PVMBG.",
    }


@bp.get("/api/trails/<int:trail_id>/conditions")
@limiter.limit("30 per minute")
def trail_conditions(trail_id: int):
    trail = db.session.get(Trail, trail_id)
    if trail is None:
        return error("Jalur tidak ditemukan.", 404)

    hours = request.args.get("hours", default=24, type=int)
    if not 1 <= hours <= MAX_WINDOW_HOURS:
        return error(f"hours harus antara 1 dan {MAX_WINDOW_HOURS}.", 422)

    start = parse_datetime(request.args.get("start")) or utcnow()
    now = utcnow()
    if start < now - timedelta(days=7) or start > now + timedelta(days=14):
        return error("start harus dalam rentang 7 hari lalu sampai 14 hari ke depan.", 422)

    volcano = _volcano(trail)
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
            weather = _trail_weather(trail, start, hours)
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
                "window_hours": hours,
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
    if len(ids) > 5:
        return error("Maksimal lima jalur per perbandingan.", 422)

    trails = Trail.query.filter(Trail.id.in_(ids)).all()
    if len(trails) < 2:
        return error("Salah satu jalur tidak ditemukan.", 404)
    order = {trail_id: index for index, trail_id in enumerate(ids)}
    trails.sort(key=lambda trail: order.get(trail.id, 99))

    counts = dict(
        db.session.query(Poi.trail_id, db.func.count())
        .filter(Poi.trail_id.in_(ids), Poi.kind == "evacuation")
        .group_by(Poi.trail_id)
        .all()
    )
    craters = {}
    for trail in trails:
        crater = _crater(trail)
        if crater is not None:
            craters[trail.mountain_id] = crater
    return jsonify({"data": compare(trails, counts, craters=craters)})
