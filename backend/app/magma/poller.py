"""Worker penjadwal MAGMA.

Semua panggilan MAGMA terjadi di sini (bukan di request handler publik), dengan
satu antrean berjenjang agar tidak ada lonjakan. Data mentah dan terurai
disimpan bersama `fetched_at` supaya bisa disajikan sebagai snapshot.
"""

from __future__ import annotations

import logging
from datetime import date
from urllib.parse import urlparse

from ..extensions import db
from ..models import CapAlert, VarReport, VenEvent, Volcano, VonaNotice
from ..utils import get_magma_client, parse_datetime, utcnow
from . import cap as cap_parser
from . import parsers
from .client import MagmaError, MagmaRateLimited

log = logging.getLogger(__name__)


def _as_date(value) -> date | None:
    parsed = parse_datetime(value)
    return parsed.date() if parsed else None


def sync_volcanoes(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.volcano_list()
    volcanoes = parsers.parse_volcano_list(payload)
    fetched_at = meta["fetched_at"]

    statuses = {"by_name": {}}
    try:
        status_payload, _ = client.status_dates()
        statuses = parsers.parse_status_dates(status_payload)
    except MagmaError as exc:
        log.warning("status-date gagal, label level memakai data terakhir: %s", exc)

    for item in volcanoes:
        status = statuses["by_name"].get(parsers.normalize_name(item["name"])) or {}
        row = Volcano.query.filter_by(code=item["code"]).first()
        if row is None:
            row = Volcano(code=item["code"])
            db.session.add(row)
        row.name = item["name"]
        row.province = item["province"]
        row.regency = item["regency"]
        row.latitude = item["latitude"]
        row.longitude = item["longitude"]
        row.elevation_m = item["elevation_m"]
        row.smithsonian_id = item["smithsonian_id"]
        row.level = item["level"]  # diteruskan apa adanya dari ga_status
        row.level_label = status.get("label")  # label resmi dari latest[].status
        row.level_since = _as_date(status.get("date") or item["level_since"])
        row.fetched_at = fetched_at
        row.raw = item["raw"]

    db.session.commit()
    return len(volcanoes)


def sync_var(code: str, client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.var(code)
    reports = parsers.parse_var(payload)
    for report in reports:
        if not report.get("noticenumber"):
            continue
        row = VarReport.query.filter_by(noticenumber=report["noticenumber"]).first()
        if row is None:
            row = VarReport(noticenumber=report["noticenumber"])
            db.session.add(row)
        row.volcano_code = report["volcano_code"] or code
        row.tanggal = _as_date(report["date"])
        row.level = report["level"]
        row.recommendation = report["recommendation"]
        row.visual = report["visual"]
        row.seismicity = report["seismicity"]
        row.raw = report["raw"]
        row.fetched_at = meta["fetched_at"]
    db.session.commit()
    return len(reports)


def sync_ven_latest(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.ven_latest()
    count = 0
    for event in parsers.parse_ven(payload):
        if not event["uuid"]:
            continue
        row = VenEvent.query.filter_by(uuid=event["uuid"]).first()
        if row is None:
            row = VenEvent(uuid=event["uuid"])
            db.session.add(row)
        row.volcano_code = event["volcano_code"]
        row.local_datetime = parse_datetime(event["local_datetime"])
        row.iso_datetime = parse_datetime(event["iso_datetime"])
        row.time_zone = event["time_zone"]
        row.level_label = event["level_label"]
        row.recommendation = event["recommendation"]
        row.description = event["description"]
        row.raw = event["raw"]
        row.fetched_at = meta["fetched_at"]
        count += 1
    db.session.commit()
    return count


def sync_vona_latest(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.vona_latest()
    count = 0
    for notice in parsers.parse_vona(payload):
        if not notice["noticenumber"]:
            continue
        row = VonaNotice.query.filter_by(noticenumber=notice["noticenumber"]).first()
        if row is None:
            row = VonaNotice(noticenumber=notice["noticenumber"], uuid=notice["uuid"])
            db.session.add(row)
        row.uuid = notice["uuid"] or row.uuid
        row.volcano_code = notice["volcano_code"]
        row.volcano_name = notice["volcano_name"]
        row.smithsonian_id = notice["smithsonian_id"]
        row.color_code = notice["color_code"]
        row.issued_utc = parse_datetime(notice["issued_utc"])
        row.description = notice["description"]
        row.raw = notice["raw"]
        row.fetched_at = meta["fetched_at"]
        count += 1
    db.session.commit()
    return count


def _relative_path(link: str | None, base_url: str) -> str | None:
    if not link:
        return None
    parsed = urlparse(link)
    path = parsed.path
    base_path = urlparse(base_url).path.rstrip("/")
    if base_path and path.startswith(base_path):
        path = path[len(base_path):]
    return path or None


def sync_cap_feed(client=None, fetch_details: int = 5) -> int:
    """Feed CAP -> tabel `cap_alert`. Isi CAP diunduh untuk notis baru saja."""
    client = client or get_magma_client()
    xml_text, meta = client.cap_feed()
    entries = cap_parser.parse_feed(xml_text)
    stored = 0

    for entry in entries:
        row = CapAlert.query.filter_by(identifier=entry["identifier"]).first()
        if row is None:
            row = CapAlert(identifier=entry["identifier"], kind=entry["kind"])
            db.session.add(row)

        row.kind = entry["kind"]
        row.title = entry["title"]
        row.summary = entry["summary"]
        row.sent = parse_datetime(entry["sent"])
        row.link = entry["link"]
        row.fetched_at = meta["fetched_at"]

        if not row.raw_xml and fetch_details > 0:
            path = _relative_path(entry.get("link"), client.base_url)
            if path:
                try:
                    detail_xml, _ = client.get_text(path)
                    alert = cap_parser.parse_alert(detail_xml)
                    row.raw_xml = detail_xml
                    row.expires = alert.get("expires_at")
                    fetch_details -= 1
                except MagmaError as exc:
                    log.warning("Isi CAP %s gagal diunduh: %s", entry["ref"], exc)
        stored += 1

    db.session.commit()
    return stored


def run_cycle(codes: list[str] | None = None) -> dict:
    """Satu siklus lengkap, dipakai CLI `flask poll-magma`."""
    client = get_magma_client()
    result: dict[str, object] = {}
    try:
        result["volcanoes"] = sync_volcanoes(client)
    except MagmaRateLimited as exc:
        return {"skipped": "rate_limited", "retry_after": exc.retry_after}

    for code in codes or []:
        try:
            result[f"var_{code}"] = sync_var(code, client)
        except MagmaError as exc:
            result[f"var_{code}"] = f"gagal: {exc}"

    for name, func in (("ven", sync_ven_latest), ("vona", sync_vona_latest)):
        try:
            result[name] = func(client)
        except MagmaError as exc:
            result[name] = f"gagal: {exc}"

    try:
        result["cap"] = sync_cap_feed(client)
    except MagmaError as exc:
        result["cap"] = f"gagal: {exc}"

    result["finished_at"] = utcnow().isoformat() + "Z"
    return result


def start_scheduler(app) -> None:
    """Pasang penjadwal berjenjang di proses worker."""
    from apscheduler.schedulers.background import BackgroundScheduler

    if app.extensions.get("scheduler") is not None:
        return
    if not app.config.get("POLLER_ENABLED"):
        return

    scheduler = BackgroundScheduler(timezone="UTC")
    intervals = app.config["POLL_INTERVALS"]
    codes = app.config["WATCHED_VOLCANO_CODES"]

    def job(func, *args):
        with app.app_context():
            try:
                func(*args)
            except MagmaRateLimited as exc:
                log.warning("MAGMA rate limited, lewati siklus (retry_after=%s)", exc.retry_after)
            except MagmaError as exc:
                log.warning("Siklus MAGMA gagal, cache lama tetap disajikan: %s", exc)
            except Exception:  # noqa: BLE001 - penjadwal tidak boleh mati
                log.exception("Siklus MAGMA gagal tak terduga")

    def push(function, seconds):
        scheduler.add_job(
            job,
            "interval",
            seconds=seconds,
            args=[function],
            jitter=min(30, seconds // 4),
            max_instances=1,
            coalesce=True,
        )

    push(sync_volcanoes, intervals["volcano_list"])
    push(sync_ven_latest, intervals["ven"])
    push(sync_vona_latest, intervals["vona"])
    push(sync_cap_feed, intervals["cap_feed"])
    for code in codes:
        scheduler.add_job(
            job,
            "interval",
            seconds=intervals["var"],
            args=[sync_var, code],
            jitter=60,
            max_instances=1,
            coalesce=True,
        )

    from ..plans.overdue import check_overdue

    scheduler.add_job(
        job,
        "interval",
        seconds=app.config["OVERDUE_CHECK_SECONDS"],
        args=[check_overdue],
        max_instances=1,
        coalesce=True,
    )

    scheduler.start()
    app.extensions["scheduler"] = scheduler
    log.info("Penjadwal MAGMA aktif.")
