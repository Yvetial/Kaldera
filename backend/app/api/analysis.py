"""Analisis realtime per gunung untuk semua gunung MAGMA.

Tujuan: kartu ringkas (beranda) dan halaman gunung bisa menampilkan analisis
KALDERA **tanpa** mensyaratkan jalur terkurasi. Titik acuan adalah puncak dari
cache MAGMA; bila gunung punya jalur, titik awal jalur terpanjang ikut dihitung.

Aturan yang tidak boleh dilanggar:
- status resmi MAGMA diteruskan apa adanya dan tidak pernah diubah analisis ini;
- tidak ada skor gabungan, tidak ada kata "aman";
- setiap angka cuaca membawa sumber + waktu + penanda kedaluwarsa;
- analisis hanya tersedia bila model hipotermia ada; bila tidak, `model_available`
  false dan UI wajib menampilkan "belum dinilai", bukan tebakan.
"""

from __future__ import annotations

import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from flask import Blueprint, current_app, jsonify, request

from ..decision.gate import evaluate
from ..extensions import db, limiter
from ..ml.features import DISCLAIMER, WEATHER_SOURCE
from ..ml.predictor import ModelNotReady, load_artifact, predict_segment_risk, risk_label
from ..models import Mountain, RemoteRecord, Trail, VarReport, VenEvent, Volcano, VonaNotice
from ..utils import error, freshness, haversine_m, iso, is_stale, parse_datetime, utcnow
from ..weather import WeatherError, forecast

bp = Blueprint("analysis", __name__)

MAX_HOURS = 24
DEFAULT_HOURS = 6
CACHE_SECONDS = 300
CACHE_LOCK = threading.Lock()
CACHE: dict[tuple[str, int], tuple[float, dict]] = {}
# Kooldown singkat setelah sumber cuaca gagal (mis. 429) supaya hover beruntun
# tidak membanjiri Open-Meteo; data MAGMA tetap disajikan tanpa cuaca.
WEATHER_COOLDOWN_SECONDS = 90
WEATHER_DOWN_UNTIL = 0.0
# Batasi request cuaca serentak: Open-Meteo berkuota dan tiap request memakai
# koneksi DB untuk cache.
_WEATHER_SLOTS = threading.Semaphore(4)
# Jumlah permintaan analisis yang boleh memegang sesi DB sekaligus.
_ANALYSIS_SLOTS = threading.Semaphore(12)
# Batas tunggu antrean analisis; lebih lama dari ini lebih baik dijawab ringkas.
_ANALYSIS_WAIT_SECONDS = 8

log = logging.getLogger(__name__)

def _weather_available() -> bool:
    return time.time() >= WEATHER_DOWN_UNTIL


def _mark_weather_down() -> None:
    global WEATHER_DOWN_UNTIL
    WEATHER_DOWN_UNTIL = time.time() + WEATHER_COOLDOWN_SECONDS


def _volcano(code: str) -> Volcano | None:
    return Volcano.query.filter(db.func.upper(Volcano.code) == code.upper()).first()


def _longest_trail(volcano: Volcano) -> Trail | None:
    mountain = Mountain.query.filter_by(magma_code=volcano.code).first()
    if mountain is None:
        return None
    return (
        Trail.query.filter_by(mountain_id=mountain.id)
        .order_by(Trail.distance_km.desc().nullslast())
        .first()
    )


def _geometry_points(trail: Trail | None) -> list[tuple[float, float]]:
    points = []
    for item in (trail.geometry if trail else None) or []:
        try:
            if isinstance(item, dict):
                lat, lon = item.get("lat"), item.get("lon")
            else:
                lat, lon = item[0], item[1]
            if lat is not None and lon is not None:
                points.append((float(lat), float(lon)))
        except (TypeError, ValueError, IndexError):
            continue
    return points


