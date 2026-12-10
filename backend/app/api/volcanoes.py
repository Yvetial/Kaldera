"""Status gunung (F1) dan halaman sumber (F13)."""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify

from ..extensions import db
from ..models import VarReport, VenEvent, Volcano, VonaNotice
from ..utils import disaster_response, error, freshness, iso, is_stale

bp = Blueprint("volcanoes", __name__)


def _volcano_public(volcano: Volcano) -> dict:
    threshold = current_app.config["STALE_THRESHOLDS"]["volcano"]
    return {
        "code": volcano.code,
        "name": volcano.name,
        "province": volcano.province,
        "regency": volcano.regency,
        "latitude": volcano.latitude,
        "longitude": volcano.longitude,
        "elevation_m": volcano.elevation_m,
        "smithsonian_id": volcano.smithsonian_id,
        # level dan label diteruskan apa adanya dari sumber
        "level": volcano.level,
        "level_label": volcano.level_label,
        "level_since": volcano.level_since.isoformat() if volcano.level_since else None,
        "fetch": {
            "fetched_at": iso(volcano.fetched_at),
            "stale": is_stale(volcano.fetched_at, threshold),
        },
    }


def _latest_fetch(volcanoes: list[Volcano]):
    stamps = [item.fetched_at for item in volcanoes if item.fetched_at]
    return max(stamps) if stamps else None


@bp.get("/api/volcanoes")
def list_volcanoes():
    volcanoes = Volcano.query.order_by(Volcano.name).all()
    if not volcanoes:
        return disaster_response(
            [],
            None,
            kind="volcano",
            note="Belum ada data MAGMA di cache. Jalankan worker atau mode snapshot.",
        )
    return disaster_response(
        [_volcano_public(item) for item in volcanoes],
        _latest_fetch(volcanoes),
        kind="volcano",
    )


@bp.get("/api/volcanoes/<code>")
def volcano_detail(code: str):
    volcano = Volcano.query.filter(db.func.upper(Volcano.code) == code.upper()).first()
    if volcano is None:
        return error("Gunung tidak ditemukan di cache MAGMA.", 404)

    var = (
        VarReport.query.filter_by(volcano_code=volcano.code)
        .order_by(VarReport.tanggal.desc(), VarReport.noticenumber.desc())
        .first()
    )
    ven = (
        VenEvent.query.filter_by(volcano_code=volcano.code)
        .order_by(VenEvent.local_datetime.desc())
        .first()
    )
    vona = (
        VonaNotice.query.filter_by(volcano_code=volcano.code)
        .order_by(VonaNotice.issued_utc.desc())
        .first()
    )

    payload = _volcano_public(volcano)
    payload["latest_var"] = (
        {
            "noticenumber": var.noticenumber,
            "tanggal": var.tanggal.isoformat() if var.tanggal else None,
            # teks rekomendasi resmi ditampilkan apa adanya, tidak diurai
            "recommendation": var.recommendation,
            "visual": var.visual,
            "seismicity": var.seismicity,
            **freshness(var.fetched_at, var.tanggal, "var"),
        }
        if var
        else None
    )
    payload["latest_ven"] = (
        {
            "uuid": ven.uuid,
            "local_datetime": iso(ven.local_datetime),
            "time_zone": ven.time_zone,
            "level_label": ven.level_label,
            "recommendation": ven.recommendation,
            "description": ven.description,
            **freshness(ven.fetched_at, ven.local_datetime, "ven"),
        }
        if ven
        else None
    )
    payload["latest_vona"] = (
        {
            "noticenumber": vona.noticenumber,
            "color_code": vona.color_code,
            "issued_utc": iso(vona.issued_utc),
            "description": vona.description,
            **freshness(vona.fetched_at, vona.issued_utc, "vona"),
        }
        if vona
        else None
    )

    return jsonify(
        {
            "data": payload,
            **freshness(volcano.fetched_at, volcano.level_since, "volcano"),
        }
    )
