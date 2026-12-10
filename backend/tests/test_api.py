"""Uji alur API utama: status, jalur, rencana, SOS, pengelola."""

from datetime import timedelta

from app.utils import iso, utcnow


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.get_json()
    assert body["database"] == "ok"
    assert body["magma_mode"] == "mock"


def test_volcanoes_before_sync(client):
    empty = client.get("/api/volcanoes").get_json()
    assert empty["data"] == []
    assert "Belum ada data MAGMA" in empty["note"]


def test_volcanoes_from_cache(client, seeded):
    body = client.get("/api/volcanoes").get_json()
    assert len(body["data"]) == 3
    assert body["source"] == "MAGMA Indonesia, PVMBG"
    assert body["disclaimer"] == "Bukan kanal peringatan resmi PVMBG."
    assert body["fetched_at"]

    krakatau = next(item for item in body["data"] if item["code"] == "KRA")
    assert krakatau["level"] == 3
    assert krakatau["level_label"] == "Level III (Siaga)"


def test_volcano_detail_contains_source_values(client, seeded):
    body = client.get("/api/volcanoes/KRA").get_json()
    assert body["data"]["latest_var"]["noticenumber"] == "202612100600"
    assert "radius 5 km" in body["data"]["latest_var"]["recommendation"]

    semeru = client.get("/api/volcanoes/SMR").get_json()
    assert semeru["data"]["latest_vona"]["color_code"] == "ORANGE"
    assert semeru["data"]["latest_ven"]["level_label"] == "Level II (Waspada)"

    missing = client.get("/api/volcanoes/XXX")
    assert missing.status_code == 404


def test_alerts_and_source_page(client, seeded):
    alerts = client.get("/api/alerts").get_json()
    assert len(alerts["data"]) == 2
    assert alerts["data"][0]["stale"] in (True, False)
    assert alerts["source_time"] is not None

    source = client.get("/api/source").get_json()
    krakatau = next(
        item for item in source["data"]["volcanoes"] if item["code"] == "KRA"
    )
    assert krakatau["ga_status"] == 3
    assert krakatau["level_label_from_source"] == "Level III (Siaga)"
    assert "202612100600" in source["data"]["var"]["KRA"][0]["noticenumber"]


def test_trails_conditions_gate_closed_at_level_three(client, seeded):
    trails = client.get("/api/trails").get_json()["data"]
    assert len(trails) == 2
    trail_id = trails[0]["id"]

    conditions = client.get(f"/api/trails/{trail_id}/conditions").get_json()
    assert conditions["data"]["gate"]["status"] == "closed"
    assert conditions["data"]["weather_enabled"] is False
    assert conditions["data"]["weather"] is None


def test_trail_detail_has_exposure_summary(client, seeded):
    trail = client.get("/api/trails").get_json()["data"][0]
    body = client.get(f"/api/trails/{trail['id']}").get_json()["data"]

    exposure = body["exposure"]
    assert exposure["point_count"] == 5
    assert exposure["max_krb_level"] == 3
    assert "krb_3" in exposure["percent_by_krb"]
    # Kawah diambil dari cache MAGMA (KRA), bukan dikarang.
    assert exposure["distance_to_crater_m"] is not None


def test_compare_has_no_single_score(client, seeded):
    trails = client.get("/api/trails").get_json()["data"]
    ids = ",".join(str(trail["id"]) for trail in trails)
    body = client.get(f"/api/compare?trails={ids}").get_json()
    assert len(body["data"]["trails"]) == 2
    assert "Tidak ada skor tunggal" in body["data"]["note"]
    assert "skor" not in body["data"]["trails"][0]
    assert body["data"]["trails"][0]["exposure"]["distance_to_crater_m"] is not None


def test_offline_manifest_absent(client, seeded):
    response = client.get("/api/offline/Anak%20Krakatau/manifest")
    assert response.status_code == 404
    assert "belum dibuat" in response.get_json()["error"]


