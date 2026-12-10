"""Uji aturan token MAGMA: coba token dulu, login hanya setelah 401."""

import json
import stat

import pytest

from app.magma import client as client_module
from app.magma.client import MagmaClient, MagmaRateLimited, MagmaUnauthorized


class FakeResponse:
    def __init__(self, status_code=200, payload=None, text=None, headers=None):
        self.status_code = status_code
        self._payload = payload or {}
        self.text = text if text is not None else json.dumps(self._payload)
        self.headers = headers or {}

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"status {self.status_code}")


def make_config(tmp_path, **overrides):
    config = {
        "MAGMA_BASE_URL": "https://magma.test/data",
        "MAGMA_MODE": "live",
        "MAGMA_APP_ID": "app-id",
        "MAGMA_SECRET_KEY": "secret-key",
        "MAGMA_TIMEOUT_SECONDS": 1,
        "MAGMA_MAX_RETRIES": 0,
        "MAGMA_FIXTURE_DIR": "",
        "MAGMA_TOKEN_FILE": str(tmp_path / "magma_token.json"),
    }
    config.update(overrides)
    return config


@pytest.fixture()
def live(monkeypatch, tmp_path):
    """Rekam panggilan login dan request tanpa jaringan."""
    calls = {"login": 0, "request": 0, "auth_headers": []}
    responses = {"request": []}

    def fake_post(url, params=None, timeout=None):
        calls["login"] += 1
        return FakeResponse(200, {"token": "new-token", "expired_at": "2028-04-09 00:00:00"})

    def fake_request(method, url, params=None, headers=None, timeout=None):
        calls["request"] += 1
        calls["auth_headers"].append(headers.get("Authorization"))
        if responses["request"]:
            return responses["request"].pop(0)
        return FakeResponse(200, [{"ga_code": "KRA"}])

    monkeypatch.setattr(client_module.httpx, "post", fake_post)
    monkeypatch.setattr(client_module.httpx, "request", fake_request)
    return client_module, calls, responses, make_config(tmp_path)


def test_existing_token_is_used_without_login(live):
    _module, calls, _responses, config = live
    magma = MagmaClient(config)
    magma._token = "old-token"

    magma.get_json("/api/v2/volcano/list")

    assert calls["login"] == 0
    assert calls["auth_headers"] == ["Bearer old-token"]


def test_login_only_after_401_and_new_token_reused(live):
    _module, calls, responses, config = live
    responses["request"] = [FakeResponse(401), FakeResponse(200, [{"ga_code": "KRA"}])]
    magma = MagmaClient(config)
    magma._token = "rejected-token"

    magma.get_json("/api/v2/volcano/list")

    assert calls["login"] == 1
    assert calls["request"] == 2
    assert calls["auth_headers"] == ["Bearer rejected-token", "Bearer new-token"]
    assert magma._token == "new-token"


def test_second_401_stops_without_login_loop(live):
    _module, calls, responses, config = live
    responses["request"] = [FakeResponse(401), FakeResponse(401)]
    magma = MagmaClient(config)
    magma._token = "rejected-token"

    with pytest.raises(MagmaUnauthorized):
        magma.get_json("/api/v2/volcano/list")

    assert calls["login"] == 1
    assert calls["request"] == 2


def test_login_once_when_no_token(live):
    _module, calls, _responses, config = live
    magma = MagmaClient(config)

    magma.get_json("/api/v2/volcano/list")

    assert calls["login"] == 1
    assert calls["auth_headers"] == ["Bearer new-token"]


def test_token_survives_restart_via_protected_file(live, tmp_path):
    _module, calls, _responses, config = live
    first = MagmaClient(config)
    first.get_json("/api/v2/volcano/list")  # memicu login + simpan
    assert calls["login"] == 1

    token_file = tmp_path / "magma_token.json"
    assert token_file.exists()
    assert stat.S_IMODE(token_file.stat().st_mode) == 0o600
    stored = json.loads(token_file.read_text(encoding="utf-8"))
    assert stored["token"] == "new-token"

    second = MagmaClient(config)  # simulasi proses baru
    second.get_json("/api/v2/volcano/list")
    assert calls["login"] == 1  # tidak ada login tambahan


def test_login_429_blocks_further_attempts(live, monkeypatch):
    module, _calls, _responses, config = live

    def limited_post(url, params=None, timeout=None):
        return FakeResponse(429, {"message": "Login limit reached"}, headers={"Retry-After": "1800"})

    monkeypatch.setattr(module.httpx, "post", limited_post)
    magma = MagmaClient(config)

    with pytest.raises(MagmaRateLimited) as excinfo:
        magma.login()
    assert excinfo.value.retry_after == 1800

    # Percobaan berikutnya tidak memanggil jaringan lagi.
    with pytest.raises(MagmaRateLimited):
        magma.login()


def test_invalidate_token_removes_file(live, tmp_path):
    _module, _calls, _responses, config = live
    magma = MagmaClient(config)
    magma.get_json("/api/v2/volcano/list")
    token_file = tmp_path / "magma_token.json"
    assert token_file.exists()

    magma.invalidate_token()
    assert not token_file.exists()
    assert magma._token is None
