"""Halaman sumber (F13): nilai mentah MAGMA berdampingan dengan tampilan KALDERA.

Panitia memakai endpoint ini untuk mencocokkan nilai level, tanggal berlaku,
dan noticenumber dengan sumber resmi.
"""

from __future__ import annotations

from flask import Blueprint, current_app, jsonify

from ..magma.parsers import var_source_url
from ..models import VarReport, VenEvent, Volcano, VonaNotice
from ..utils import freshness, iso

bp = Blueprint("source", __name__)


@bp.get("/api/source")
def source_values():
    volcanoes = Volcano.query.order_by(Volcano.name).all()
    stamps = [item.fetched_at for item in volcanoes if item.fetched_at]
    base_url = current_app.config["MAGMA_BASE_URL"]

    var_rows = (
        VarReport.query.order_by(VarReport.volcano_code, VarReport.noticenumber).all()
    )
    raw_var = {}
    for row in var_rows:
        raw_var.setdefault(row.volcano_code, []).append(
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
                    for row in VenEvent.query.order_by(VenEvent.local_datetime.desc())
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
                    for row in VonaNotice.query.order_by(VonaNotice.issued_utc.desc())
                    .limit(20)
                    .all()
                ],
            },
            **freshness(max(stamps) if stamps else None, kind="volcano"),
            "note": "Halaman ini menampilkan nilai mentah dari MAGMA untuk "
                    "pencocokan. Tidak ada nilai yang diubah.",
        }
    )
