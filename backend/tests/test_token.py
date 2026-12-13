"""Uji aturan token MAGMA: coba token dulu, login hanya bila tidak valid."""

import json
import os
import stat

import pytest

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


class FakeHttp:
    """Transport tiruan: mencatat panggilan, tanpa jaringan."""

    def __init__(self, calls):
        self.calls = calls

    def post(self, url, params=None, timeout=None):
        self.calls["login"] += 1
        self.calls["login_params"] = params
        return FakeResponse(
            200, {"token": "new-token", "expired_at": "2028-04-09 00:00:00"}
        )

    def request(self, method, url, params=None, headers=None, timeout=None):
        self.calls["request"] += 1
        self.calls["auth_headers"].append(headers.get("Authorization"))
        if self.calls["responses"]:
            return self.calls["responses"].pop(0)
        return FakeResponse(200, [{"ga_code": "KRA"}])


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
def live(tmp_path):
    calls = {"login": 0, "request": 0, "auth_headers": [], "responses": []}
    return FakeHttp(calls), calls, make_config(tmp_path)


def test_existing_token_is_used_without_login(live):
    fake, calls, config = live
    magma = MagmaClient(config, http=fake)
    magma._token = "old-token"

    magma.get_json("/api/v2/volcano/list")

    assert calls["login"] == 0
    assert calls["auth_headers"] == ["Bearer old-token"]


def test_login_only_after_401_and_new_token_reused(live):
    fake, calls, config = live
    calls["responses"] = [
        FakeResponse(401),
        FakeResponse(200, [{"ga_code": "KRA"}]),
    ]
    magma = MagmaClient(config, http=fake)
    magma._token = "rejected-token"

    magma.get_json("/api/v2/volcano/list")

    assert calls["login"] == 1
    assert calls["request"] == 2
    assert calls["auth_headers"] == ["Bearer rejected-token", "Bearer new-token"]
    assert magma._token == "new-token"


def test_second_401_stops_without_login_loop(live):
    fake, calls, config = live
    calls["responses"] = [FakeResponse(401), FakeResponse(401)]
    magma = MagmaClient(config, http=fake)
    magma._token = "rejected-token"

    with pytest.raises(MagmaUnauthorized):
        magma.get_json("/api/v2/volcano/list")

    assert calls["login"] == 1
    assert calls["request"] == 2


def test_login_once_when_no_token(live):
    fake, calls, config = live
    magma = MagmaClient(config, http=fake)

    magma.get_json("/api/v2/volcano/list")

    assert calls["login"] == 1
    assert calls["auth_headers"] == ["Bearer new-token"]


def test_expired_token_is_not_sent(live):
    fake, calls, config = live
    magma = MagmaClient(config, http=fake)
    magma._token = "expired-token"
    magma._token_expires_at = __import__("datetime").datetime(2000, 1, 1)

    magma.get_json("/api/v2/volcano/list")

    # Token kedaluwarsa tidak dicoba ke jaringan; login langsung satu kali.
    assert calls["request"] == 1
    assert calls["login"] == 1
    assert calls["auth_headers"] == ["Bearer new-token"]


def test_token_survives_restart_via_protected_file(live, tmp_path):
    fake, calls, config = live
    first = MagmaClient(config, http=fake)
    first.get_json("/api/v2/volcano/list")  # memicu login + simpan
    assert calls["login"] == 1

    token_file = tmp_path / "magma_token.json"
    assert token_file.exists()
    if os.name == "posix":
        # NTFS tidak memetakan mode POSIX, jadi hanya diperiksa di POSIX.
        assert stat.S_IMODE(token_file.stat().st_mode) == 0o600
    stored = json.loads(token_file.read_text(encoding="utf-8"))
    assert stored["token"] == "new-token"

    second = MagmaClient(config, http=fake)  # simulasi proses baru
    second.get_json("/api/v2/volcano/list")
    assert calls["login"] == 1  # tidak ada login tambahan


def test_expired_token_file_is_discarded(live, tmp_path):
    _fake, _calls, config = live
    token_file = tmp_path / "magma_token.json"
    token_file.write_text(
        json.dumps({"token": "stale", "expires_at": "2000-01-01T00:00:00Z"}),
        encoding="utf-8",
    )

    magma = MagmaClient(config, http=live[0])
    assert magma._token is None
    assert not token_file.exists()


