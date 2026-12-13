"""Lapisan geospasial MAGMA untuk peta (F: layer peta beranda).

Semua fitur berasal dari cache MAGMA/PVMBG di basis data: gempa bumi
(`/api/v2/earthquake-tsunami`), laporan gerakan tanah (`/api/v2/ground-movement`),
status gunung (`/api/v2/volcano/list`), dan notis VONA/VEN terakhir. Backend tidak
memanggil MAGMA saat request; worker yang mengisi cache.

Tidak ada fitur yang menyatakan daerah "aman": lapisan ini hanya menampilkan
lokasi kejadian dan status resmi apa adanya.
"""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

from ..extensions import db
from ..models import RemoteRecord, VenEvent, Volcano, VonaNotice
from ..utils import freshness, iso, parse_datetime

bp = Blueprint("geo", __name__)

KINDS = {
    "quake": "earthquake",
    "ground": "ground_movement",
}
DEFAULT_LIMIT = 200
MAX_LIMIT = 800


def _limit() -> int:
    value = request.args.get("limit", default=DEFAULT_LIMIT, type=int)
    return max(1, min(value or DEFAULT_LIMIT, MAX_LIMIT))


def _f(value) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number


def _quake_features(limit: int) -> list[dict]:
    rows = (
        RemoteRecord.query.filter_by(kind="quake")
        .order_by(RemoteRecord.occurred_at.desc().nullslast())
        .limit(limit)
        .all()
    )
    features = []
    for row in rows:
        payload = row.payload if isinstance(row.payload, dict) else {}
        lat, lon = _f(payload.get("latitude")), _f(payload.get("longitude"))
        if lat is None or lon is None:
            continue
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {
                    "layer": "quake",
                    "id": row.ref,
                    "title": row.title,
                    "magnitude": _f(payload.get("magnitude")),
                    "depth_km": _f(payload.get("kedalaman")),
                    "place": payload.get("lokasi"),
                    "tsunami_potential": payload.get("berpotensi_tsunami"),
                    "occurred_at": iso(row.occurred_at),
                    "fetched_at": iso(row.fetched_at),
                },
            }
        )
    return features


def _ground_features(limit: int) -> list[dict]:
    rows = (
        RemoteRecord.query.filter_by(kind="ground")
        .order_by(RemoteRecord.occurred_at.desc().nullslast())
        .limit(limit)
        .all()
    )
    features = []
    for row in rows:
        payload = row.payload if isinstance(row.payload, dict) else {}
        lat, lon = _f(payload.get("latitude")), _f(payload.get("longitude"))
        if lat is None or lon is None:
            continue
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {
                    "layer": "ground",
                    "id": row.ref,
                    "title": row.title,
                    "regency": payload.get("kabupaten_kota"),
                    "province": payload.get("provinsi"),
                    "occurred_at": iso(row.occurred_at),
                    "fetched_at": iso(row.fetched_at),
                },
            }
        )
    return features


def _volcano_features() -> tuple[list[dict], object]:
    """Semua gunung MAGMA + notis VONA/VEN terakhir sebagai properti."""
    volcanoes = Volcano.query.order_by(Volcano.name).all()
    vona_rows = (
        VonaNotice.query.order_by(VonaNotice.issued_utc.desc().nullslast()).limit(400).all()
    )
    ven_rows = (
        VenEvent.query.order_by(VenEvent.local_datetime.desc().nullslast()).limit(400).all()
    )
    latest_vona: dict[str, VonaNotice] = {}
    for row in vona_rows:
        if row.volcano_code and row.volcano_code not in latest_vona:
            latest_vona[row.volcano_code] = row
    latest_ven: dict[str, VenEvent] = {}
    for row in ven_rows:
        if row.volcano_code and row.volcano_code not in latest_ven:
            latest_ven[row.volcano_code] = row

    features = []
    stamps = []
    for volcano in volcanoes:
        lat, lon = _f(volcano.latitude), _f(volcano.longitude)
        if lat is None or lon is None:
            continue
        if volcano.fetched_at:
            stamps.append(volcano.fetched_at)
        vona = latest_vona.get(volcano.code)
        ven = latest_ven.get(volcano.code)
        features.append(
            {
                "type": "Feature",
                "geometry": {"type": "Point", "coordinates": [lon, lat]},
                "properties": {
                    "layer": "volcano",
                    "code": volcano.code,
                    "name": volcano.name,
                    "province": volcano.province,
                    "elevation_m": volcano.elevation_m,
                    "level": volcano.level,
                    "level_label": volcano.level_label,
                    "level_since": iso(volcano.level_since),
                    "fetched_at": iso(volcano.fetched_at),
                    "vona_color_code": vona.color_code if vona else None,
                    "vona_issued_at": iso(vona.issued_utc) if vona else None,
                    "ven_level_label": ven.level_label if ven else None,
                    "ven_local_datetime": iso(ven.local_datetime) if ven else None,
                },
            }
        )
    latest = max(stamps) if stamps else None
    return features, latest


