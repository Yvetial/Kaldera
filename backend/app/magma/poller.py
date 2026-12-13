"""Worker penjadwal MAGMA.

Semua panggilan MAGMA terjadi di sini (bukan di request handler publik), dengan
satu antrean berjenjang agar tidak ada lonjakan. Data mentah dan terurai
disimpan bersama `fetched_at` supaya bisa disajikan sebagai snapshot.

Penjadwal juga menjalankan dua pekerjaan pemeliharaan: purge rencana lama
(retensi data pribadi) dan prune cache (cuaca + remote record) agar basis data
tidak tumbuh tanpa batas.
"""

from __future__ import annotations

import logging
from datetime import date

from ..extensions import db
from ..models import CapAlert, RemoteRecord, VarReport, VenEvent, Volcano, VonaNotice
from ..utils import get_magma_client, iso, parse_datetime, utcnow
from . import cap as cap_parser
from . import parsers
from .client import MagmaError, MagmaRateLimited

log = logging.getLogger(__name__)

REMOTE_KINDS = (
    "press",
    "ground",
    "quake",
    "visual",
    "helicorder",
    "statistics",
    "rektek",
)
REMOTE_KEEP = 200


def _as_date(value) -> date | None:
    parsed = parse_datetime(value)
    return parsed.date() if parsed else None


