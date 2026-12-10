"""Halaman sumber (F13): nilai mentah MAGMA berdampingan dengan tampilan KALDERA.

Panitia memakai endpoint ini untuk mencocokkan nilai level, tanggal berlaku,
dan noticenumber dengan sumber resmi. Payload dibatasi (per gunung dan total)
supaya endpoint publik ini tidak menjadi amplifier memori/bandwidth.
"""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify, request

from ..magma.parsers import var_source_url
from ..models import VarReport, VenEvent, Volcano, VonaNotice
from ..utils import error, freshness, iso

bp = Blueprint("source", __name__)

MAX_SCAN = 500


def _limit(default: int = 3, maximum: int = 20) -> int:
    value = request.args.get("limit", default=default, type=int)
    return max(1, min(value or default, maximum))


@bp.get("/api/source")
def source_values():
    limit = _limit()
    code = (request.args.get("code") or "").strip().upper()

    volcano_query = Volcano.query
    if code:
        volcano_query = volcano_query.filter(Volcano.code == code)
    volcanoes = volcano_query.order_by(Volcano.name).all()
    if code and not volcanoes:
        return error("Gunung tidak ditemukan di cache MAGMA.", 404)

    stamps = [item.fetched_at for item in volcanoes if item.fetched_at]
    base_url = current_app.config["MAGMA_BASE_URL"]

    var_query = VarReport.query
    if code:
        var_query = var_query.filter(VarReport.volcano_code == code)
    var_rows = (
        var_query.order_by(
            VarReport.volcano_code,
            VarReport.tanggal.desc(),
            VarReport.noticenumber.desc(),
        )
        .limit(MAX_SCAN)
        .all()
    )
    raw_var: dict[str, list] = {}
    for row in var_rows:
        bucket = raw_var.setdefault(row.volcano_code, [])
        if len(bucket) >= limit:
            continue
        bucket.append(
            {
                "noticenumber": row.noticenumber,
                "tanggal": row.tanggal.isoformat() if row.tanggal else None,
                "level": row.level,
                "url": var_source_url(base_url, row.volcano_code, row.noticenumber),
                "recommendation_raw": row.recommendation,
                "fetched_at": iso(row.fetched_at),
                "raw": row.raw,
            }
        )

    ven_query = VenEvent.query
    vona_query = VonaNotice.query
    if code:
        ven_query = ven_query.filter(VenEvent.volcano_code == code)
        vona_query = vona_query.filter(VonaNotice.volcano_code == code)

    return jsonify(
        {
            "data": {
                "volcanoes": [
                    {
                        # nilai mentah tanpa pemetaan ulang
                        "code": item.code,
                        "name": item.name,
                        "ga_status": item.level,
                        "level_label_from_source": item.level_label,
                        "level_since": item.level_since.isoformat()
                        if item.level_since
                        else None,
                        "fetched_at": iso(item.fetched_at),
                        "raw": item.raw,
                    }
                    for item in volcanoes
                ],
                "var": raw_var,
                "ven": [
                    {
                        "uuid": row.uuid,
                        "volcano_code": row.volcano_code,
                        "iso_datetime": iso(row.iso_datetime),
                        "fetched_at": iso(row.fetched_at),
                        "raw": row.raw,
                    }
                    for row in ven_query.order_by(VenEvent.local_datetime.desc())
                    .limit(20)
                    .all()
                ],
                "vona": [
                    {
                        "noticenumber": row.noticenumber,
                        "volcano_code": row.volcano_code,
                        "issued_utc": iso(row.issued_utc),
                        "fetched_at": iso(row.fetched_at),
                        "raw": row.raw,
                    }
                    for row in vona_query.order_by(VonaNotice.issued_utc.desc())
                    .limit(20)
                    .all()
                ],
            },
            **freshness(max(stamps) if stamps else None, kind="volcano"),
            "note": "Halaman ini menampilkan nilai mentah dari MAGMA untuk "
                    "pencocokan. Tidak ada nilai yang diubah.",
        }
    )