def test_plan_flow_and_idempotency(client, seeded):
    trail_id = client.get("/api/trails").get_json()["data"][0]["id"]
    start = utcnow() + timedelta(hours=1)

    invalid = client.post(
        "/api/plans",
        json={
            "trail_id": trail_id,
            "hiker_name": "Pendaki Uji",
            "start_at": iso(start),
            "expected_down_at": iso(start + timedelta(hours=4)),
            "contact": {"name": "Kontak", "email": "bukan-email"},
        },
    )
    assert invalid.status_code == 422

    created = client.post(
        "/api/plans",
        json={
            "trail_id": trail_id,
            "hiker_name": "Pendaki Uji",
            "start_at": iso(start),
            "expected_down_at": iso(start + timedelta(hours=4)),
            "tolerance_minutes": 30,
            "contact": {"name": "Kontak", "email": "kontak@example.com"},
        },
    )
    assert created.status_code == 201
    plan = created.get_json()["data"]
    token = plan["token"]
    assert plan["status"] == "active"
    assert plan["has_contact_email"] is True
    assert "contact_name" in plan and "contact" not in plan

    event = {
        "client_event_id": "event-0001",
        "checked_at": iso(utcnow()),
        "latitude": -6.10,
        "longitude": 105.42,
        "kind": "manual",
    }
    first = client.post(f"/api/plans/{token}/checkin", json=event)
    assert first.status_code == 200
    duplicate = client.post(f"/api/plans/{token}/checkin", json=event)
    assert duplicate.get_json()["duplicate"] is True

    sos_body = {
        "token": token,
        "client_event_id": "sos-00001",
        "latitude": -6.101,
        "longitude": 105.423,
        "client_time": iso(utcnow()),
    }
    sos = client.post("/api/sos", json=sos_body)
    assert sos.status_code == 201
    assert sos.get_json()["status_label"] == "Terkirim ke server"
    sos_again = client.post("/api/sos", json=sos_body)
    assert sos_again.get_json()["duplicate"] is True

    closed = client.post(f"/api/plans/{token}/close")
    assert closed.get_json()["data"]["status"] == "closed"

    after_close = client.post(f"/api/plans/{token}/checkin", json=event)
    assert after_close.status_code == 404


def test_plan_out_of_range_coordinate_rejected(client, seeded):
    trail_id = client.get("/api/trails").get_json()["data"][0]["id"]
    start = utcnow() + timedelta(hours=1)
    response = client.post(
        "/api/plans",
        json={
            "trail_id": trail_id,
            "hiker_name": "Pendaki",
            "start_at": iso(start),
            "expected_down_at": iso(start + timedelta(hours=2)),
            "contact": {"name": "Kontak", "phone": "08123456789"},
        },
    )
    token = response.get_json()["data"]["token"]
    bad = client.post(
        f"/api/plans/{token}/checkin",
        json={
            "client_event_id": "event-0002",
            "latitude": 40.0,
            "longitude": -100.0,
        },
    )
    assert bad.status_code == 422


def test_manager_login_and_overview(client, seeded):
    assert client.get("/api/manager/overview").status_code == 401

    wrong = client.post(
        "/api/auth/login",
        json={"email": "manager@example.com", "password": "salah-sekali"},
    )
    assert wrong.status_code == 401

    login = client.post(
        "/api/auth/login",
        json={"email": "manager@example.com", "password": "rahasia12345"},
    )
    assert login.status_code == 200
    token = login.get_json()["data"]["token"]

    overview = client.get(
        "/api/manager/overview", headers={"Authorization": f"Bearer {token}"}
    )
    assert overview.status_code == 200
    counts = overview.get_json()["data"]["counts"]
    assert counts["volcanoes"] == 3
    assert counts["volcanoes_stale"] == 0


def test_trail_closure_requires_manager(client, seeded):
    trail_id = client.get("/api/trails").get_json()["data"][0]["id"]
    anonymous = client.post(
        f"/api/manager/trails/{trail_id}/closure", json={"closed": True}
    )
    assert anonymous.status_code == 401

    login = client.post(
        "/api/auth/login",
        json={"email": "manager@example.com", "password": "rahasia12345"},
    ).get_json()
    closed = client.post(
        f"/api/manager/trails/{trail_id}/closure",
        json={"closed": True, "reason": "Uji penutupan"},
        headers={"Authorization": f"Bearer {login['data']['token']}"},
    )
    assert closed.status_code == 200
    assert closed.get_json()["data"]["closed"] is True

    conditions = client.get(f"/api/trails/{trail_id}/conditions").get_json()
    assert conditions["data"]["gate"]["status"] == "closed"
    assert "pengelola" in conditions["data"]["gate"]["summary"]