def test_login_429_blocks_further_attempts(live):
    fake, _calls, config = live

    def limited_post(url, params=None, timeout=None):
        return FakeResponse(
            429, {"message": "Login limit reached"}, headers={"Retry-After": "1800"}
        )

    fake.post = limited_post
    magma = MagmaClient(config, http=fake)

    with pytest.raises(MagmaRateLimited) as excinfo:
        magma.login()
    assert excinfo.value.retry_after == 1800

    # Percobaan berikutnya tidak memanggil jaringan lagi.
    with pytest.raises(MagmaRateLimited):
        magma.login()


def test_request_429_sets_cooldown_without_loop(live):
    fake, calls, config = live
    calls["responses"] = [FakeResponse(429, headers={"Retry-After": "120"})]
    magma = MagmaClient(config, http=fake)
    magma._token = "token"

    with pytest.raises(MagmaRateLimited):
        magma.get_json("/api/v2/volcano/list")
    assert calls["request"] == 1

    with pytest.raises(MagmaRateLimited):
        magma.get_json("/api/v2/volcano/list")
    assert calls["request"] == 1  # cooldown: tidak ada request kedua


def test_invalidate_token_removes_file(live, tmp_path):
    fake, _calls, config = live
    magma = MagmaClient(config, http=fake)
    magma.get_json("/api/v2/volcano/list")
    token_file = tmp_path / "magma_token.json"
    assert token_file.exists()

    magma.invalidate_token()
    assert not token_file.exists()
    assert magma._token is None


def test_login_401_reports_rejected_credentials(live):
    fake, _calls, config = live
    fake.post = lambda *a, **k: FakeResponse(401, {"message": "Invalid app_id or secret_key"})
    magma = MagmaClient(config, http=fake)

    with pytest.raises(MagmaUnauthorized, match="ditolak"):
        magma.get_json("/api/v2/volcano/list")

    assert magma.stats["last_error"] == "unauthorized"


def test_login_403_waf_is_reported_as_waf_not_network(live):
    """WAF membalas HTML untuk secret_key kedaluwarsa: pesan harus jelas."""
    fake, _calls, config = live
    fake.post = lambda *a, **k: FakeResponse(
        403,
        text=(
            "<html><head><title>Request Rejected</title></head><body>"
            "Sistem Kami mengindikasikan adanya aktivitas mencurigakan"
            "</body></html>"
        ),
    )
    magma = MagmaClient(config, http=fake)

    with pytest.raises(MagmaUnauthorized) as excinfo:
        magma.get_json("/api/v2/volcano/list")

    message = str(excinfo.value)
    assert "WAF" in message
    assert "kedaluwarsa" in message
    assert "jaringan" in message  # menegaskan ini bukan masalah koneksi
    assert magma.stats["last_error"] == "waf_rejected"


def test_login_403_plain_is_reported_as_forbidden(live):
    fake, _calls, config = live
    fake.post = lambda *a, **k: FakeResponse(403, text='{"message":"app disabled"}')
    magma = MagmaClient(config, http=fake)

    with pytest.raises(MagmaUnauthorized, match="403"):
        magma.get_json("/api/v2/volcano/list")

    assert magma.stats["last_error"] == "forbidden"


def test_request_403_waf_mentions_waf_not_credentials(live):
    fake, _calls, config = live
    calls = fake.calls
    calls["responses"] = [
        FakeResponse(403, text="<html><title>Request Rejected</title><body>mencurigakan</body></html>")
    ]
    magma = MagmaClient(config, http=fake)
    magma._token = "token-valid"

    with pytest.raises(MagmaUnauthorized, match="WAF"):
        magma.get_json("/api/v2/volcano/list")

    assert magma.stats["last_error"] == "waf_rejected"


def test_waf_helper_ignores_normal_json(live):
    from app.magma.client import _looks_like_waf_block

    assert _looks_like_waf_block('{"message":"Invalid app_id or secret_key"}') is False
    assert _looks_like_waf_block("<html><title>Request Rejected</title>") is True
    assert _looks_like_waf_block("") is False
