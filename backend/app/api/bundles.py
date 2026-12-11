"""Endpoint paket offline v1: status MAGMA resmi + analisis hipotermia KALDERA."""

from __future__ import annotations

import re
from types import SimpleNamespace

from flask import Blueprint, current_app, jsonify, request

from ..extensions import db
from ..models import Mountain, Poi, Trail, Volcano
from ..orchestrator.bundle_builder import DEFAULT_HOURS, build_bundle
from ..orchestrator.summary import SUMMARY_HOURS_DEFAULT, build_hypothermia_summary
from ..services.weather_client import WeatherClient
from ..utils import error, iso, utcnow

bp = Blueprint("bundles", __name__)

SLUG = re.compile(r"^[a-z0-9-]{2,80}$")


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def _find_mountain(value: str) -> Mountain | None:
    if value.isdigit():
        return db.session.get(Mountain, int(value))
    slug = _slug(value)
    for mountain in Mountain.query.all():
        if _slug(mountain.name) == slug:
            return mountain
    return None


@bp.get("/api/v1/mountains/<mountain>/offline-bundle")
def offline_bundle(mountain: str):
    """Paket siap IndexedDB. `official_magma` tidak pernah diubah model."""
    if not SLUG.match(_slug(mountain)):
        return error("Nama gunung tidak valid.", 422)

    row = _find_mountain(mountain)
    if row is None:
        return error("Gunung belum terdaftar untuk paket offline.", 404)

    hours = request.args.get("hours", default=DEFAULT_HOURS, type=int)
    if hours is None or not 1 <= hours <= 72:
        return error("hours harus antara 1 dan 72.", 422)

    trails = Trail.query.filter_by(mountain_id=row.id).order_by(Trail.name).all()
    volcano = (
        Volcano.query.filter_by(code=row.magma_code).first()
        if row.magma_code
        else None
    )
    pois = Poi.query.filter_by(mountain_id=row.id).order_by(Poi.id).all()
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
    bundle["schema_version"] = "1.0"
    bundle["hours"] = hours
    if not bundle["supporting_weather"]["hourly"] and bundle["supporting_weather"]["errors"]:
        bundle["supporting_weather"]["note"] = (
            "Prakiraan Open-Meteo tidak tersedia; paket tetap memuat status resmi MAGMA."
        )
    # Semua endpoint publik KALDERA memakai envelope `data`. Frontend membaca
    # `data.supporting_weather` dan `data.trails[].segment_hypothermia_risk`.
    return jsonify({"data": bundle})

@bp.get("/api/v1/mountains/<mountain>/hypothermia-summary")
def hypothermia_summary(mountain: str):
    """Ringkasan risiko hipotermia (ringan, untuk hover card beranda)."""
    if not SLUG.match(_slug(mountain)):
        return error("Nama gunung tidak valid.", 422)

    row = _find_mountain(mountain)
    slug = _slug(mountain)
    volcano = None
    if row is not None and row.magma_code:
        volcano = Volcano.query.filter_by(code=row.magma_code).first()
    if volcano is None:
        # Gunung tanpa baris Mountain/geometri: pakai puncak dari cache MAGMA.
        volcano = next(
            (item for item in Volcano.query.all() if _slug(item.name) == slug),
            None,
        )
    if row is None and volcano is None:
        return error("Gunung belum terdaftar untuk analisis hipotermia.", 404)

    hours = request.args.get("hours", default=SUMMARY_HOURS_DEFAULT, type=int)
    if hours is None or not 1 <= hours <= 12:
        return error("hours harus antara 1 dan 12.", 422)

    trails = (
        Trail.query.filter_by(mountain_id=row.id).order_by(Trail.name).all()
        if row is not None
        else []
    )
    pois = (
        Poi.query.filter_by(mountain_id=row.id).order_by(Poi.id).all()
        if row is not None
        else []
    )
    pois_by_trail: dict[int, list] = {}
    for poi in pois:
        if poi.trail_id is not None:
            pois_by_trail.setdefault(poi.trail_id, []).append(poi)

    summary = build_hypothermia_summary(
        mountain=row
        or SimpleNamespace(
            id=None, name=volcano.name, magma_code=volcano.code
        ),
        trails=trails,
        volcano=volcano,
        pois_by_trail=pois_by_trail,
        hours=hours,
        client=WeatherClient.from_config(current_app.config),
    )
    return jsonify({"data": summary})