def _window(points: list[dict], hours: int) -> list[dict]:
    start = utcnow()
    end = start + timedelta(hours=hours)
    selected = []
    for point in points:
        moment = parse_datetime(str(point.get("time"))) if point.get("time") else None
        if moment is None or (start - timedelta(hours=1) <= moment < end):
            selected.append(point)
    return selected[:hours] or points[:hours]


def _checkpoint_risk(
    artifact: dict | None,
    *,
    name: str,
    elevation_m: float,
    hours: list[dict],
    grid_elevation: float | None,
    exposure_start: float,
) -> dict | None:
    if artifact is None or not hours:
        return None
    worst: dict | None = None
    for index, hour in enumerate(hours):
        if hour.get("temperature_c") is None:
            continue
        try:
            prediction = predict_segment_risk(
                checkpoint_name=name,
                forecast_time=str(hour.get("time")),
                elevation_m=float(elevation_m),
                forecast={
                    "temp_c": hour.get("temperature_c"),
                    "wind_kmh": hour.get("wind_speed_kmh") or 0.0,
                    "rain_mm": hour.get("rain_mm") or 0.0,
                    "humidity_pct": hour.get("humidity_pct"),
                    "elevation_m": grid_elevation,
                },
                exposure_hours=exposure_start + 0.5 * index,
                artifact=artifact,
            )
        except (ValueError, KeyError):
            continue
        if worst is None or prediction["hypothermia_risk_code"] > worst["hypothermia_risk_code"]:
            worst = prediction
    return worst


def _latest_magma(code: str) -> dict:
    var = (
        VarReport.query.filter_by(volcano_code=code)
        .order_by(VarReport.tanggal.desc().nullslast())
        .first()
    )
    ven = (
        VenEvent.query.filter_by(volcano_code=code)
        .order_by(VenEvent.local_datetime.desc().nullslast())
        .first()
    )
    vona = (
        VonaNotice.query.filter_by(volcano_code=code)
        .order_by(VonaNotice.issued_utc.desc().nullslast())
        .first()
    )
    thresholds = current_app.config["STALE_THRESHOLDS"]
    return {
        "latest_var": {
            "noticenumber": var.noticenumber,
            "tanggal": iso(var.tanggal),
            "stale": is_stale(var.fetched_at, thresholds["var"]),
        }
        if var
        else None,
        "latest_ven": {
            "local_datetime": iso(ven.local_datetime),
            "level_label": ven.level_label,
            "stale": is_stale(ven.fetched_at, thresholds["ven"]),
        }
        if ven
        else None,
        "latest_vona": {
            "color_code": vona.color_code,
            "issued_utc": iso(vona.issued_utc),
            "stale": is_stale(vona.fetched_at, thresholds["vona"]),
        }
        if vona
        else None,
    }


def _nearby(volcano: Volcano, days: int = 120) -> dict:
    if volcano.latitude is None or volcano.longitude is None:
        return {"earthquakes": 0, "ground_movements": 0, "nearest_km": None, "window_days": days}
    cutoff = utcnow() - timedelta(days=days)
    nearest: float | None = None
    counts = {"quake": 0, "ground": 0}
    for kind in ("quake", "ground"):
        rows = (
            RemoteRecord.query.filter_by(kind=kind)
            .filter(RemoteRecord.occurred_at >= cutoff)
            .all()
        )
        for row in rows:
            payload = row.payload if isinstance(row.payload, dict) else {}
            lat, lon = payload.get("latitude"), payload.get("longitude")
            try:
                lat, lon = float(lat), float(lon)
            except (TypeError, ValueError):
                continue
            distance = haversine_m(volcano.latitude, volcano.longitude, lat, lon) / 1000
            if distance > 150:
                continue
            counts[kind] += 1
            nearest = distance if nearest is None else min(nearest, distance)
    return {
        "earthquakes": counts["quake"],
        "ground_movements": counts["ground"],
        "nearest_km": round(nearest, 1) if nearest is not None else None,
        "window_days": days,
    }