def sync_volcanoes(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.volcano_list()
    volcanoes = parsers.parse_volcano_list(payload)
    fetched_at = meta["fetched_at"]

    statuses = {"by_name": {}}
    statuses_ok = True
    try:
        status_payload, _ = client.status_dates()
        statuses = parsers.parse_status_dates(status_payload)
    except MagmaError as exc:
        statuses_ok = False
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
        if statuses_ok:
            # Jangan hapus label resmi hanya karena status-date gagal sesaat.
            row.level_label = status.get("label")  # label resmi dari latest[].status
            row.level_since = _as_date(status.get("date") or item["level_since"])
        row.fetched_at = fetched_at
        row.raw = item["raw"]

    db.session.commit()
    return len(volcanoes)


def sync_statuses(client=None) -> int:
    """Segarkan label level + tanggal berlaku (tanpa mengunduh ulang daftar)."""
    client = client or get_magma_client()
    payload, meta = client.status_dates()
    statuses = parsers.parse_status_dates(payload)
    fetched_at = meta["fetched_at"]
    updated = 0
    for row in Volcano.query.all():
        status = statuses["by_name"].get(parsers.normalize_name(row.name))
        if not status:
            continue
        row.level_label = status.get("label")
        row.level_since = _as_date(status.get("date") or row.level_since)
        row.fetched_at = fetched_at
        updated += 1
    db.session.commit()
    return updated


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
    from urllib.parse import urlparse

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


# -- remote record (endpoint P1) ------------------------------------------

def _store_remote(kind: str, records: list[dict], fetched_at) -> int:
    stored = 0
    for item in records:
        row = RemoteRecord.query.filter_by(kind=kind, ref=item["ref"]).first()
        if row is None:
            row = RemoteRecord(kind=kind, ref=item["ref"])
            db.session.add(row)
        row.volcano_code = item.get("volcano_code")
        row.occurred_at = parse_datetime(item.get("occurred_at")) or fetched_at
        row.title = item.get("title")
        row.payload = item.get("payload")
        row.fetched_at = fetched_at
        stored += 1
    db.session.commit()
    return stored


def _store_single(kind: str, ref: str, payload, fetched_at, title: str | None = None) -> int:
    row = RemoteRecord.query.filter_by(kind=kind, ref=ref).first()
    if row is None:
        row = RemoteRecord(kind=kind, ref=ref)
        db.session.add(row)
    row.occurred_at = fetched_at
    row.title = title
    row.payload = payload
    row.fetched_at = fetched_at
    db.session.commit()
    return 1


def sync_press(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.press_releases(limit=20)
    return _store_remote("press", parsers.parse_press(payload), meta["fetched_at"])


def sync_ground_movements(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.ground_movements(page=1)
    return _store_remote(
        "ground", parsers.parse_ground_movements(payload), meta["fetched_at"]
    )


def sync_earthquakes(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.earthquakes(page=1)
    return _store_remote(
        "quake", parsers.parse_earthquakes(payload), meta["fetched_at"]
    )


def sync_visual(code: str, client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.visual(code, size=5, page=0)
    return _store_remote("visual", parsers.parse_visual(payload), meta["fetched_at"])


def sync_helicorder(code: str, client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.helicorder(code, size=5, page=0)
    return _store_remote(
        "helicorder", parsers.parse_helicorder(payload), meta["fetched_at"]
    )


def sync_statistics(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.dashboard_statistics(period=1)
    return _store_single(
        "statistics", "period=1", payload, meta["fetched_at"], title="Statistik 1 hari"
    )


def sync_rektek(client=None) -> int:
    client = client or get_magma_client()
    payload, meta = client.dashboard_rektek()
    return _store_single(
        "rektek", "latest", payload, meta["fetched_at"], title="Rekomendasi teknis"
    )


def prune_remote(keep: int = REMOTE_KEEP) -> int:
    """Simpan hanya `keep` record terbaru per kind (cegah DB tumbuh)."""
    deleted = 0
    for kind in REMOTE_KINDS:
        rows = (
            RemoteRecord.query.filter_by(kind=kind)
            .order_by(RemoteRecord.occurred_at.desc().nullslast(), RemoteRecord.id.desc())
            .offset(keep)
            .all()
        )
        for row in rows:
            db.session.delete(row)
            deleted += 1
    db.session.commit()
    return deleted


# Batas jumlah baris cache per tabel laporan; data resmi tetap bisa diambil
# ulang dari MAGMA bila diperlukan.
ALERT_KEEP = 400


def prune_alerts(keep: int = ALERT_KEEP) -> int:
    """Batasi pertumbuhan tabel CAP/VAR/VEN/VONA (raw XML/JSON besar)."""
    deleted = 0
    for model in (CapAlert, VarReport, VenEvent, VonaNotice):
        rows = model.query.order_by(model.id.desc()).offset(keep).all()
        for row in rows:
            db.session.delete(row)
            deleted += 1
    db.session.commit()
    return deleted


# -- siklus manual --------------------------------------------------------

def run_cycle(codes: list[str] | None = None) -> dict:
    """Satu siklus lengkap, dipakai CLI `flask poll-magma`."""
    client = get_magma_client()
    result: dict[str, object] = {}
    try:
        result["volcanoes"] = sync_volcanoes(client)
        result["statuses"] = sync_statuses(client)
    except MagmaRateLimited as exc:
        return {"skipped": "rate_limited", "retry_after": exc.retry_after}

    for code in codes or []:
        try:
            result[f"var_{code}"] = sync_var(code, client)
        except MagmaError as exc:
            result[f"var_{code}"] = f"gagal: {exc}"

    steps = (
        ("ven", sync_ven_latest),
        ("vona", sync_vona_latest),
        ("cap", sync_cap_feed),
        ("press", sync_press),
        ("ground", sync_ground_movements),
        ("quake", sync_earthquakes),
        ("statistics", sync_statistics),
        ("rektek", sync_rektek),
    )
    for name, func in steps:
        try:
            result[name] = func(client)
        except MagmaError as exc:
            result[name] = f"gagal: {exc}"

    for code in codes or []:
        try:
            result[f"visual_{code}"] = sync_visual(code, client)
        except MagmaError as exc:
            result[f"visual_{code}"] = f"gagal: {exc}"
        try:
            result[f"helicorder_{code}"] = sync_helicorder(code, client)
        except MagmaError as exc:
            result[f"helicorder_{code}"] = f"gagal: {exc}"

    result["finished_at"] = iso(utcnow())
    return result


def start_scheduler(app) -> None:
    """Pasang penjadwal berjenjang di proses worker."""
    from apscheduler.schedulers.background import BackgroundScheduler

    if app.extensions.get("scheduler") is not None:
        return
    polling = bool(app.config.get("POLLER_ENABLED"))
    maintenance = bool(app.config.get("MAINTENANCE_ENABLED", True))
    if not polling and not maintenance:
        return

    scheduler = BackgroundScheduler(timezone="UTC")
    intervals = app.config["POLL_INTERVALS"]
    codes = app.config["WATCHED_VOLCANO_CODES"]
    state: dict[str, dict] = app.extensions.setdefault("poller_state", {})

    def job(name, func, *args):
        with app.app_context():
            entry = {"last_run": iso(utcnow())}
            state[name] = entry
            try:
                func(*args)
                entry.update({"ok": True, "error": None, "last_ok": iso(utcnow())})
            except MagmaRateLimited as exc:
                entry.update({"ok": False, "error": "rate_limited", "retry_after": exc.retry_after})
                log.warning("MAGMA rate limited, lewati siklus (retry_after=%s)", exc.retry_after)
            except MagmaError as exc:
                entry.update({"ok": False, "error": str(exc)})
                log.warning("Siklus MAGMA gagal, cache lama tetap disajikan: %s", exc)
            except Exception as exc:
                entry.update({"ok": False, "error": type(exc).__name__})
                log.exception("Siklus MAGMA gagal tak terduga")

    def push(name, function, seconds, jitter=None):
        scheduler.add_job(
            job,
            "interval",
            seconds=seconds,
            args=[name, function],
            jitter=jitter if jitter is not None else min(30, max(1, seconds // 4)),
            max_instances=1,
            coalesce=True,
            id=name,
            replace_existing=True,
        )

    if polling:
        push("volcanoes", sync_volcanoes, intervals["volcano_list"])
        push("statuses", sync_statuses, intervals["status_date"])
        push("ven", sync_ven_latest, intervals["ven"])
        push("vona", sync_vona_latest, intervals["vona"])
        push("cap", sync_cap_feed, intervals["cap_feed"])
        push("press", sync_press, intervals["press"])
        push("ground", sync_ground_movements, intervals["ground_movement"])
        push("quake", sync_earthquakes, intervals["earthquake"])
        push("statistics", sync_statistics, intervals["statistics"])
        push("rektek", sync_rektek, intervals["rektek"])
        for code in codes:
            push(f"var:{code}", sync_var, intervals["var"], jitter=60)
            push(f"visual:{code}", sync_visual, intervals["visual"], jitter=60)
            push(f"helicorder:{code}", sync_helicorder, intervals["helicorder"], jitter=60)

    # Job pemeliharaan tetap jalan walau poller MAGMA dimatikan (mis. API yang
    # hanya menyajikan cache): alarm overdue dan retensi PII tidak boleh mati.
    if maintenance:
        from ..plans.overdue import check_overdue, purge_expired
        from ..weather import prune_cache

        push("overdue", check_overdue, app.config["OVERDUE_CHECK_SECONDS"])
        push("retention", purge_expired, 6 * 60 * 60)
        push("prune", prune_remote, 6 * 60 * 60)
        push("prune-alerts", prune_alerts, 6 * 60 * 60)
        push("weather-prune", prune_cache, 24 * 60 * 60)

    scheduler.start()
    app.extensions["scheduler"] = scheduler
    log.info(
        "Penjadwal aktif (%s job; poller=%s, maintenance=%s).",
        len(scheduler.get_jobs()),
        polling,
        maintenance,
    )
