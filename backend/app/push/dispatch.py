"""Penjadwalan dan eksekusi pengiriman notifikasi Web Push."""

from __future__ import annotations

import logging

from ..extensions import db
from ..models import PushSubscription
from ..utils import iso, utcnow
from .alerts import evaluate_position, push_candidates
from .sender import send_push

log = logging.getLogger(__name__)


def dispatch_once(app) -> dict:
    """Satu siklus evaluasi untuk semua langganan (maks. satu push per langganan)."""
    now = utcnow()
    digest_hours = int(app.config.get("PUSH_DIGEST_HOURS", 24))
    volcano_radius = int(app.config.get("PUSH_VOLCANO_RADIUS_KM", 50))
    stats = {
        "subscriptions": 0,
        "sent": 0,
        "skipped": 0,
        "gone": 0,
        "errors": 0,
        "disabled": False,
    }
    sent_keys: list[str] = []

    for sub in PushSubscription.query.all():
        stats["subscriptions"] += 1
        if not sub.has_position:
            stats["skipped"] += 1
            continue

        report = evaluate_position(sub.latitude, sub.longitude, now)
        payload, state, _digest = push_candidates(
            sub.state or {},
            report,
            now,
            digest_hours=digest_hours,
            volcano_radius_km=volcano_radius,
        )
        if payload is None:
            # Tidak ada yang dikirim: tandai "sudah dilihat" agar tidak diulang.
            sub.state = state
            stats["skipped"] += 1
            db.session.commit()
            continue

        status, message = send_push(sub, payload, app)
        if status == "sent":
            # State baru hanya disimpan setelah pengiriman benar-benar sukses,
            # supaya kegagalan sementara tidak menghapus peringatan.
            sub.state = state
            sub.last_push_at = now
            sub.last_error = None
            stats["sent"] += 1
            sent_keys.append(payload.get("tag") or payload["title"])
        elif status == "gone":
            db.session.delete(sub)
            stats["gone"] += 1
            log.info("Langganan push mati dihapus: %s", message)
        elif status == "disabled":
            stats["disabled"] = True
            db.session.commit()
            return stats
        else:
            sub.last_error = message
            stats["errors"] += 1
        # Commit per langganan: I/O jaringan di atas tidak boleh menahan lock
        # tulis SQLite sampai seluruh daftar selesai.
        db.session.commit()
    stats["at"] = iso(now)
    stats["tags"] = sent_keys[:5]
    return stats


def start_push_scheduler(app) -> None:
    """Jalankan siklus push berkala di proses API.

    Harus hanya hidup di satu proses worker (satu instance API), sama seperti
    penjadwal MAGMA.
    """
    if not app.config.get("PUSH_ENABLED"):
        return
    if app.extensions.get("push_scheduler") is not None:
        return

    from apscheduler.schedulers.background import BackgroundScheduler

    interval = max(60, int(app.config.get("PUSH_INTERVAL_SECONDS", 300)))
    scheduler = BackgroundScheduler(timezone="UTC")

    def job():
        with app.app_context():
            try:
                stats = dispatch_once(app)
                if stats["sent"]:
                    log.info("Push terkirim: %s", stats["sent"])
            except Exception:
                log.exception("Siklus push gagal")

    scheduler.add_job(
        job,
        "interval",
        seconds=interval,
        id="push_dispatch",
        max_instances=1,
        coalesce=True,
        jitter=min(30, max(1, interval // 10)),
    )
    scheduler.start()
    app.extensions["push_scheduler"] = scheduler