def _analysis(code: str):
    volcano = _volcano(code)
    if volcano is None:
        return error("Gunung tidak ditemukan di cache MAGMA.", 404)

    hours = request.args.get("hours", default=DEFAULT_HOURS, type=int)
    hours = max(1, min(hours or DEFAULT_HOURS, MAX_HOURS))
    cache_key = (volcano.code, hours)
    now = utcnow().timestamp()
    with CACHE_LOCK:
        cached = CACHE.get(cache_key)
        if cached and now - cached[0] < CACHE_SECONDS:
            return jsonify(cached[1])

    trail = _longest_trail(volcano)
    points = _geometry_points(trail)
    summit_elevation = float(volcano.elevation_m or 0.0)
    summit = (volcano.latitude, volcano.longitude)

    checkpoints: list[tuple[str, tuple[float, float], float, bool]] = []
    if summit[0] is not None and summit[1] is not None:
        checkpoints.append(("Puncak", summit, summit_elevation, True))
    if points:
        start = points[0]
        base_elevation = max(0.0, summit_elevation - float(trail.ascent_m or 0))
        if haversine_m(start[0], start[1], summit[0] or 0, summit[1] or 0) > 300:
            checkpoints.append(("Titik awal jalur", start, base_elevation, False))

    weather_enabled = bool(current_app.config["WEATHER_ENABLED"])
    entries: list[dict] = []
    weather_error: str | None = None
    # Slot dibatasi: bila analisis lain sedang sibuk, respons tetap dikirim
    # dengan data MAGMA lengkap dan cuaca ditandai tidak tersedia (bukan 503).
    got_slot = False
    if not weather_enabled:
        weather_error = "Data cuaca belum tersedia."
    elif not _weather_available():
        weather_error = "Sumber cuaca sedang dibatasi; coba lagi beberapa menit."
    else:
        got_slot = _WEATHER_SLOTS.acquire(timeout=3)
        if not got_slot:
            weather_error = "Analisis cuaca sedang padat; coba lagi beberapa detik."
    try:
        if got_slot:
            app = current_app._get_current_object()

            def load(label, lat, lon, elevation):
                # Sesi DB per thread + konteks aplikasi (pola sama dengan trail routes).
                # Slot diambil sekali oleh pemanggil; jangan ambil lagi di sini
                # (semaphore yang sama akan saling menunggu sampai buntu).
                with app.app_context():
                    return forecast(
                        "openmeteo",
                        point_key=f"analysis:{volcano.code}:{label}",
                        latitude=lat,
                        longitude=lon,
                        elevation_m=elevation,
                    )

            with ThreadPoolExecutor(max_workers=1) as pool:
                futures = [
                    (label, (lat, lon), elevation, is_summit, pool.submit(load, label, lat, lon, elevation))
                    for label, (lat, lon), elevation, is_summit in checkpoints
                ]
                for label, (lat, lon), elevation, is_summit, future in futures:
                    try:
                        data = future.result()
                    except WeatherError as exc:
                        weather_error = str(exc)
                        # Kegagalan apa pun (429, jaringan, pool DB) memicu kooldown
                        # singkat agar permintaan berikutnya tidak menunggu lagi.
                        _mark_weather_down()
                        continue
                    except Exception as exc:  # noqa: BLE001 - cuaca jangan jatuhkan analisis
                        log.warning("Cuaca puncak gagal (%s): %s", volcano.code, exc)
                        weather_error = f"Sumber cuaca gagal sementara: {type(exc).__name__}."
                        _mark_weather_down()
                        continue
                    entries.append(
                        {
                            "label": label,
                            "latitude": lat,
                            "longitude": lon,
                            "elevation_m": elevation,
                            "is_summit": is_summit,
                            "hours": _window(data.get("points") or [], hours),
                            "source": data.get("source"),
                            "attribution": data.get("attribution"),
                            "attribution_url": data.get("attribution_url"),
                            "fetched_at": data.get("fetched_at") or iso(data.get("fetched_at")),
                            "stale": bool(data.get("stale")),
                            "error": data.get("error"),
                        }
                    )
    finally:
        if got_slot:
            _WEATHER_SLOTS.release()
    try:
        artifact = load_artifact()
    except ModelNotReady:
        artifact = None

    risks = []
    for entry in entries:
        risk = _checkpoint_risk(
            artifact,
            name=entry["label"],
            elevation_m=entry["elevation_m"],
            hours=entry["hours"],
            grid_elevation=None,
            exposure_start=1.0 if entry["is_summit"] else 0.5,
        )
        if risk:
            risks.append(risk)

    worst = None
    for risk in risks:
        if worst is None or risk["hypothermia_risk_code"] > worst["hypothermia_risk_code"]:
            worst = risk

    rules = current_app.extensions.get("weather_rules")
    summit_hours = next((entry["hours"] for entry in entries if entry["is_summit"]), [])
    classified = None
    if rules is not None and summit_hours:
        classified = rules.classify_window(
            [
                {
                    "temp_c": hour.get("temperature_c"),
                    "wind_kmh": hour.get("wind_speed_kmh"),
                    "rain_mm": hour.get("rain_mm"),
                    "time": hour.get("time"),
                }
                for hour in summit_hours
            ]
        )

    stale = is_stale(
        volcano.fetched_at, current_app.config["STALE_THRESHOLDS"]["volcano"]
    )
    gate = evaluate(
        level=volcano.level,
        level_label=volcano.level_label,
        level_since=volcano.level_since,
        fetched_at=volcano.fetched_at,
        stale=stale,
        weather_class=(classified or {}).get("class"),
    )

    nearest_hour = summit_hours[0] if summit_hours else {}
    payload = {
        "data": {
            "code": volcano.code,
            "name": volcano.name,
            "province": volcano.province,
            "elevation_m": volcano.elevation_m,
            "level": volcano.level,
            "level_label": volcano.level_label,
            "level_since": iso(volcano.level_since),
            "hours": hours,
            "gate": gate,
            "weather": {
                "class": (classified or {}).get("class"),
                "severity": (classified or {}).get("severity"),
                "rules_version": (classified or {}).get("rules_version"),
                "thresholds_note": (classified or {}).get("thresholds_note"),
                "now": {
                    "temperature_c": nearest_hour.get("temperature_c"),
                    "wind_speed_kmh": nearest_hour.get("wind_speed_kmh"),
                    "rain_mm": nearest_hour.get("rain_mm"),
                    "cloud_cover_pct": nearest_hour.get("cloud_cover_pct"),
                    "time": nearest_hour.get("time"),
                }
                if nearest_hour
                else None,
                "points": entries,
                "error": weather_error,
                "enabled": weather_enabled,
            },
            "kaldera": {
                "code": worst["hypothermia_risk_code"] if worst else None,
                "label": risk_label(worst["hypothermia_risk_code"]) if worst else None,
                "wind_chill_c": worst["effective_wind_chill_c"] if worst else None,
                "confidence": worst["confidence"] if worst else None,
                "forecast_time": worst["forecast_time"] if worst else None,
                "checkpoint": worst["checkpoint_name"] if worst else None,
                "factors": worst["primary_factors"] if worst else [],
                "model_available": artifact is not None,
                "disclaimer": DISCLAIMER,
            },
            "trail": (
                {
                    "id": trail.id,
                    "name": trail.name,
                    "distance_km": trail.distance_km,
                    "ascent_m": trail.ascent_m,
                    "data_source": trail.data_source,
                }
                if trail
                else None
            ),
            "trail_count": (
                Trail.query.filter_by(mountain_id=trail.mountain_id).count() if trail else 0
            ),
            "magma": {**_latest_magma(volcano.code), "nearby": _nearby(volcano)},
            "analysis_source": {
                "weather": WEATHER_SOURCE,
                "attribution": "Weather data by Open-Meteo.com",
                "attribution_url": "https://open-meteo.com/",
            },
            # Blok kesegaran wajib juga di dalam `data` agar klien yang hanya
            # membaca `data` tetap menampilkan sumber dan waktu.
            **freshness(volcano.fetched_at, volcano.level_since, "volcano"),
        },
        **freshness(volcano.fetched_at, volcano.level_since, "volcano"),
    }

    with CACHE_LOCK:
        CACHE[cache_key] = (now, payload)
    return jsonify(payload)


