"""Aturan peringatan untuk notifikasi Web Push.

Ambang di sini adalah *ambang pemberitahuan KALDERA*, bukan radius bahaya resmi.
KALDERA tidak menetapkan radius aman dan tidak mengubah status gunung; pesan
selalu menyebut sumber, waktu sumber, waktu evaluasi, dan disclaimer.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from ..models import RemoteRecord, Volcano
from ..utils import haversine_m, iso

QUAKE_MIN_MAGNITUDE = 4.5
QUAKE_DANGER_MAGNITUDE = 6.0
QUAKE_RADIUS_KM = 100
QUAKE_WINDOW_HOURS = 24
VOLCANO_ALERT_RADIUS_KM = 10
VOLCANO_WATCH_RADIUS_KM = 5
# Satu peristiwa tidak diulang sebelum jendela ini lewat.
ALERT_TTL_HOURS = 12

DISCLAIMER = (
    "Ikuti arahan radius PVMBG dan pengelola; KALDERA tidak menetapkan radius aman."
)

SOURCE_QUAKE = "BMKG via MAGMA"
SOURCE_VOLCANO = "MAGMA/PVMBG"


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _aware(value: datetime) -> datetime:
    """Samakan waktu: SQLite mengembalikan UTC tanpa zona, `utcnow()` pun naive."""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    return haversine_m(lat1, lon1, lat2, lon2) / 1000


def _km(value: float) -> str:
    return f"{value:.1f}".replace(".", ",")


def _quake_alerts(
    lat: float, lon: float, now: datetime
) -> tuple[list[dict], datetime | None]:
    rows = (
        RemoteRecord.query.filter_by(kind="quake")
        .order_by(RemoteRecord.occurred_at.desc().nullslast())
        .limit(200)
        .all()
    )
    alerts: list[dict] = []
    newest: datetime | None = None
    for row in rows:
        payload = row.payload if isinstance(row.payload, dict) else {}
        try:
            quake_lat = float(payload.get("latitude"))
            quake_lon = float(payload.get("longitude"))
        except (TypeError, ValueError):
            continue
        occurred = row.occurred_at
        if occurred is None:
            continue
        occurred = _aware(occurred)
        age = now - occurred
        if age < timedelta(0) or age > timedelta(hours=QUAKE_WINDOW_HOURS):
            continue
        try:
            magnitude = float(payload.get("magnitude"))
        except (TypeError, ValueError):
            continue
        if magnitude < QUAKE_MIN_MAGNITUDE:
            continue
        distance = _distance_km(lat, lon, quake_lat, quake_lon)
        if distance > QUAKE_RADIUS_KM:
            continue
        if newest is None or occurred > newest:
            newest = occurred
        place = (payload.get("lokasi") or "").strip()
        tsunami = bool(payload.get("berpotensi_tsunami"))
        try:
            depth = _km(float(payload.get("kedalaman") or 0))
        except (TypeError, ValueError):
            depth = "—"
        alerts.append(
            {
                "key": f"quake:{row.ref}",
                "tone": "danger" if magnitude >= QUAKE_DANGER_MAGNITUDE else "warning",
                "title": f"Gempa M{_km(magnitude)} · {_km(distance)} km dari posisi Anda",
                "body": " ".join(
                    part
                    for part in (
                        f"Pusat gempa {place}." if place else "",
                        "Berpotensi tsunami — ikuti arahan resmi BMKG."
                        if tsunami
                        else "",
                        f"Kedalaman {depth} km.",
                    )
                    if part
                ),
                "meta": f"{SOURCE_QUAKE} · {occurred.isoformat()}",
                "source": SOURCE_QUAKE,
                "source_time": iso(occurred),
                "fetched_at": iso(row.fetched_at),
                "url": "/peringatan",
            }
        )
    return alerts, newest


def _volcano_snapshot(
    lat: float, lon: float
) -> tuple[dict[str, dict], datetime | None]:
    """Gununglevel + jarak untuk semua gunung yang punya koordinat."""
    snapshot: dict[str, dict] = {}
    newest: datetime | None = None
    for volcano in Volcano.query.all():
        if volcano.latitude is None or volcano.longitude is None:
            continue
        distance = _distance_km(lat, lon, volcano.latitude, volcano.longitude)
        snapshot[volcano.code] = {
            "name": volcano.name,
            "level": volcano.level,
            "level_label": volcano.level_label,
            "level_since": iso(volcano.level_since),
            "distance_km": round(distance, 1),
        }
        if volcano.fetched_at and (newest is None or volcano.fetched_at > newest):
            newest = volcano.fetched_at
    return snapshot, newest


def _volcano_alerts(snapshot: dict[str, dict], now: datetime) -> list[dict]:
    alerts: list[dict] = []
    for code, item in snapshot.items():
        level = item["level"] or 0
        if level < 2:
            continue
        distance = item["distance_km"]
        radius = VOLCANO_ALERT_RADIUS_KM if level >= 3 else VOLCANO_WATCH_RADIUS_KM
        if distance > radius:
            continue
        label = item["level_label"] or f"Level {level}"
        alert = {
            "key": f"volcano:{code}:{level}",
            "tone": "danger" if level >= 4 else "warning" if level >= 3 else "info",
            "title": f"Anda ±{_km(distance)} km dari Gunung {item['name']}",
            "body": f"Status resmi {label}. {DISCLAIMER}",
            "meta": f"{SOURCE_VOLCANO} · dievaluasi {iso(now)}",
            "source": SOURCE_VOLCANO,
            "source_time": item["level_since"],
            "fetched_at": iso(now),
            "url": f"/gunung/{code}",
        }
        alerts.append(alert)
    return alerts


def evaluate_position(lat: float, lon: float, now: datetime | None = None) -> dict:
    """Ringkasan posisi: peringatan aktif + status jangkauan pemberitahuan."""
    now = _aware(now or _utcnow())
    quakes, quake_stamp = _quake_alerts(lat, lon, now)
    volcanoes, volcano_stamp = _volcano_snapshot(lat, lon)
    alerts = quakes + _volcano_alerts(volcanoes, now)
    order = {"danger": 0, "warning": 1, "info": 2}
    alerts.sort(key=lambda item: order.get(item["tone"], 3))

    stamps = [
        _aware(stamp) for stamp in (quake_stamp, volcano_stamp) if stamp is not None
    ]
    fetched_at = max(stamps) if stamps else None
    stale = fetched_at is None or (now - fetched_at) > timedelta(hours=2)

    inside = bool(alerts)
    zone_text = (
        f"Di dalam jangkauan pemberitahuan KALDERA: {len(alerts)} peringatan aktif."
        if inside
        else "Di luar jangkauan pemberitahuan KALDERA (gempa M≥4,5 dalam 100 km/24 jam, "
        "gunung level III–IV dalam 10 km, level II dalam 5 km)."
    )
    return {
        "zone": {
            "state": "inside" if inside else "outside",
            "text": zone_text,
            "disclaimer": DISCLAIMER,
        },
        "alerts": alerts,
        "volcanoes": {
            code: item for code, item in volcanoes.items() if (item["level"] or 0) >= 2
        },
        "source": f"{SOURCE_QUAKE}; {SOURCE_VOLCANO}",
        "source_time": iso(fetched_at),
        "fetched_at": iso(now),
        "stale": stale,
        "disclaimer": DISCLAIMER,
    }


def _recent(seen: dict[str, float], now: datetime) -> dict[str, float]:
    cutoff = now.timestamp() - ALERT_TTL_HOURS * 3600
    return {
        key: at
        for key, at in seen.items()
        if isinstance(at, (int, float)) and at >= cutoff
    }


def push_candidates(
    state: dict,
    report: dict,
    now: datetime | None = None,
    *,
    digest_hours: int = 24,
    volcano_radius_km: int = 50,
) -> tuple[dict | None, dict, bool]:
    """Tentukan satu notifikasi berikutnya untuk satu langganan.

    Kembalikan `(payload, state_baru, digest)`. Payload `None` berarti tidak ada
    yang perlu dikirim siklus ini.
    """
    now = _aware(now or _utcnow())
    stamp = int(now.timestamp())
    seen = _recent(state.get("seen") or {}, now)
    levels = dict(state.get("levels") or {})

    new_alerts = [alert for alert in report["alerts"] if alert["key"] not in seen]
    for alert in new_alerts:
        seen[alert["key"]] = stamp

    nearby = {
        code: item
        for code, item in (report.get("volcanoes") or {}).items()
        if item.get("distance_km", float("inf")) <= volcano_radius_km
    }
    changes: list[str] = []
    for code, item in nearby.items():
        previous = levels.get(code)
        current = item.get("level")
        if previous is not None and current is not None and previous != current:
            changes.append(
                f"Status Gunung {item['name']}: Level {previous} → Level {current}."
            )
        if current is not None:
            levels[code] = current

    last_digest = state.get("last_digest_at")
    digest_due = not isinstance(last_digest, (int, float)) or (
        stamp - last_digest >= digest_hours * 3600
    )

    payload: dict | None = None
    digest_sent = False
    zone = report["zone"]
    meta = f"{report['source']} · dievaluasi {report['fetched_at']}"

    if new_alerts:
        top = new_alerts[0]
        extra = len(new_alerts) - 1
        payload = {
            "title": top["title"],
            "body": top["body"] + (f" (+{extra} peringatan lain)" if extra > 0 else ""),
            "tag": top["key"],
            "url": top.get("url") or "/peringatan",
            "meta": f"{top['meta']} · {zone['text']}",
            "tone": top["tone"],
        }
    elif changes:
        payload = {
            "title": changes[0],
            "body": f"{zone['text']} {DISCLAIMER}",
            "tag": "volcano-status",
            "url": "/peringatan",
            "meta": meta,
            "tone": "warning",
        }
    elif digest_due:
        payload = {
            "title": "Status posisi Anda",
            "body": f"{zone['text']} {DISCLAIMER}",
            "tag": "zone-status",
            "url": "/peringatan",
            "meta": meta,
            "tone": "info" if zone["state"] == "outside" else "warning",
        }
        digest_sent = True

    # Push apa pun menunda ringkasan posisi: satu perangkat tidak diberi dua
    # notifikasi dalam jendela digest yang sama.
    state_next = {"seen": seen, "levels": levels}
    if payload is not None:
        state_next["last_digest_at"] = stamp
    elif isinstance(last_digest, (int, float)):
        state_next["last_digest_at"] = last_digest

    return payload, state_next, digest_sent
