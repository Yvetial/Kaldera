"""Uji endpoint geohazard P1, scoping pengelola, dan pengerasan input."""

from datetime import timedelta

from app.extensions import db
from app.models import HikePlan, ManagerUser, Mountain, Trail
from app.security.auth import hash_password
from app.utils import iso, utcnow


def _login(client, email="manager@example.com", password="rahasia12345"):
    body = client.post(
        "/api/auth/login", json={"email": email, "password": password}
    ).get_json()
    return {"Authorization": f"Bearer {body['data']['token']}"}


def _make_manager(app, email, codes):
    with app.app_context():
        db.session.add(
            ManagerUser(
                email=email,
                password_hash=hash_password("rahasia12345"),
                role="manager",
                volcano_codes=codes,
            )
        )
        db.session.commit()


def test_hazards_and_press(client, seeded):
    hazards = client.get("/api/hazards").get_json()
    assert len(hazards["data"]["ground_movement"]) == 2
    assert len(hazards["data"]["earthquake"]) == 1
    assert hazards["data"]["statistics"]["data"]["var"] == 26
    assert hazards["data"]["rektek"]["data"]["lapsus"]["context"]
    assert hazards["source"] == "MAGMA Indonesia, PVMBG"

    press = client.get("/api/press").get_json()
    assert len(press["data"]) == 2
    only_kra = client.get("/api/press?code=KRA").get_json()
    assert len(only_kra["data"]) == 1
    assert only_kra["data"][0]["volcano_code"] == "KRA"


def test_visual_frames_and_detail(client, seeded):
    body = client.get("/api/volcanoes/KRA/visual").get_json()
    assert len(body["data"]) == 2
    assert body["data"][0]["id"].startswith("KRA:")
    assert body["data"][0]["data"]["urls"]

    detail = client.get("/api/volcanoes/KRA").get_json()["data"]
    assert detail["latest_press"]["id"]
    assert "PENINGKATAN" in detail["latest_press"]["title"]

    other = client.get("/api/volcanoes/SMR/visual").get_json()
    assert other["data"] == []
    assert client.get("/api/volcanoes/XXX/visual").status_code == 404


def test_cache_policy_and_security_headers(client, seeded):
    public = client.get("/api/hazards")
    assert public.headers["Cache-Control"].startswith("public")
    assert public.headers["X-Content-Type-Options"] == "nosniff"
    assert public.headers["X-Frame-Options"] == "DENY"

    sensitive = client.get("/api/plans/token-tidak-ada-123456")
    assert sensitive.status_code == 404
    assert sensitive.headers["Cache-Control"] == "no-store"


def test_plan_rejects_header_injection_attempt(client, seeded):
    trail_id = client.get("/api/trails").get_json()["data"][0]["id"]
    start = utcnow() + timedelta(hours=1)
    response = client.post(
        "/api/plans",
        json={
            "trail_id": trail_id,
            "hiker_name": "Pendaki\nBcc: evil@example.com",
            "start_at": iso(start),
            "expected_down_at": iso(start + timedelta(hours=4)),
            "contact": {"name": "Kontak", "email": "kontak@example.com"},
        },
    )
    assert response.status_code == 422


def test_manager_scoping_and_sos_close(client, seeded, app):
    with app.app_context():
        semeru = Mountain(name="Semeru", magma_code="SMR")
        db.session.add(semeru)
        db.session.flush()
        smr_trail = Trail(
            mountain_id=semeru.id,
            name="Jalur Semeru (uji)",
            geometry=[[-8.1, 112.9], [-8.09, 112.92]],
        )
        db.session.add(smr_trail)
        db.session.commit()
        smr_trail_id = smr_trail.id

    _make_manager(app, "semeru@example.com", ["SMR"])
    smr_headers = _login(client, "semeru@example.com")

    # Pengelola SMR tidak boleh menutup jalur KRA.
    trails = client.get("/api/trails").get_json()["data"]
    kra_trail = next(item for item in trails if item["magma_code"] == "KRA")
    denied = client.post(
        f"/api/manager/trails/{kra_trail['id']}/closure",
        json={"closed": True},
        headers=smr_headers,
    )
    assert denied.status_code == 403

    allowed = client.post(
        f"/api/manager/trails/{smr_trail_id}/closure",
        json={"closed": True, "reason": "Uji"},
        headers=smr_headers,
    )
    assert allowed.status_code == 200
    assert allowed.get_json()["data"]["closed"] is True


