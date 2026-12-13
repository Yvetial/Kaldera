"""Uji akun pendaki dan sinkronisasi riwayat pendakian."""

PASSWORD = "rahasia12345"


def register(client, email, display_name=None):
    body = {"email": email, "password": PASSWORD}
    if display_name:
        body["display_name"] = display_name
    return client.post("/api/account/register", json=body)


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def hike_body(record_id="rec-0001-abcd", **overrides):
    body = {
        "client_record_id": record_id,
        "plan_token": "tok_abcdefghijklmnop",
        "trail_id": 1,
        "mountain_name": "Gunung Merbabu",
        "trail_name": "Wekas - Puncak",
        "started_at": "2026-12-12T01:00:00Z",
        "ended_at": "2026-12-12T09:30:00Z",
        "track": [
            {"lat": -7.45, "lon": 110.43, "at": 1_766_000_000_000},
            {"lat": -7.44, "lon": 110.44, "at": 1_766_000_600_000},
        ],
        "stats": {"distance_km": 7.4, "ascent_m": 1200, "duration_min": 510},
    }
    body.update(overrides)
    return body


def test_register_and_me(client):
    response = register(client, "Pendaki@Example.com", "Rani")
    assert response.status_code == 201
    data = response.get_json()["data"]
    assert data["account"]["email"] == "pendaki@example.com"
    assert data["account"]["display_name"] == "Rani"
    assert data["expires_in"] > 0

    me = client.get("/api/account/me", headers=auth(data["token"]))
    assert me.status_code == 200
    assert me.get_json()["data"]["email"] == "pendaki@example.com"


def test_register_rejects_duplicate_email(client):
    assert register(client, "sama@example.com").status_code == 201
    again = register(client, "SAMA@example.com")
    assert again.status_code == 409


def test_me_requires_token(client):
    assert client.get("/api/account/me").status_code == 401


def test_login_rejects_bad_password(client):
    register(client, "login@example.com")
    bad = client.post(
        "/api/account/login", json={"email": "login@example.com", "password": "salah-sekali"}
    )
    assert bad.status_code == 401
    good = client.post(
        "/api/account/login", json={"email": "login@example.com", "password": PASSWORD}
    )
    assert good.status_code == 200
    assert good.get_json()["data"]["token"]


def test_hike_upload_is_idempotent(client):
    token = register(client, "hike@example.com").get_json()["data"]["token"]
    first = client.post("/api/account/hikes", json=hike_body(), headers=auth(token))
    assert first.status_code == 201
    record_id = first.get_json()["data"]["id"]

    second = client.post(
        "/api/account/hikes",
        json=hike_body(stats={"distance_km": 8.1}),
        headers=auth(token),
    )
    assert second.status_code == 200
    assert second.get_json()["data"]["id"] == record_id
    assert second.get_json()["data"]["stats"]["distance_km"] == 8.1

    listed = client.get("/api/account/hikes", headers=auth(token)).get_json()["data"]
    assert len(listed) == 1


def test_hikes_are_isolated_between_accounts(client):
    owner = register(client, "owner@example.com").get_json()["data"]["token"]
    other = register(client, "other@example.com").get_json()["data"]["token"]
    record_id = (
        client.post("/api/account/hikes", json=hike_body(), headers=auth(owner))
        .get_json()["data"]["id"]
    )

    assert client.get(f"/api/account/hikes/{record_id}", headers=auth(other)).status_code == 404
    assert client.delete(f"/api/account/hikes/{record_id}", headers=auth(other)).status_code == 404
    assert client.get("/api/account/hikes", headers=auth(other)).get_json()["data"] == []

    assert client.get(f"/api/account/hikes/{record_id}", headers=auth(owner)).status_code == 200
    assert client.delete(f"/api/account/hikes/{record_id}", headers=auth(owner)).status_code == 200
    assert client.get(f"/api/account/hikes/{record_id}", headers=auth(owner)).status_code == 404


def test_hike_rejects_invalid_track_point(client):
    token = register(client, "bad@example.com").get_json()["data"]["token"]
    body = hike_body(track=[{"lat": 48.85, "lon": 2.35, "at": 1}])
    response = client.post("/api/account/hikes", json=body, headers=auth(token))
    assert response.status_code == 422

def test_hike_fills_mountain_name_from_trail(client, app):
    """Catatan tanpa paket offline tetap dapat nama gunung dari basis data."""
    with app.app_context():
        from app.extensions import db
        from app.models import Mountain, Trail

        mountain = Mountain(name="Gunung Uji", magma_code="UJI")
        db.session.add(mountain)
        db.session.flush()
        trail = Trail(mountain_id=mountain.id, name="Jalur Uji")
        db.session.add(trail)
        db.session.commit()
        trail_id = trail.id

    token = register(client, "tanpa-paket@example.com").get_json()["data"]["token"]
    body = hike_body(trail_id=trail_id, mountain_name=None, trail_name=None)
    response = client.post("/api/account/hikes", json=body, headers=auth(token))
    assert response.status_code == 201
    data = response.get_json()["data"]
    assert data["mountain_name"] == "Gunung Uji"
    assert data["trail_name"] == "Jalur Uji"
