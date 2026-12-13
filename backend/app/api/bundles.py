"""Endpoint paket offline v1: status MAGMA resmi + analisis hipotermia KALDERA."""

from __future__ import annotations

import re
from types import SimpleNamespace

from flask import Blueprint, current_app, jsonify, request

from ..extensions import db, limiter
from ..models import Mountain, Poi, Trail, Volcano
from ..orchestrator.bundle_builder import DEFAULT_HOURS, build_bundle
from ..services.weather_client import WeatherClient
from ..utils import error, iso, utcnow

bp = Blueprint("bundles", __name__)

SLUG = re.compile(r"^[a-z0-9-]{2,80}$")


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def _find_mountain(value: str) -> Mountain | None:
    if value.isdigit():
        return db.session.get(Mountain, int(value))
    row = Mountain.query.filter(db.func.upper(Mountain.magma_code) == value.strip().upper()).first()
    if row is not None:
        return row
    slug = _slug(value)
    for mountain in Mountain.query.all():
        if _slug(mountain.name) == slug:
            return mountain
    return None


def _find_volcano(value: str) -> Volcano | None:
    """Cocokkan kode MAGMA (`KRA`) atau slug nama (`anak-krakatau`)."""
    raw = value.strip()
    if not raw:
        return None
    row = db.session.get(Volcano, int(raw)) if raw.isdigit() else None
    if row is not None:
        return row
    row = Volcano.query.filter(db.func.upper(Volcano.code) == raw.upper()).first()
    if row is not None:
        return row
    slug = _slug(raw)
    for volcano in Volcano.query.all():
        if _slug(volcano.name) == slug:
            return volcano
    return None


def _virtual_mountain(volcano: Volcano) -> SimpleNamespace:
    """Gunung tanpa baris `mountain` tetap bisa membuat paket offline."""
    if volcano.latitude is not None and volcano.longitude is not None:
        box = 0.12
        bbox = [
            volcano.longitude - box,
            volcano.latitude - box,
            volcano.longitude + box,
            volcano.latitude + box,
        ]
    else:
        bbox = None
    return SimpleNamespace(
        id=None,
        name=volcano.name,
        magma_code=volcano.code,
        bbox=bbox,
        package_version="virtual-1",
    )


@bp.get("/api/v1/mountains/<mountain>/offline-bundle")
@limiter.limit("120 per hour")
def offline_bundle(mountain: str):
    """Paket siap IndexedDB. `official_magma` tidak pernah diubah model."""
    if not SLUG.match(_slug(mountain)):
        return error("Nama gunung tidak valid.", 422)

    row = _find_mountain(mountain)
    volcano = None
    if row is not None:
        volcano = (
            Volcano.query.filter_by(code=row.magma_code).first()
            if row.magma_code
            else None
        )
    if row is None:
        # Semua gunung MAGMA bisa membuat paket walau belum punya baris kurasi.
        volcano = _find_volcano(mountain)
        if volcano is None:
            return error("Gunung belum terdaftar untuk paket offline.", 404)
        row = _virtual_mountain(volcano)
    elif volcano is None:
        volcano = _find_volcano(mountain)

    hours = request.args.get("hours", default=DEFAULT_HOURS, type=int)
    if hours is None or not 1 <= hours <= 72:
        return error("hours harus antara 1 dan 72.", 422)

    trails = (
        Trail.query.filter_by(mountain_id=row.id).order_by(Trail.name).all()
        if row.id is not None
        else []
    )
    pois = (
        Poi.query.filter_by(mountain_id=row.id).order_by(Poi.id).all()
        if row.id is not None
        else []
    )
    pois_by_trail: dict[int, list] = {}
    for poi in pois:
        if poi.trail_id is not None:
            pois_by_trail.setdefault(poi.trail_id, []).append(poi)

    bundle = build_bundle(
        mountain=row,
        trails=trails,
        volcano=volcano,
        pois_by_trail=pois_by_trail,
        hours=hours,
        client=WeatherClient.from_config(current_app.config),
    )
    bundle["generated_at"] = iso(utcnow())
    bundle["schema_version"] = "1.1"
    bundle["hours"] = hours
    bundle["mountain"]["has_curated_trails"] = bool(trails)
    if not bundle["supporting_weather"]["hourly"] and bundle["supporting_weather"]["errors"]:
        bundle["supporting_weather"]["note"] = (
            "Prakiraan Open-Meteo tidak tersedia; paket tetap memuat status resmi MAGMA."
        )
    # Semua endpoint publik KALDERA memakai envelope `data`. Frontend membaca
    # `data.supporting_weather`, `data.trails[].segment_hypothermia_risk`, dan
    # `data.summit_analysis` untuk gunung tanpa jalur terkurasi.
    return jsonify({"data": bundle})
