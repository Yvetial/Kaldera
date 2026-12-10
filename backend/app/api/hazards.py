"""Data geohazard pendukung (P1): gempa, gerakan tanah, siaran pers, statistik.

Semua dibaca dari `remote_record` yang diisi poller; tidak ada panggilan MAGMA
saat request. Endpoint ini melengkapi F11 dan halaman sumber dengan data yang
sudah tersedia di API MAGMA tetapi belum dipakai backend.
"""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

from ..models import RemoteRecord
from ..utils import error, freshness, is_stale, iso

bp = Blueprint("hazards", __name__)


def _limit(default: int = 10, maximum: int = 50) -> int:
    value = request.args.get("limit", default=default, type=int)
    return max(1, min(value or default, maximum))


def _row(row: RemoteRecord, kind: str) -> dict:
    threshold = current_app.config["STALE_THRESHOLDS"].get(kind, 3600)
    return {
        "id": row.ref,
        "title": row.title,
        "volcano_code": row.volcano_code,
        "occurred_at": iso(row.occurred_at),
        "fetched_at": iso(row.fetched_at),
        "stale": is_stale(row.fetched_at, threshold),
        "data": row.payload,
    }


def _rows(kind: str, limit: int, code: str | None = None) -> list[dict]:
    query = RemoteRecord.query.filter_by(kind=kind)
    if code:
        query = query.filter(
            RemoteRecord.volcano_code == code.strip().upper()
        )
    rows = (
        query.order_by(
            RemoteRecord.occurred_at.desc().nullslast(), RemoteRecord.id.desc()
        )
        .limit(limit)
        .all()
    )
    return [_row(row, kind) for row in rows]


def _single(kind: str) -> dict | None:
    row = (
        RemoteRecord.query.filter_by(kind=kind)
        .order_by(RemoteRecord.fetched_at.desc())
        .first()
    )
    return _row(row, kind) if row else None


def _latest_fetch(*groups) -> object:
    stamps = []
    for group in groups:
        items = group if isinstance(group, list) else [group]
        for item in items:
            if not item:
                continue
            value = item.get("fetched_at")
            if value:
                stamps.append(value)
    return max(stamps) if stamps else None


@bp.get("/api/hazards")
def hazards():
    limit = _limit()
    ground = _rows("ground", limit)
    quakes = _rows("quake", limit)
    statistics = _single("statistics")
    rektek = _single("rektek")

    fetched_at = _latest_fetch(ground, quakes, statistics, rektek)
    occurred = [
        item.get("occurred_at")
        for item in (ground[:1] + quakes[:1])
        if item.get("occurred_at")
    ]
    return jsonify(
        {
            "data": {
                "ground_movement": ground,
                "earthquake": quakes,
                "statistics": statistics,
                "rektek": rektek,
            },
            **freshness(
                _parse(fetched_at), _parse(max(occurred) if occurred else None), "hazard"
            ),
            "note": "Data mentah MAGMA; teks rekomendasi ditampilkan apa adanya.",
        }
    )


@bp.get("/api/press")
def press_releases():
    code = request.args.get("code")
    limit = _limit(default=10, maximum=100)
    rows = _rows("press", limit, code)
    fetched_at = _parse(_latest_fetch(rows))
    occurred = rows[0]["occurred_at"] if rows else None
    return jsonify(
        {
            "data": rows,
            **freshness(fetched_at, _parse(occurred), "press"),
            "note": "Daftar siaran pers PVMBG; isi lengkap tidak disimpan backend.",
        }
    )


HAZARD_KINDS = {"ground", "quake"}


def _detail(kind: str, ref: str, freshness_kind: str):
    if not ref or len(ref) > 120:
        return error("Data tidak ditemukan.", 404)
    row = RemoteRecord.query.filter_by(kind=kind, ref=ref).first()
    if row is None:
        return error("Data tidak ditemukan.", 404)
    return jsonify(
        {
            "data": _row(row, freshness_kind),
            **freshness(row.fetched_at, row.occurred_at, freshness_kind),
            "note": "Data mentah MAGMA apa adanya.",
        }
    )


@bp.get("/api/hazards/<kind>/<ref>")
def hazard_detail(kind: str, ref: str):
    if kind not in HAZARD_KINDS:
        return error("jenis harus 'ground' atau 'quake'.", 404)
    return _detail(kind, ref, "hazard")


@bp.get("/api/press/<ref>")
def press_detail(ref: str):
    return _detail("press", ref, "press")


def _parse(value):
    from ..utils import parse_datetime

    return parse_datetime(value) if isinstance(value, str) else value
