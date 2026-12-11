"""Endpoint paket offline v1: status MAGMA resmi + analisis hipotermia KALDERA."""

from __future__ import annotations

import re

from flask import Blueprint, current_app, jsonify, request

from ..extensions import db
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
