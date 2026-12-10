"""Klien MAGMA Open API v2.

Aturan yang dijaga klien ini (Plan §3.1, §7.1, §7.3):
- token dipakai ulang; login hanya dilakukan bila belum punya token atau server
  membalas 401 (bukan setiap request, karena login dibatasi 1x sukses per jam);
- token disimpan di memori dan berkas terlindungi (0600) agar restart proses
  tidak memaksa login baru;
- login tidak pernah paralel (satu lock), dan hasil login dipakai bersama;
- 401 -> login ulang tepat sekali; 403 -> kredensial dicabut, berhenti;
- 429 -> angkat MagmaRateLimited dengan Retry-After, tanpa loop;
- 5xx/timeout -> backoff eksponensial berbatas;
- kredensial tidak pernah masuk log atau pesan error.

Mode `mock` membaca respons contoh dari `backend/tests/fixtures/magma`, sehingga
pengembangan dan pengujian berjalan tanpa kredensial.
"""

from __future__ import annotations

import json
import logging
import os
import threading
import time
from pathlib import Path

import httpx

from ..utils import iso, parse_datetime, utcnow

log = logging.getLogger(__name__)

LOGIN_PATH = "/api/login/stakeholder"

MOCK_FILES = {
    "/api/v2/volcano/list": "volcano_list.json",
    "/api/v2/volcano/list/status": "status.json",
    "/api/v2/volcano/list/status-date": "status_date.json",
    "/api/v2/volcano/ven/latest": "ven_latest.json",
    "/api/v2/volcano/vona/latest": "vona_latest.json",
    "/api/v2/volcano/var": "var.json",
    "/api/v2/ground-movement/latest": "ground_movement_latest.json",
    "/api/v2/earthquake-tsunami/latest": "earthquake_latest.json",
    "/api/public/cap/feed": "cap_feed.xml",
}


class MagmaError(Exception):
    """Kesalahan umum klien MAGMA."""


class MagmaUnauthorized(MagmaError):
    """Kredensial ditolak atau dinonaktifkan."""


class MagmaRateLimited(MagmaError):
    def __init__(self, message: str, retry_after: int | None = None):
        super().__init__(message)
        self.retry_after = retry_after


class MagmaUnavailable(MagmaError):
    """5xx atau timeout setelah semua percobaan habis."""


def _rate_limit_headers(headers) -> dict:
    keys = (
        "x-ratelimit-limit",
        "x-ratelimit-remaining",
        "x-ratelimit-reset",
        "retry-after",
    )
    return {key: headers.get(key) for key in keys if headers.get(key) is not None}


