"""Alarm overdue (F7, Plan §10.7) dan retensi rencana.

Worker memeriksa tiap menit. Pesan menyebut posisi terakhir yang diketahui
beserta waktunya, bukan posisi sekarang.

Email dicoba ulang beberapa kali bila SMTP sedang gagal; percobaan dibatasi
supaya log tidak banjir. `overdue_notified_at` hanya diisi setelah email benar-
benar terkirim, jadi status "terkirim" tidak pernah bohong.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta

from ..extensions import db
from ..models import Checkin, HikePlan, SosEvent
from ..utils import iso, utcnow
from .notify import send_email

log = logging.getLogger(__name__)

MAX_NOTIFY_ATTEMPTS = 6
_attempts: dict[int, int] = {}


def deadline(plan: HikePlan) -> datetime:
    return plan.expected_down_at + timedelta(minutes=plan.tolerance_minutes or 0)


def last_checkin(plan: HikePlan) -> Checkin | None:
    return (
        Checkin.query.filter_by(plan_id=plan.id)
        .order_by(Checkin.checked_at.desc())
        .first()
    )


def find_overdue(now: datetime | None = None) -> list[HikePlan]:
    """Rencana aktif yang melewati batas, plus yang belum berhasil diberitahu."""
    now = now or utcnow()
    plans = HikePlan.query.filter(
        HikePlan.status.in_(["active", "overdue"])
    ).all()
    return [
        plan
        for plan in plans
        if deadline(plan) < now
        and (plan.status == "active" or plan.overdue_notified_at is None)
    ]


def overdue_message(plan: HikePlan) -> str:
    trail = plan.trail
    position = "tidak ada posisi terakhir"
    if plan.last_known_lat is not None and plan.last_known_lon is not None:
        position = f"{plan.last_known_lat:.5f}, {plan.last_known_lon:.5f}"
        if plan.last_known_at:
            position += f" (terakhir {iso(plan.last_known_at)})"

    return (
        f"Rencana pendakian {plan.hiker_name or 'pendaki'} di jalur "
        f"{trail.name if trail else '-'} belum ditutup.\n\n"
        f"Batas waktu turun: {iso(plan.expected_down_at)} "
        f"(+{plan.tolerance_minutes} menit toleransi).\n"
        f"Posisi terakhir yang diketahui: {position}.\n\n"
        "Ini pemberitahuan dari KALDERA, bukan kanal peringatan resmi PVMBG. "
        "Hubungi pendaki atau pengelola jalur untuk konfirmasi."
    )


def check_overdue(now: datetime | None = None) -> dict:
    now = now or utcnow()
    plans = find_overdue(now)
    if len(_attempts) > 1000:  # jaga memori worker
        _attempts.clear()
    sent = 0
    for plan in plans:
        plan.status = "overdue"
        if plan.overdue_notified_at is not None:
            continue
        if not plan.contact_email:
            continue  # tidak ada kanal email; cukup tampil di dashboard
        if _attempts.get(plan.id, 0) >= MAX_NOTIFY_ATTEMPTS:
            continue
        subject = (
            f"[KALDERA] Rencana pendakian belum ditutup: "
            f"{plan.hiker_name or 'pendaki'}"
        )
        if send_email(plan.contact_email, subject, overdue_message(plan)):
            plan.overdue_notified_at = now
            _attempts.pop(plan.id, None)
            sent += 1
        else:
            _attempts[plan.id] = _attempts.get(plan.id, 0) + 1
    db.session.commit()
    if plans:
        log.info("Alarm overdue: %s rencana, %s email terkirim.", len(plans), sent)
    return {"overdue": len(plans), "emails_sent": sent}


def purge_expired(now: datetime | None = None) -> int:
    """Hapus rencana lama beserta kontak (retensi data pribadi)."""
    from flask import current_app

    now = now or utcnow()
    cutoff = now - timedelta(days=current_app.config["PLAN_RETENTION_DAYS"])
    plans = HikePlan.query.filter(
        HikePlan.created_at < cutoff,
        db.or_(
            HikePlan.status.in_(["closed", "overdue"]),
            # Rencana "active" yang ditinggalkan (target turunnya sudah lewat
            # jauh) tetap menyimpan kontak darurat; ini bukan fitur, ini PII.
            db.and_(HikePlan.status == "active", HikePlan.expected_down_at < cutoff),
        ),
    ).all()
    ids = [plan.id for plan in plans]
    if ids:
        Checkin.query.filter(Checkin.plan_id.in_(ids)).delete(synchronize_session=False)
        SosEvent.query.filter(SosEvent.plan_id.in_(ids)).delete(synchronize_session=False)
        for plan in plans:
            db.session.delete(plan)
        db.session.commit()
        for plan_id in ids:
            _attempts.pop(plan_id, None)
    return len(ids)