@bp.get("/api/geo/hazards")
def hazards_layer():
    """FeatureCollection GeoJSON untuk lapisan peta MAGMA."""
    limit = _limit()
    requested = (request.args.get("layers") or "quake,ground,volcano").lower()
    wanted = {item.strip() for item in requested.split(",") if item.strip()}

    features: list[dict] = []
    if "volcano" in wanted:
        volcano_features, volcano_fetched = _volcano_features()
        features.extend(volcano_features)
    else:
        volcano_fetched = None
    if "quake" in wanted or "earthquake" in wanted:
        features.extend(_quake_features(limit))
    if "ground" in wanted or "ground_movement" in wanted:
        features.extend(_ground_features(limit))

    kind = request.args.get("kind") or "hazard"
    config = current_app.config["STALE_THRESHOLDS"]
    if kind not in config:
        kind = "hazard"
    return jsonify(
        {
            "data": {"type": "FeatureCollection", "features": features},
            "layers": sorted(wanted),
            "count": len(features),
            **freshness(volcano_fetched, kind=kind),
        }
    )


@bp.get("/api/geo/near")
def near():
    """Kejadian MAGMA di sekitar satu titik (dipakai analisis per gunung)."""
    lat, lon = _f(request.args.get("lat")), _f(request.args.get("lon"))
    if lat is None or lon is None:
        return jsonify({"error": "Parameter lat dan lon wajib."}), 422
    radius_km = request.args.get("radius_km", default=150, type=int)
    radius_km = max(10, min(radius_km or 150, 1000))
    days = request.args.get("days", default=90, type=int)
    days = max(1, min(days or 90, 730))

    from datetime import timedelta

    from ..utils import haversine_m, utcnow

    cutoff = utcnow() - timedelta(days=days)
    out = []
    for kind, label in KINDS.items():
        rows = (
            RemoteRecord.query.filter_by(kind=kind)
            .filter(RemoteRecord.occurred_at >= cutoff)
            .all()
        )
        for row in rows:
            payload = row.payload if isinstance(row.payload, dict) else {}
            plat, plon = _f(payload.get("latitude")), _f(payload.get("longitude"))
            if plat is None or plon is None:
                continue
            distance = haversine_m(lat, lon, plat, plon)
            if distance > radius_km * 1000:
                continue
            out.append(
                {
                    "kind": label,
                    "id": row.ref,
                    "title": row.title,
                    "magnitude": _f(payload.get("magnitude")),
                    "depth_km": _f(payload.get("kedalaman")),
                    "distance_km": round(distance / 1000, 1),
                    "occurred_at": iso(row.occurred_at),
                }
            )
    out.sort(key=lambda item: (item["occurred_at"] or ""), reverse=True)
    return jsonify(
        {
            "data": out[:20],
            "counts": {
                "earthquake": sum(1 for item in out if item["kind"] == "earthquake"),
                "ground_movement": sum(1 for item in out if item["kind"] == "ground_movement"),
            },
            "window_days": days,
            "radius_km": radius_km,
            **freshness(None if not out else parse_datetime(out[0]["occurred_at"]), kind="hazard"),
        }
    )