def _busy_payload(volcano: Volcano, hours: int) -> dict:
    """Payload ringkas saat seluruh slot analisis sedang terpakai.

    Hanya memakai baris gunung yang sudah dibaca dan daftar laporan terbaru
    (kueri kecil, terindeks) agar tidak menambah beban; tanpa geometri jalur,
    tanpa permintaan cuaca, tanpa pindai gempa sekitar. Bentuk payload tetap
    sama supaya klien tidak perlu jalur khusus.
    """
    stale = is_stale(volcano.fetched_at, current_app.config["STALE_THRESHOLDS"]["volcano"])
    gate = evaluate(
        level=volcano.level,
        level_label=volcano.level_label,
        level_since=volcano.level_since,
        fetched_at=volcano.fetched_at,
        stale=stale,
        weather_class=None,
    )
    reason = "Analisis cuaca sedang padat; data MAGMA tetap disajikan."
    return {
        "data": {
            "code": volcano.code,
            "name": volcano.name,
            "province": volcano.province,
            "elevation_m": volcano.elevation_m,
            "level": volcano.level,
            "level_label": volcano.level_label,
            "level_since": iso(volcano.level_since),
            "hours": hours,
            "gate": gate,
            "weather": {
                "class": None,
                "severity": None,
                "rules_version": None,
                "thresholds_note": None,
                "now": None,
                "points": [],
                "error": reason,
                "enabled": False,
            },
            "kaldera": {
                "code": None,
                "label": None,
                "wind_chill_c": None,
                "confidence": None,
                "forecast_time": None,
                "checkpoint": None,
                "factors": [],
                "model_available": False,
                "disclaimer": DISCLAIMER,
            },
            "trail": None,
            "trail_count": None,
            "magma": {**_latest_magma(volcano.code), "nearby": []},
            "analysis_source": {
                "weather": WEATHER_SOURCE,
                "attribution": "Weather data by Open-Meteo.com",
                "attribution_url": "https://open-meteo.com/",
            },
            "busy": True,
            **freshness(volcano.fetched_at, volcano.level_since, "volcano"),
        },
        **freshness(volcano.fetched_at, volcano.level_since, "volcano"),
        "note": reason,
    }

