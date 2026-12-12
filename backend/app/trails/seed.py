"""Seed katalog jalur dari data OpenStreetMap (ODbL).

Katalog JSON dihasilkan sekali oleh `tools/build_trail_catalog.py` dari ekstrak
Overpass; berkas itu ikut di repo supaya seeding bisa diulang tanpa jaringan.
Setiap entri membawa sitasi sumber dan status verifikasi eksplisit:
tidak ada jalur OSM yang boleh tampil sebagai jalur resmi PVMBG/pengelola.

Bentuk katalog::

    {
      "attribution": "© OpenStreetMap contributors (ODbL 1.0)",
      "volcanoes": [
        {"code": "AGU", "name": "Agung", "trails": [
          {"name": "...", "kind": "osm", "geometry": [[lat, lon, elev], ...],
           "distance_km": 6.4, "ascent_m": 1520, "osm_ids": ["way/1"]}
        ]}
      ]
    }
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from ..extensions import db
from ..models import HikePlan, Mountain, Poi, Trail, TrailExposure, Volcano

DEFAULT_CATALOG = (
    Path(__file__).resolve().parents[2] / "data" / "trails" / "catalog.json"
)

SOURCE_BY_KIND = {
    "osm": "OpenStreetMap (ODbL 1.0) — jalur hiking, belum diverifikasi KALDERA",
    "osm_unnamed": "OpenStreetMap (ODbL 1.0) — rute tanpa nama, belum diverifikasi KALDERA",
    "derived": "Estimasi garis lurus dari akses OSM ke puncak — bukan jalur pendakian resmi",
}
DEFAULT_SOURCE = "Estimasi KALDERA — belum diverifikasi, bukan jalur resmi"


def load_catalog(path: str | Path | None = None) -> dict[str, Any]:
    target = Path(path) if path else DEFAULT_CATALOG
    if not target.is_file():
        raise FileNotFoundError(f"Katalog jalur tidak ditemukan: {target}")
    return json.loads(target.read_text(encoding="utf-8"))


def _bbox(points: list[list[float]], summit: tuple[float, float] | None) -> list[float]:
    lats = [point[0] for point in points]
    lons = [point[1] for point in points]
    if summit:
        lats.append(summit[0])
        lons.append(summit[1])
    return [min(lons), min(lats), max(lons), max(lats)]


def _upsert_mountain(entry: dict, volcano: Volcano | None) -> Mountain:
    row = Mountain.query.filter_by(name=entry["name"]).first()
    summit = (volcano.latitude, volcano.longitude) if volcano and volcano.latitude else None
    bbox = None
    for trail in entry.get("trails") or []:
        points = [point for point in trail.get("geometry") or [] if len(point) >= 2]
        if points:
            candidate = _bbox(points, summit)
            bbox = candidate if bbox is None else [
                min(bbox[0], candidate[0]),
                min(bbox[1], candidate[1]),
                max(bbox[2], candidate[2]),
                max(bbox[3], candidate[3]),
            ]
    if row is None:
        row = Mountain(name=entry["name"])
        db.session.add(row)
    row.magma_code = entry.get("code") or (volcano.code if volcano else row.magma_code)
    if bbox:
        row.bbox = bbox
    row.package_version = entry.get("version") or "osm-2026.12"
    db.session.flush()
    return row


def _ascent(points: list[list[float]]) -> float:
    """Tanjakan kumulatif dari profil (smoothing 3 titik, hanya kenaikan)."""
    heights = [point[2] if len(point) > 2 else None for point in points]
    smoothed: list[float | None] = []
    for index in range(len(heights)):
        window = [value for value in heights[max(0, index - 1) : index + 2] if value is not None]
        smoothed.append(sum(window) / len(window) if window else None)
    gain = 0.0
    for previous, current in zip(smoothed, smoothed[1:]):
        if previous is None or current is None:
            continue
        gain += max(0.0, current - previous)
    return round(gain, 1)



_NAME_NOISE = ("jalur pendakian", "jalur", "hiking trail", "trail", "track", "rute")


def _normalize_name(name: str) -> str:
    """Bentuk pembanding nama jalur (kata umum dilepas, huruf kecil)."""
    text = str(name or "").lower().strip()
    for word in _NAME_NOISE:
        text = text.replace(word, " ")
    return " ".join(text.split())


def _prepare_trail(item: dict, entry: dict, enrich: bool) -> dict | None:
    """Siapkan field `Trail` dari satu entri katalog; None bila geometri terlalu pendek."""
    raw_points = [
        [float(point[0]), float(point[1])]
        for point in item.get("geometry") or []
        if len(point) >= 2
    ]
    geometry_source = item.get("geometry") or []
    if enrich and raw_points and not any(len(point) > 2 for point in geometry_source):
        from .elevation import sample_points

        filled = _fill_gaps(raw_points, sample_points(raw_points, zoom=12))
        if filled is not None:
            item = {**item, "geometry": filled}
    geometry = [
        [round(float(point[0]), 5), round(float(point[1]), 5)]
        + ([round(float(point[2]), 1)] if len(point) > 2 and point[2] is not None else [])
        for point in item.get("geometry") or []
        if len(point) >= 2
    ]
    if len(geometry) < 2:
        return None
    return {
        "name": str(item.get("name") or f"Jalur {entry['name']}")[:160],
        "geometry": geometry,
        "distance_km": item.get("distance_km"),
        "ascent_m": _ascent(geometry) if len(geometry[0]) > 2 else item.get("ascent_m"),
        "data_source": SOURCE_BY_KIND.get(str(item.get("kind") or "osm"), DEFAULT_SOURCE),
        "bmkg_adm4": item.get("bmkg_adm4"),
    }


def _move_edge_pois(trail: Trail, geometry: list[list[float]], *, create: bool = False) -> None:
    """Selaraskan POI "Titik awal jalur" dan "Puncak" dengan geometri terbaru."""
    edges = (("checkpoint", "Titik awal jalur", geometry[0]), ("pos", "Puncak", geometry[-1]))
    for kind, name, point in edges:
        poi = Poi.query.filter_by(trail_id=trail.id, kind=kind, name=name).first()
        if poi is None:
            if not create:
                continue
            poi = Poi(
                trail_id=trail.id,
                mountain_id=trail.mountain_id,
                kind=kind,
                name=name,
                validation_status="unverified",
                source=trail.data_source,
            )
            db.session.add(poi)
        poi.latitude = point[0]
        poi.longitude = point[1]


def seed_catalog(
    catalog: dict[str, Any], *, replace: bool = True, enrich: bool = False
) -> dict[str, int]:
    """Isi `mountain` + `trail` + `poi` dari katalog. Idempoten."""
    volcanoes = {row.code: row for row in Volcano.query.all()}
    created_trails = replaced_trails = refreshed = created_pois = 0
    mountains = 0

    for entry in catalog.get("volcanoes") or []:
        code = entry.get("code")
        if not code:
            continue
        volcano = volcanoes.get(code)
        if volcano is None:
            continue
        trails = entry.get("trails") or []
        mountain = _upsert_mountain(entry, volcano)
        mountains += 1

        retained_by_name: dict[str, int] = {}
        if replace:
            stale = Trail.query.filter_by(mountain_id=mountain.id).all()
            if stale:
                # Rencana pendakian menyimpan FK ke jalur: jangan hapus jalur yang
                # sudah dipakai. Geometrinya diperbarui di tempat agar tidak
                # menyisakan salinan lama yang duplikat di daftar jalur.
                used = {row[0] for row in db.session.query(HikePlan.trail_id).distinct()}
                removable = [trail.id for trail in stale if trail.id not in used]
                if removable:
                    Poi.query.filter(Poi.trail_id.in_(removable)).delete(synchronize_session=False)
                    TrailExposure.query.filter(TrailExposure.trail_id.in_(removable)).delete(
                        synchronize_session=False
                    )
                    Trail.query.filter(Trail.id.in_(removable)).delete(synchronize_session=False)
                    replaced_trails += len(removable)
                    db.session.flush()
                retained_by_name = {
                    _normalize_name(trail.name): trail.id
                    for trail in stale
                    if trail.id in used
                }

        for item in trails:
            prepared = _prepare_trail(item, entry, enrich)
            if prepared is None:
                continue
            geometry = prepared["geometry"]
            used_id = retained_by_name.pop(_normalize_name(prepared["name"]), None)
            trail = Trail.query.get(used_id) if used_id is not None else None
            if trail is not None:
                for field, value in prepared.items():
                    setattr(trail, field, value)
                _move_edge_pois(trail, geometry)
                refreshed += 1
                continue

            trail = Trail(mountain_id=mountain.id, verified_at=None, **prepared)
            db.session.add(trail)
            db.session.flush()
            created_trails += 1
            _move_edge_pois(trail, geometry, create=True)
            created_pois += 2

    db.session.commit()
    return {
        "mountains": mountains,
        "trails_created": created_trails,
        "trails_replaced": replaced_trails,
        "trails_refreshed": refreshed,
        "pois_created": created_pois,
    }



def _destination(lat: float, lon: float, bearing_deg: float, distance_m: float) -> list[float]:
    import math

    radius = 6_371_000.0
    bearing = math.radians(bearing_deg)
    phi1 = math.radians(lat)
    lambda1 = math.radians(lon)
    delta = distance_m / radius
    phi2 = math.asin(
        math.sin(phi1) * math.cos(delta) + math.cos(phi1) * math.sin(delta) * math.cos(bearing)
    )
    lambda2 = lambda1 + math.atan2(
        math.sin(bearing) * math.sin(delta) * math.cos(phi1),
        math.cos(delta) - math.sin(phi1) * math.sin(phi2),
    )
    return [math.degrees(phi2), math.degrees(lambda2)]


def _fill_gaps(points: list[list[float]], heights: list[float | None]) -> list[list[float]] | None:
    known = [(index, value) for index, value in enumerate(heights) if value is not None]
    if not known:
        return None
    out: list[list[float]] = []
    for index, value in enumerate(heights):
        if value is None:
            before = max((pair for pair in known if pair[0] < index), default=None, key=lambda pair: pair[0])
            after = min((pair for pair in known if pair[0] > index), default=None, key=lambda pair: pair[0])
            if before and after:
                ratio = (index - before[0]) / (after[0] - before[0])
                value = before[1] + (after[1] - before[1]) * ratio
            else:
                value = (before or after)[1]
        out.append([points[index][0], points[index][1], round(float(value), 1)])
    return out


def seed_missing_routes(*, radius_m: float = 2000.0, steps: int = 24) -> int:
    """Rute pendekatan estimasi untuk gunung tanpa jalur OSM.

    Titik awal dipilih dari 16 arah pada radius tertentu dengan elevasi DEMNAS
    terendah (biasanya kaki gunung/pantai), lalu garis lurus ke puncak. Label
    sumber menyatakan ini bukan jalur pendakian resmi.
    """
    from .elevation import sample_points

    created = 0
    for volcano in Volcano.query.all():
        if volcano.latitude is None or volcano.longitude is None:
            continue
        mountain = Mountain.query.filter_by(magma_code=volcano.code).first()
        if mountain is None:
            mountain = Mountain(name=volcano.name, magma_code=volcano.code, package_version="fallback-1")
            db.session.add(mountain)
            db.session.flush()
        if Trail.query.filter_by(mountain_id=mountain.id).count():
            continue
        ring = [
            _destination(volcano.latitude, volcano.longitude, bearing, radius_m)
            for bearing in range(0, 360, 22)
        ]
        ring_heights = sample_points(ring, zoom=12)
        if not any(value is not None for value in ring_heights):
            continue
        best = min(
            (pair for pair in enumerate(ring_heights) if pair[1] is not None),
            key=lambda pair: pair[1],
        )
        start = ring[best[0]]
        points = [
            [
                start[0] + (volcano.latitude - start[0]) * index / steps,
                start[1] + (volcano.longitude - start[1]) * index / steps,
            ]
            for index in range(steps + 1)
        ]
        heights = sample_points(points, zoom=12)
        filled = _fill_gaps(points, heights)
        if filled is None:
            continue
        from .elevation import sample_points as _sp  # noqa: F401

        distance = 0.0
        from ..utils import haversine_m

        for a, b in zip(filled, filled[1:]):
            distance += haversine_m(a[0], a[1], b[0], b[1])
        trail = Trail(
            mountain_id=mountain.id,
            name=f"Rute pendekatan {volcano.name} (estimasi)",
            geometry=filled,
            distance_km=round(distance / 1000, 2),
            ascent_m=_ascent(filled),
            data_source=SOURCE_BY_KIND["derived"],
            verified_at=None,
        )
        db.session.add(trail)
        db.session.flush()
        head, tail = filled[0], filled[-1]
        db.session.add(
            Poi(
                trail_id=trail.id,
                mountain_id=mountain.id,
                kind="checkpoint",
                name="Titik awal (estimasi)",
                latitude=head[0],
                longitude=head[1],
                validation_status="unverified",
                source=SOURCE_BY_KIND["derived"],
            )
        )
        db.session.add(
            Poi(
                trail_id=trail.id,
                mountain_id=mountain.id,
                kind="pos",
                name="Puncak",
                latitude=tail[0],
                longitude=tail[1],
                validation_status="unverified",
                source=SOURCE_BY_KIND["derived"],
            )
        )
        created += 1
    db.session.commit()
    return created
