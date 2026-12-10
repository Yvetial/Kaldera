"""Parser per endpoint MAGMA.

Bentuk respons MAGMA tidak seragam (array polos, objek polos, `{data, links,
meta}`, `{success, data}`), jadi setiap fungsi di sini menerima beberapa
kemungkinan bentuk sekaligus. Tidak ada nilai level yang dipetakan ulang:
label diambil apa adanya dari `latest[].status` bila tersedia.
"""

from __future__ import annotations

from typing import Any

from ..utils import parse_datetime


def _rows(payload: Any) -> list[dict]:
    if isinstance(payload, list):
        return [row for row in payload if isinstance(row, dict)]
    if not isinstance(payload, dict):
        return []
    data = payload.get("data")
    if isinstance(data, list):
        return [row for row in data if isinstance(row, dict)]
    if isinstance(data, dict):
        inner = data.get("data")
        if isinstance(inner, list):
            return [row for row in inner if isinstance(row, dict)]
        if any(
            key in data
            for key in ("gunung_api", "uuid", "noticenumber", "code_ga", "id")
        ):
            return [data]
    if "gunung_api" in payload or "uuid" in payload:
        return [payload]
    return []


def _first(payload: Any) -> dict | None:
    rows = _rows(payload)
    return rows[0] if rows else None


def normalize_name(value: str | None) -> str:
    """Nama gunung dicampur kapitalisasi dan kadang berprefix 'GUNUNG'."""
    if not value:
        return ""
    name = " ".join(str(value).split()).upper()
    name = name.removeprefix("GUNUNG ")
    return name


def parse_volcano_list(payload: Any) -> list[dict]:
    """`/volcano/list` -> array polos."""
    volcanoes = []
    for row in _rows(payload):
        since = row.get("since") or {}
        volcanoes.append(
            {
                "code": row.get("ga_code"),
                "name": row.get("ga_nama_gapi"),
                "province": row.get("ga_prov_gapi"),
                "regency": row.get("ga_kab_gapi"),
                "elevation_m": row.get("ga_elev_gapi"),
                "latitude": row.get("ga_lat_gapi"),
                "longitude": row.get("ga_lon_gapi"),
                "level": row.get("ga_status"),
                "smithsonian_id": row.get("smithsonian_id"),
                "level_since": since.get("date"),
                "raw": row,
            }
        )
    return [v for v in volcanoes if v["code"]]


def parse_status_dates(payload: Any) -> dict:
    """`/volcano/list/status-date` -> level + label resmi + tanggal berlaku."""
    raw_latest: list = []
    if isinstance(payload, dict):
        raw_latest = payload.get("latest") or []
        if not raw_latest and isinstance(payload.get("gunung_api"), dict):
            raw_latest = payload["gunung_api"].get("original") or []

    clean: list[dict] = []
    by_name: dict[str, dict] = {}
    for entry in raw_latest:
        if not isinstance(entry, dict):
            continue
        level = entry.get("level")
        label = entry.get("status")
        volcanoes = []
        for item in entry.get("daftar_gunungapi") or []:
            if isinstance(item, str):
                name, date = item, None
            else:
                name, date = item.get("name"), item.get("date")
            if not name:
                continue
            volcanoes.append({"name": name, "date": date})
            by_name[normalize_name(name)] = {"level": level, "label": label, "date": date}
        clean.append(
            {
                "level": level,
                "label": label,
                "count": entry.get("jumlah", len(volcanoes)),
                "volcanoes": volcanoes,
            }
        )
    return {"latest": clean, "by_name": by_name}


def parse_var_item(item: dict) -> dict:
    volcano = item.get("gunung_api") or {}
    report = item.get("laporan_terakhir") or {}
    return {
        "volcano_code": volcano.get("code"),
        "volcano_name": volcano.get("nama"),
        "level": volcano.get("status"),
        "noticenumber": report.get("noticenumber"),
        "date": report.get("tanggal"),
        "author": report.get("dibuat_oleh"),
        "visual": report.get("visual"),
        "climate": report.get("klimatologi"),
        "seismicity": report.get("gempa"),
        "recommendation": report.get("rekomendasi"),
        "share": item.get("share"),
        "raw": item,
    }