def test_sos_close_requires_scope(client, seeded, app):
    trail_id = client.get("/api/trails").get_json()["data"][0]["id"]
    start = utcnow() + timedelta(hours=1)
    plan = client.post(
        "/api/plans",
        json={
            "trail_id": trail_id,
            "hiker_name": "Pendaki",
            "start_at": iso(start),
            "expected_down_at": iso(start + timedelta(hours=3)),
            "contact": {"name": "Kontak", "email": "kontak@example.com"},
        },
    ).get_json()["data"]
    token = plan["token"]
    sos = client.post(
        "/api/sos",
        json={
            "token": token,
            "client_event_id": "sos-abc-01",
            "latitude": -6.101,
            "longitude": 105.423,
        },
    )
    assert sos.status_code == 201
    sos_id = sos.get_json()["data"]["id"]

    _make_manager(app, "other@example.com", ["SMR"])
    other = _login(client, "other@example.com")
    assert client.post(f"/api/manager/sos/{sos_id}/close", headers=other).status_code == 403

    kra = _login(client)
    closed = client.post(f"/api/manager/sos/{sos_id}/close", headers=kra)
    assert closed.status_code == 200
    assert closed.get_json()["data"]["status"] == "closed"

    detail = client.get(f"/api/plans/{token}").get_json()["data"]
    assert detail["sos"][0]["status"] == "closed"


def test_overdue_marks_and_notifies_once(client, seeded, app):
    with app.app_context():
        trail = Trail.query.first()
        plan = HikePlan(
            token="overdue-token-1234567890",
            trail_id=trail.id,
            hiker_name="Telat",
            contact_email="kontak@example.com",
            start_at=utcnow() - timedelta(hours=10),
            expected_down_at=utcnow() - timedelta(hours=5),
            tolerance_minutes=30,
            status="active",
        )
        db.session.add(plan)
        db.session.commit()

        from app.plans.overdue import check_overdue

        first = check_overdue()
        second = check_overdue()
        assert first["overdue"] >= 1
        # SMTP tidak aktif di test: status overdue, tetapi belum ditandai terkirim.
        assert second["emails_sent"] == 0
        row = HikePlan.query.filter_by(token="overdue-token-1234567890").first()
        assert row.status == "overdue"
        assert row.overdue_notified_at is None


def test_detail_endpoints_and_helicorder(client, seeded):
    press = client.get("/api/press").get_json()["data"][0]
    detail = client.get(f"/api/press/{press['id']}").get_json()["data"]
    assert detail["id"] == press["id"]
    assert detail["data"]["title"]

    ground = client.get("/api/hazards").get_json()["data"]["ground_movement"][0]
    ground_detail = client.get(f"/api/hazards/ground/{ground['id']}").get_json()["data"]
    assert ground_detail["id"] == ground["id"]
    assert ground_detail["data"]["judul"]

    assert client.get("/api/hazards/vona/xxx").status_code == 404
    assert client.get("/api/press/tidak-ada").status_code == 404

    helicorder = client.get("/api/volcanoes/KRA/helicorder").get_json()["data"]
    assert len(helicorder) == 1
    assert helicorder[0]["scnl"] == "KRA1_EHZ_VG_00"
    assert helicorder[0]["data"]["preview"]["url"]

    alert = client.get("/api/alerts").get_json()["data"][0]
    alert_detail = client.get(f"/api/alerts/{alert['identifier']}").get_json()["data"]
    assert alert_detail["identifier"] == alert["identifier"]
    if alert_detail["cap"]:
        assert isinstance(alert_detail["cap"]["sent_at"], str)
        assert alert_detail["cap"]["sent_at"].endswith("Z")
    assert client.get("/api/alerts/tidak-ada").status_code == 404
