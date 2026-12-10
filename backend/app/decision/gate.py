"""Gerbang keputusan: menggabungkan cuaca dengan status resmi MAGMA.

Prinsip (Plan §5.5):
- status MAGMA dan rekomendasi resmi selalu utuh dan tampil di panel sendiri;
- gerbang hanya bisa MEMBATASI tampilan, tidak pernah melonggarkan;
- cuaca tidak pernah mengubah status; cuaca "mendukung" tidak pernah membuka
  gerbang yang tertutup;
- data kedaluwarsa menghasilkan "tidak dapat dinilai".

Fungsi `evaluate()` murni (tanpa I/O) supaya tabel keputusan mudah diuji.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from ..utils import SOURCE_DISCLAIMER, SOURCE_NAME, iso
from . import wording

CLOSED = "closed"
OPEN_REQUIRES_ACK = "open_requires_ack"
OPEN = "open"
NOT_EVALUABLE = "not_evaluable"

WEATHER_SEVERITY = {"mendukung": 0, "perlu waspada": 1, "kurang mendukung": 2}


def worst_weather(*classes: str | None) -> str | None:
    present = [item for item in classes if item]
    if not present:
        return None
    return max(present, key=lambda item: WEATHER_SEVERITY.get(item, 0))


def evaluate(
    *,
    level: int | None,
    level_label: str | None = None,
    level_since: datetime | date | None = None,
    fetched_at: datetime | None = None,
    stale: bool = True,
    path_closed: bool = False,
    closed_reason: str | None = None,
    closed_at: datetime | None = None,
    closed_source: str | None = None,
    weather_class: str | None = None,
    source_time: datetime | date | None = None,
) -> dict[str, Any]:
    """Terapkan tabel keputusan untuk satu gunung/jalur/jendela waktu.

    Urutan: penutupan pengelola -> data kedaluwarsa -> level III/IV -> level II
    -> level I. Level di luar 1-4 tidak ditafsirkan (hasil: tidak dapat dinilai).
    """
    weather = weather_class or None
    base = {
        "level": level,
        # label diteruskan apa adanya dari `latest[].status`
        "level_label": level_label,
        "source": SOURCE_NAME,
        "source_time": iso(source_time or level_since),
        "fetched_at": iso(fetched_at),
        "stale": bool(stale),
        "disclaimer": SOURCE_DISCLAIMER,
        "weather_class": weather,
        "combined_class": None,
        "weather_applied": False,
        "requires_ack": False,
    }

    if path_closed:
        detail = " ".join(
            part
            for part in [
                closed_source or "pengelola jalur",
                iso(closed_at) or "waktu tidak tercatat",
                f"({closed_reason})" if closed_reason else None,
            ]
            if part
        )
        return {
            **base,
            "status": CLOSED,
            "summary": wording.closed_by_manager(detail),
        }

    if stale or fetched_at is None or level is None:
        return {**base, "status": NOT_EVALUABLE, "summary": wording.UNKNOWN}

    if level >= 3:
        return {
            **base,
            "status": CLOSED,
            "summary": wording.closed_level_summary(level, level_label),
        }

    if level == 2:
        combined = worst_weather(weather)
        return {
            **base,
            "status": OPEN_REQUIRES_ACK,
            "requires_ack": True,
            "combined_class": combined,
            "weather_applied": weather is not None,
            "summary": wording.open_ack_summary(weather),
            "note": wording.REQUIRES_ACK,
        }

    if level == 1:
        combined = worst_weather(weather)
        return {
            **base,
            "status": OPEN,
            "combined_class": combined,
            "weather_applied": weather is not None,
            "summary": wording.open_summary(
                iso(source_time or level_since), level, level_label, weather
            ),
        }

    # Level 0 atau nilai lain: jangan ditafsirkan.
    return {**base, "status": NOT_EVALUABLE, "summary": wording.UNKNOWN}