def parse_var(payload: Any) -> list[dict]:
    return [parse_var_item(row) for row in _rows(payload)]


def parse_ven_item(item: dict) -> dict:
    description = item.get("deskripsi") or {}
    return {
        "uuid": item.get("id"),
        "volcano_code": item.get("code_ga"),
        "volcano_name": item.get("nama_gunung_api"),
        "local_datetime": item.get("local_datetime"),
        "iso_datetime": item.get("iso_datetime"),
        "time_zone": item.get("time_zone"),
        "level_label": item.get("tingkat_aktivitas"),
        "recommendation": item.get("rekomendasi"),
        "description": description,
        "raw": item,
    }


def parse_ven(payload: Any) -> list[dict]:
    return [parse_ven_item(row) for row in _rows(payload)]


def parse_vona_item(item: dict) -> dict:
    info = item.get("volcano_information") or {}
    return {
        "uuid": item.get("uuid"),
        "noticenumber": item.get("noticenumber"),
        "volcano_code": item.get("code_id") or info.get("code"),
        "volcano_name": item.get("volcano") or info.get("name"),
        "smithsonian_id": item.get("smithsonian_id"),
        "color_code": item.get("cu_code"),
        "issued_utc": item.get("issued_utc"),
        "description": item.get("description"),
        "raw": item,
    }


def parse_vona(payload: Any) -> list[dict]:
    return [parse_vona_item(row) for row in _rows(payload)]


def parse_fetched_at(value: Any):
    return parse_datetime(value)


def var_source_url(base_url: str, code: str, noticenumber: str) -> str:
    """Tautan disusun sendiri; field `url` pada sebagian contoh VAR keliru."""
    return f"{base_url.rstrip('/')}/api/v2/volcano/var/{code}/{noticenumber}"


# -- endpoint P1 (disimpan sebagai RemoteRecord) ---------------------------

def _record(ref, title, occurred_at, payload, volcano_code=None) -> dict:
    return {
        "ref": str(ref) if ref is not None else None,
        "volcano_code": volcano_code,
        "occurred_at": occurred_at,
        "title": (str(title)[:300] if title else None),
        "payload": payload,
    }


def parse_press(payload: Any) -> list[dict]:
    """`/press-release` (data/links/meta) -> daftar laporan khusus."""
    records = []
    for row in _rows(payload):
        volcano = row.get("volcano") or {}
        code = volcano.get("code") if isinstance(volcano, dict) else None
        records.append(
            _record(row.get("id"), row.get("title"), row.get("date"), row, code)
        )
    return [item for item in records if item["ref"]]


def parse_ground_movements(payload: Any) -> list[dict]:
    records = []
    for row in _rows(payload):
        records.append(
            _record(
                row.get("id"),
                row.get("judul"),
                row.get("local_datetime") or row.get("iso_datetime"),
                row,
            )
        )
    return [item for item in records if item["ref"]]


def parse_earthquakes(payload: Any) -> list[dict]:
    records = []
    for row in _rows(payload):
        records.append(
            _record(
                row.get("id"),
                row.get("judul"),
                row.get("local_datetime") or row.get("date"),
                row,
            )
        )
    return [item for item in records if item["ref"]]


def parse_visual(payload: Any) -> list[dict]:
    records = []
    for row in _rows(payload):
        title = " · ".join(
            part
            for part in (row.get("volcano_name"), row.get("station"), row.get("sensor"))
            if part
        )
        records.append(
            _record(
                row.get("id"),
                title,
                row.get("captured_at"),
                row,
                row.get("volcano_code"),
            )
        )
    return [item for item in records if item["ref"]]


def parse_helicorder(payload: Any) -> list[dict]:
    """`/volcano/helicorder` -> daftar seismometer + URL gambar."""
    records = []
    for row in _rows(payload):
        title = " · ".join(
            part
            for part in (row.get("volcano_name"), row.get("scnl"))
            if part
        )
        records.append(
            _record(
                row.get("scnl"),
                title,
                None,
                row,
                row.get("volcano_code"),
            )
        )
    return [item for item in records if item["ref"]]
