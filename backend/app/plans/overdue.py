"""Alarm overdue (F7, Plan §10.7).

Worker memeriksa tiap menit. Pesan menyebut posisi terakhir yang diketahui
beserta waktunya, bukan posisi sekarang.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta

from ..extensions import db
from ..models import Checkin, HikePlan
from ..utils import iso, utcnow
from .notify import send_email

log = logging.getLogger(__name__)


def deadline(plan: HikePlan) -> datetime:
    return plan.expected_down_at + timedelta(minutes=plan.tolerance_minutes or 0)


def last_checkin(plan: HikePlan) -> Checkin | None:
    return (
        Checkin.query.filter_by(plan_id=plan.id)
        .order_by(Checkin.checked_at.desc())
        .first()
    )


def find_overdue(now: datetime | None = None) -> list[HikePlan]:
    now = now or utcnow()
    plans = HikePlan.query.filter(HikePlan.status == "active").all()
    return [plan for plan in plans if deadline(plan) < now]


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
    sent = 0
    for plan in plans:
        plan.status = "overdue"
        plan.overdue_notified_at = now
        if plan.contact_email:
            subject = f"[KALDERA] Rencana pendakian belum ditutup — {plan.hiker_name or 'pendaki'}"
            if send_email(plan.contact_email, subject, overdue_message(plan)):
                sent += 1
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
        HikePlan.status.in_(["closed", "overdue"]),
    ).all()
    for plan in plans:
        Checkin.query.filter_by(plan_id=plan.id).delete()
        from ..models import SosEvent

        SosEvent.query.filter_by(plan_id=plan.id).delete()
        db.session.delete(plan)
    db.session.commit()
    return len(plans)
