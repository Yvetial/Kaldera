"""Uji langganan Web Push dan aturan peringatan posisi."""

from datetime import UTC, datetime, timedelta

from app.push.alerts import evaluate_position, push_candidates

ENDPOINT = "https://fcm.googleapis.com/fcm/send/abcdefghijklmnopqrstuvwxyz"


def subscribe(client, endpoint=ENDPOINT, **overrides):
    body = {
        "endpoint": endpoint,
        "keys": {"p256dh": "B" * 60, "auth": "a" * 20},
        "position": {"lat": -7.54, "lon": 110.44},
    }
    body.update(overrides)
    return client.post("/api/push/subscribe", json=body)


def test_config_reports_disabled_without_keys(client):
    data = client.get("/api/push/config").get_json()["data"]
    assert data["enabled"] is False
    assert data["public_key"] is None
    assert "radius aman" in data["disclaimer"]


def test_subscribe_upserts_and_requires_https(client):
    first = subscribe(client)
    assert first.status_code == 201
    assert first.get_json()["data"]["subscription"]["endpoint"] == ENDPOINT

    again = subscribe(client, keys={"p256dh": "C" * 60, "auth": "b" * 20})
    assert again.status_code == 200

    bad = subscribe(client, endpoint="http://fcm.googleapis.com/fcm/send/abcdef")
    assert bad.status_code in (400, 415, 422)

    # Host di luar layanan push resmi ditolak (cegah SSRF).
    stranger = subscribe(client, endpoint="https://10.0.0.1/sub/abcdefghijklmnopqrstuvwxyz")
    assert stranger.status_code == 422


def test_position_update_and_unsubscribe(client):
    subscribe(client)
    moved = client.post(
        "/api/push/position", json={"endpoint": ENDPOINT, "lat": -7.6, "lon": 110.5}
    )
    assert moved.status_code == 200
    zone = moved.get_json()["data"]["zone"]
    assert zone["zone"]["state"] in {"inside", "outside"}
    assert "KALDERA tidak menetapkan radius aman" in zone["disclaimer"]

    removed = client.delete("/api/push/subscribe", json={"endpoint": ENDPOINT})
    assert removed.get_json()["data"]["deleted"] == 1
    missing = client.post(
        "/api/push/position", json={"endpoint": ENDPOINT, "lat": -7.6, "lon": 110.5}
    )
    assert missing.status_code == 404


def test_zone_never_claims_safe(app):
    with app.app_context():
        report = evaluate_position(-7.54, 110.44)
    assert report["zone"]["state"] in {"inside", "outside"}
    assert "tidak menetapkan radius aman" in report["zone"]["disclaimer"]
    assert "stale" in report and "fetched_at" in report and report["source"]


def test_push_candidates_deduplicate_and_digest():
    now = datetime(2026, 12, 12, 3, 0, tzinfo=UTC)
    report = {
        "alerts": [
            {
                "key": "quake:abc",
                "tone": "warning",
                "title": "Gempa M5,0 · 20 km dari posisi Anda",
                "body": "Pusat gempa laut.",
                "meta": "BMKG via MAGMA",
                "url": "/peringatan",
            }
        ],
        "volcanoes": {"MER": {"name": "Merapi", "level": 3, "distance_km": 12.0}},
        "zone": {
            "state": "inside",
            "text": "Di dalam jangkauan pemberitahuan KALDERA.",
            "disclaimer": "x",
        },
        "source": "BMKG via MAGMA; MAGMA/PVMBG",
        "fetched_at": "2026-12-12T03:00:00Z",
        "stale": False,
    }

    first, state, digest = push_candidates({}, report, now, digest_hours=24)
    assert first is not None and first["tag"] == "quake:abc"
    assert digest is False

    second, state, _ = push_candidates(
        state, report, now + timedelta(minutes=5), digest_hours=24
    )
    assert second is None  # kunci sama tidak dikirim ulang

    quiet = dict(report)
    quiet["alerts"] = []
    later = now + timedelta(hours=25)
    digest_payload, state, digest_sent = push_candidates(
        state, quiet, later, digest_hours=24
    )
    assert digest_sent is True
    assert digest_payload["tag"] == "zone-status"
    assert "Di dalam jangkauan" in digest_payload["body"]


def test_push_candidates_notify_volcano_level_change():
    now = datetime(2026, 12, 12, 3, 0, tzinfo=UTC)
    base = {
        "alerts": [],
        "volcanoes": {"MER": {"name": "Merapi", "level": 2, "distance_km": 12.0}},
        "zone": {
            "state": "outside",
            "text": "Di luar jangkauan pemberitahuan KALDERA.",
            "disclaimer": "x",
        },
        "source": "MAGMA/PVMBG",
        "fetched_at": "2026-12-12T03:00:00Z",
        "stale": False,
    }
    _payload, state, _ = push_candidates({}, base, now, digest_hours=24)

    raised = dict(base)
    raised["volcanoes"] = {"MER": {"name": "Merapi", "level": 3, "distance_km": 12.0}}
    payload, state, _ = push_candidates(
        state, raised, now + timedelta(minutes=5), digest_hours=24
    )
    assert payload is not None
    assert "Level 2 → Level 3" in payload["title"]
    assert state["levels"]["MER"] == 3


def test_quake_alerts_accept_naive_utc_from_sqlite(app):
    """SQLite mengembalikan `occurred_at` tanpa zona, `utcnow()` pun naive."""
    from app.extensions import db
    from app.models import RemoteRecord

    occurred = datetime(2026, 12, 12, 3, 0)  # naive UTC seperti isi basis data
    with app.app_context():
        db.session.add(
            RemoteRecord(
                kind="quake",
                ref="uji-naive",
                occurred_at=occurred,
                fetched_at=occurred,
                payload={
                    "latitude": -7.54,
                    "longitude": 110.44,
                    "magnitude": 5.2,
                    "kedalaman": 12,
                    "lokasi": "10 km barat daya Sleman",
                },
            )
        )
        db.session.commit()

        report = evaluate_position(
            -7.54, 110.44, occurred.replace(tzinfo=None) + timedelta(hours=1)
        )
        assert [alert["key"] for alert in report["alerts"]] == ["quake:uji-naive"]
        assert report["stale"] is False


def test_quake_alerts_ignore_events_outside_window(app):
    from app.extensions import db
    from app.models import RemoteRecord

    occurred = datetime(2026, 12, 10, 3, 0)
    with app.app_context():
        db.session.add(
            RemoteRecord(
                kind="quake",
                ref="uji-lama",
                occurred_at=occurred,
                fetched_at=occurred,
                payload={
                    "latitude": -7.54,
                    "longitude": 110.44,
                    "magnitude": 6.4,
                    "kedalaman": 10,
                },
            )
        )
        db.session.commit()

        report = evaluate_position(-7.54, 110.44, occurred + timedelta(hours=30))
        assert report["alerts"] == []