@bp.get("/api/volcanoes/<code>/analysis")
@limiter.limit("90 per minute")
def volcano_analysis(code: str):
    """Analisis realtime satu gunung.

    Slot diambil SEBELUM query pertama: permintaan yang mengantre tidak memegang
    koneksi DB, sehingga pool SQLAlchemy tidak habis saat banyak gunung diminta
    bersamaan. Sesi dibuang di akhir agar koneksi segera kembali ke pool.
    Bila seluruh slot terpakai, balasannya tetap 200 dalam bentuk ringkas
    (`busy: true`) supaya kartu hover tidak pernah menerima galat server.
    """
    hours = request.args.get("hours", default=DEFAULT_HOURS, type=int)
    hours = max(1, min(hours or DEFAULT_HOURS, MAX_HOURS))
    # 8 detik cukup untuk semua analisis normal (cuaca dibatasi 3 detik); lebih
    # dari itu lebih baik menjawab ringkas daripada menahan permintaan klien.
    if not _ANALYSIS_SLOTS.acquire(timeout=_ANALYSIS_WAIT_SECONDS):
        volcano = _volcano(code)
        if volcano is None:
            return error("Gunung tidak ditemukan di cache MAGMA.", 404)
        return jsonify(_busy_payload(volcano, hours))
    try:
        return _analysis(code)
    finally:
        db.session.remove()
        _ANALYSIS_SLOTS.release()