class MagmaClient:
    def __init__(self, config):
        self.config = config
        self.base_url = str(config.get("MAGMA_BASE_URL", "")).rstrip("/")
        self.mode = str(config.get("MAGMA_MODE", "mock")).lower()
        self.app_id = config.get("MAGMA_APP_ID", "")
        self._secret_key = config.get("MAGMA_SECRET_KEY", "")
        self.timeout = config.get("MAGMA_TIMEOUT_SECONDS", 15)
        self.max_retries = config.get("MAGMA_MAX_RETRIES", 3)
        self.fixture_dir = Path(config.get("MAGMA_FIXTURE_DIR", ""))

        self._lock = threading.Lock()
        self._token: str | None = None
        self._token_expires_at = None
        self._token_restored = False
        self._login_blocked_until: float = 0.0
        self._last_rate_limit: dict = {}

        if self.mode != "mock":
            self._restore_token()

    # -- token ---------------------------------------------------------
    @property
    def token(self) -> str:
        """Token tersimpan dicoba lebih dulu; login hanya bila belum ada."""
        if self._token:
            return self._token
        return self.login()

    def login(self) -> str:
        with self._lock:
            if self._token:
                return self._token
            return self._login_locked()

    def _refresh_token(self, failed_token: str | None) -> str:
        """Dipanggil setelah 401. Jika thread lain sudah memperbarui, pakai itu."""
        with self._lock:
            if self._token and self._token != failed_token:
                return self._token
            self._token = None
            self._token_expires_at = None
            return self._login_locked()

    def _login_locked(self) -> str:
        # Precondition: self._lock sudah dipegang.
        blocked_for = self._login_blocked_until - time.monotonic()
        if blocked_for > 0:
            raise MagmaRateLimited(
                "Login ditunda karena batas dari server.", int(blocked_for)
            )
        if not self.app_id or not self._secret_key:
            raise MagmaError("Kredensial MAGMA belum diisi di variabel lingkungan.")

        try:
            response = httpx.post(
                self.base_url + LOGIN_PATH,
                params={"app_id": self.app_id, "secret_key": self._secret_key},
                timeout=self.timeout,
            )
        except httpx.HTTPError as exc:  # pesan tanpa kredensial
            raise MagmaUnavailable(f"Login MAGMA gagal: {type(exc).__name__}") from None

        if response.status_code == 429:
            retry_after = _retry_after(response)
            self._login_blocked_until = time.monotonic() + (retry_after or 3600)
            raise MagmaRateLimited("Batas login MAGMA tercapai.", retry_after)
        if response.status_code in (401, 403):
            raise MagmaUnauthorized("Kredensial MAGMA ditolak atau dinonaktifkan.")
        if response.status_code >= 500:
            raise MagmaUnavailable(f"MAGMA membalas {response.status_code} saat login.")
        response.raise_for_status()

        payload = response.json()
        token = payload.get("token")
        if not token:
            raise MagmaError("Respons login MAGMA tidak memuat token.")

        self._token = token
        self._token_expires_at = parse_datetime(payload.get("expired_at"))
        self._token_restored = False
        self._persist_token()
        return token

    def invalidate_token(self) -> None:
        with self._lock:
            self._token = None
            self._token_expires_at = None
        self._delete_stored_token()

    # -- penyimpanan token antar-restart ------------------------------
    def _token_path(self) -> Path | None:
        raw = self.config.get("MAGMA_TOKEN_FILE")
        return Path(raw) if raw else None

    def _restore_token(self) -> None:
        path = self._token_path()
        if path is None or not path.exists():
            return
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            log.warning("Berkas token MAGMA tidak terbaca; akan login ulang bila perlu.")
            return
        token = payload.get("token")
        if not token:
            return
        self._token = token
        self._token_expires_at = parse_datetime(payload.get("expired_at"))
        self._token_restored = True
        log.info("Token MAGMA dipulihkan dari berkas; tidak perlu login ulang.")

    def _persist_token(self) -> None:
        path = self._token_path()
        if path is None:
            return
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(
                json.dumps(
                    {"token": self._token, "expires_at": iso(self._token_expires_at)}
                ),
                encoding="utf-8",
            )
            os.chmod(path, 0o600)
        except OSError:
            log.warning("Token MAGMA tidak dapat disimpan ke berkas.")

    def _delete_stored_token(self) -> None:
        path = self._token_path()
        if path is None:
            return
        try:
            path.unlink(missing_ok=True)
        except OSError:
            pass

    # -- request -------------------------------------------------------
    def get_json(self, path: str, params: dict | None = None):
        body, meta = self._request("GET", path, params)
        try:
            return json.loads(body), meta
        except json.JSONDecodeError:
            raise MagmaError(f"Respons MAGMA bukan JSON untuk {path}.") from None

    def get_text(self, path: str, params: dict | None = None):
        return self._request("GET", path, params)

    def _request(self, method: str, path: str, params: dict | None = None):
        if self.mode == "mock":
            return self._mock_request(path)

        token = self.token  # token tersimpan, atau login sekali bila kosong
        relogged = False
        attempt = 0
        last_error: Exception | None = None

        while attempt <= self.max_retries:
            headers = {"Authorization": f"Bearer {token}"}
            try:
                response = httpx.request(
                    method,
                    self.base_url + path,
                    params=params,
                    headers=headers,
                    timeout=self.timeout,
                )
            except httpx.TimeoutException:
                last_error = MagmaUnavailable(f"Timeout saat memanggil {path}.")
            except httpx.HTTPError as exc:
                last_error = MagmaUnavailable(
                    f"Gagal memanggil MAGMA: {type(exc).__name__}."
                )
            else:
                self._last_rate_limit = _rate_limit_headers(response.headers)

                if response.status_code == 403:
                    # app_id dinonaktifkan: login ulang tidak akan menolong.
                    raise MagmaUnauthorized("Kredensial MAGMA dinonaktifkan.")
                if response.status_code == 401 and not relogged:
                    # Try dulu: token lama ditolak -> minta token baru sekali.
                    log.warning("Token MAGMA kedaluwarsa; login ulang sekali.")
                    relogged = True
                    token = self._refresh_token(token)
                    continue
                if response.status_code == 401:
                    raise MagmaUnauthorized(
                        "Token MAGMA tetap ditolak setelah login ulang."
                    )
                if response.status_code == 429:
                    raise MagmaRateLimited(
                        "Batas permintaan MAGMA tercapai.", _retry_after(response)
                    )
                if response.status_code >= 500:
                    last_error = MagmaUnavailable(
                        f"MAGMA membalas {response.status_code} untuk {path}."
                    )
                elif response.status_code >= 400:
                    raise MagmaError(
                        f"MAGMA membalas {response.status_code} untuk {path}."
                    )
                else:
                    return response.text, {
                        "status_code": response.status_code,
                        "fetched_at": utcnow(),
                        "rate_limit": self._last_rate_limit,
                        "mock": False,
                    }

            attempt += 1
            if attempt <= self.max_retries:
                time.sleep(min(2**attempt, 8))

        raise last_error or MagmaUnavailable(f"Panggilan {path} gagal.")

    def _mock_request(self, path: str):
        filename = MOCK_FILES.get(path)
        if filename is None and path.startswith("/api/v2/volcano/var/"):
            code = path.rsplit("/", 1)[-1].upper()
            filename = f"var_{code}.json"
        if filename is None and path.startswith("/api/public/cap/"):
            filename = "cap_alert.xml"
        target = self.fixture_dir / (filename or "")
        if not filename or not target.exists():
            raise MagmaError(
                f"Fixture MAGMA tidak tersedia untuk {path}. "
                "Tambahkan berkas di backend/tests/fixtures/magma."
            )
        return target.read_text(encoding="utf-8"), {
            "status_code": 200,
            "fetched_at": utcnow(),
            "rate_limit": {},
            "mock": True,
            "fixture": filename,
        }

    # -- endpoint yang dipakai -----------------------------------------
    def volcano_list(self):
        return self.get_json("/api/v2/volcano/list")

    def status_dates(self):
        return self.get_json("/api/v2/volcano/list/status-date")

    def var(self, code: str, page: int = 1):
        return self.get_json(f"/api/v2/volcano/var/{code}", {"page": page})

    def ven_latest(self):
        return self.get_json("/api/v2/volcano/ven/latest")

    def vona_latest(self):
        return self.get_json("/api/v2/volcano/vona/latest")

    def cap_feed(self):
        return self.get_text("/api/public/cap/feed")

    def my_location(self, lat: float, lng: float):
        return self.get_json("/api/public/geohazard/my-location", {"lat": lat, "lng": lng})


def _retry_after(response: httpx.Response) -> int | None:
    raw = response.headers.get("Retry-After")
    if not raw:
        return None
    try:
        return max(1, int(raw))
    except ValueError:
        return 3600
