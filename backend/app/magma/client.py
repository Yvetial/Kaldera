"""Klien MAGMA Open API v2.

Aturan yang dijaga klien ini (Plan §3.1, §7.1, §7.3):

- **Coba token dulu.** Setiap request memakai token tersimpan. Login hanya
  dilakukan bila token belum ada, sudah kedaluwarsa menurut `expired_at`, atau
  server membalas 401. Login dibatasi 1x sukses per jam, jadi tidak boleh
  spekulatif.
- **Satu login untuk satu 401.** Setelah 401, klien login tepat satu kali lalu
  mengulang request itu; 401 kedua berarti kredensial bermasalah.
- **Tidak ada login paralel.** Satu lock; thread lain memakai token hasil login
  yang sama.
- 403 -> kredensial dicabut, berhenti. 429 -> `MagmaRateLimited` dengan
  `Retry-After`, tanpa loop, plus cooldown agar job berikutnya tidak menembak.
- 5xx/timeout -> backoff eksponensial berbatas + jitter.
- Kredensial tidak pernah masuk log, pesan error, atau respons.

Mode `mock` membaca respons contoh dari `backend/tests/fixtures/magma`, sehingga
pengembangan dan pengujian berjalan tanpa kredensial dan tanpa jaringan.
"""

from __future__ import annotations

import json
import logging
import os
import random
import threading
import time
from email.utils import parsedate_to_datetime
from pathlib import Path

import httpx

from .. import http as http_client
from ..config import PROJECT_ROOT
from ..utils import iso, parse_datetime, utcnow

log = logging.getLogger(__name__)

LOGIN_PATH = "/api/login/stakeholder"

MOCK_FILES = {
    "/api/v2/volcano/list": "volcano_list.json",
    "/api/v2/volcano/list/status": "status.json",
    "/api/v2/volcano/list/status-date": "status_date.json",
    "/api/v2/volcano/ven": "ven_list.json",
    "/api/v2/volcano/ven/latest": "ven_latest.json",
    "/api/v2/volcano/vona": "vona_list.json",
    "/api/v2/volcano/vona/latest": "vona_latest.json",
    "/api/v2/volcano/var": "var.json",
    "/api/v2/press-release": "press_list.json",
    "/api/v2/ground-movement": "ground_movement_list.json",
    "/api/v2/ground-movement/latest": "ground_movement_latest.json",
    "/api/v2/earthquake-tsunami": "earthquake_list.json",
    "/api/v2/earthquake-tsunami/latest": "earthquake_latest.json",
    "/api/v2/geohazard-dashboard/statistics": "statistics.json",
    "/api/v2/geohazard-dashboard/rektek": "rektek.json",
    "/api/v2/volcano/visual": "visual.json",
    "/api/v2/volcano/helicorder": "helicorder.json",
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


def _looks_like_waf_block(text: str) -> bool:
    """WAF MAGMA membalas HTML "Request Rejected", bukan JSON API.

    Terjadi saat secret_key kedaluwarsa/dicabut, atau IP penanda dicurigai.
    Tanpa deteksi ini, operator mengira koneksi/jaringan yang bermasalah.
    """
    head = (text or "")[:400].lower()
    return "request rejected" in head or ("<html" in head and "mencurigakan" in head)


def _rate_limit_headers(headers) -> dict:
    keys = (
        "x-ratelimit-limit",
        "x-ratelimit-remaining",
        "x-ratelimit-reset",
        "retry-after",
    )
    return {key: headers.get(key) for key in keys if headers.get(key) is not None}


def _retry_after(response: httpx.Response) -> int | None:
    raw = response.headers.get("Retry-After")
    if not raw:
        return None
    try:
        return max(1, int(raw))
    except (TypeError, ValueError):
        pass
    try:  # Retry-After juga boleh berupa HTTP-date
        moment = parsedate_to_datetime(raw)
        delta = (moment - utcnow().replace(tzinfo=moment.tzinfo)).total_seconds()
        return max(1, int(delta))
    except (TypeError, ValueError, OverflowError):
        return 3600


class MagmaClient:
    def __init__(self, config, http=None):
        self.config = config
        # `http` bisa diinjeksi pada pengujian; default memakai klien bersama.
        self._http = http or http_client.client()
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
        self._login_blocked_until = 0.0
        self._request_blocked_until = 0.0
        self._last_rate_limit: dict = {}
        self.stats = {
            "mode": self.mode,
            "logins": 0,
            "requests": 0,
            "errors": 0,
            "last_success_at": None,
            "last_error": None,
            "last_status": None,
        }

        if self.mode != "mock":
            self._restore_token()

    # -- token ---------------------------------------------------------
    @property
    def token(self) -> str:
        """Token tersimpan dicoba lebih dulu; login hanya bila tidak valid."""
        if self._token:
            if not self._token_expired():
                return self._token
            log.info("Token MAGMA melewati expired_at; login ulang satu kali.")
            self.invalidate_token()
        return self.login()

    def _token_expired(self) -> bool:
        return bool(self._token_expires_at and utcnow() >= self._token_expires_at)

    def token_status(self) -> dict:
        """Ringkasan aman (tanpa token) untuk health check."""
        return {
            "present": bool(self._token),
            "expires_at": iso(self._token_expires_at),
            "expired": self._token_expired(),
            "login_blocked_for": max(0, int(self._login_blocked_until - time.monotonic())),
            "request_blocked_for": max(0, int(self._request_blocked_until - time.monotonic())),
            "last_rate_limit": dict(self._last_rate_limit),
            **(self.stats),
        }

    def login(self) -> str:
        with self._lock:
            if self._token and not self._token_expired():
                return self._token
            return self._login_locked()

    def _refresh_token(self, failed_token: str | None) -> str:
        """Dipanggil setelah 401. Jika thread lain sudah memperbarui, pakai itu."""
        with self._lock:
            if self._token and self._token != failed_token and not self._token_expired():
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
            response = self._http.post(
                self.base_url + LOGIN_PATH,
                params={"app_id": self.app_id, "secret_key": self._secret_key},
                timeout=self.timeout,
            )
        except httpx.HTTPError as exc:  # pesan tanpa kredensial
            self.stats["errors"] += 1
            raise MagmaUnavailable(f"Login MAGMA gagal: {type(exc).__name__}") from None

        self.stats["last_status"] = response.status_code
        if response.status_code == 429:
            retry_after = _retry_after(response)
            # Hormati batas login: jangan coba lagi sebelum jendela berakhir.
            self._login_blocked_until = time.monotonic() + (retry_after or 3600)
            self.stats["errors"] += 1
            self.stats["last_error"] = "login_rate_limited"
            raise MagmaRateLimited("Batas login MAGMA tercapai.", retry_after)
        if response.status_code == 401:
            self.stats["errors"] += 1
            self.stats["last_error"] = "unauthorized"
            raise MagmaUnauthorized("Kredensial MAGMA ditolak atau dinonaktifkan.")
        if response.status_code == 403:
            self.stats["errors"] += 1
            # 403 dari MAGMA bukan penolakan kredensial biasa: WAF membalas
            # HTML "Request Rejected" untuk secret_key yang kedaluwarsa/dicabut.
            # Bedakan supaya operator tidak mencari masalah jaringan.
            if _looks_like_waf_block(response.text):
                self.stats["last_error"] = "waf_rejected"
                raise MagmaUnauthorized(
                    "Login MAGMA diblokir WAF (bukan masalah jaringan). Secret key "
                    "kemungkinan kedaluwarsa atau dicabut — minta kredensial baru."
                )
            self.stats["last_error"] = "forbidden"
            raise MagmaUnauthorized(
                "MAGMA menolak login (HTTP 403). Periksa status app_id di portal MAGMA."
            )
        if response.status_code >= 500:
            self.stats["errors"] += 1
            raise MagmaUnavailable(f"MAGMA membalas {response.status_code} saat login.")
        if response.status_code >= 400:
            # Jangan pakai raise_for_status(): pesannya memuat URL lengkap yang
            # berisi secret_key, dan itu bocor ke log lewat log.exception.
            self.stats["errors"] += 1
            self.stats["last_error"] = "login_rejected"
            raise MagmaError(f"Login MAGMA ditolak (HTTP {response.status_code}).")

        payload = response.json()
        token = payload.get("token")
        if not token:
            raise MagmaError("Respons login MAGMA tidak memuat token.")

        self._token = token
        self._token_expires_at = parse_datetime(payload.get("expired_at"))
        self.stats["logins"] += 1
        self.stats["last_error"] = None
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
        if not raw:
            return None
        path = Path(raw)
        # Path relatif di .env harus stabil, bukan bergantung direktori kerja.
        return path if path.is_absolute() else PROJECT_ROOT / path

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
        expires = parse_datetime(payload.get("expires_at"))
        if not token:
            return
        if expires and utcnow() >= expires:
            log.info("Token MAGMA di berkas sudah kedaluwarsa; dibuang.")
            self._delete_stored_token()
            return
        self._token = token
        self._token_expires_at = expires
        log.info("Token MAGMA dipulihkan dari berkas; tidak perlu login ulang.")

    def _persist_token(self) -> None:
        path = self._token_path()
        if path is None:
            return
        try:
            existed = path.parent.exists()
            path.parent.mkdir(parents=True, exist_ok=True)
            if not existed:
                os.chmod(path.parent, 0o700)
            temp = path.with_name(path.name + ".tmp")
            temp.write_text(
                json.dumps(
                    {"token": self._token, "expires_at": iso(self._token_expires_at)}
                ),
                encoding="utf-8",
            )
            os.chmod(temp, 0o600)
            os.replace(temp, path)  # atomik: tidak ada berkas setengah jadi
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

        blocked_for = self._request_blocked_until - time.monotonic()
        if blocked_for > 0:
            raise MagmaRateLimited(
                "Permintaan MAGMA ditunda karena batas dari server.", int(blocked_for)
            )

        token = self.token  # token tersimpan, atau login sekali bila kosong
        relogged = False
        attempt = 0
        last_error: Exception | None = None

        while attempt <= self.max_retries:
            headers = {"Authorization": f"Bearer {token}"}
            try:
                response = self._http.request(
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
                self.stats["requests"] += 1
                self.stats["last_status"] = response.status_code
                self._last_rate_limit = _rate_limit_headers(response.headers)

                if response.status_code == 403:
                    self.stats["errors"] += 1
                    if _looks_like_waf_block(response.text):
                        self.stats["last_error"] = "waf_rejected"
                        raise MagmaUnauthorized(
                            "Permintaan MAGMA diblokir WAF (bukan masalah jaringan). "
                            "Secret key kemungkinan kedaluwarsa atau dicabut."
                        )
                    self.stats["last_error"] = "unauthorized"
                    # app_id dinonaktifkan: login ulang tidak akan menolong.
                    raise MagmaUnauthorized("Kredensial MAGMA dinonaktifkan.")
                if response.status_code == 401:
                    if not relogged:
                        log.warning("Token MAGMA ditolak; login ulang tepat sekali.")
                        relogged = True
                        token = self._refresh_token(token)
                        continue
                    self.stats["errors"] += 1
                    self.stats["last_error"] = "unauthorized"
                    raise MagmaUnauthorized(
                        "Token MAGMA tetap ditolak setelah login ulang."
                    )
                if response.status_code == 429:
                    retry_after = _retry_after(response)
                    self._request_blocked_until = time.monotonic() + (retry_after or 60)
                    self.stats["errors"] += 1
                    self.stats["last_error"] = "rate_limited"
                    raise MagmaRateLimited(
                        "Batas permintaan MAGMA tercapai.", retry_after
                    )
                if response.status_code >= 500:
                    last_error = MagmaUnavailable(
                        f"MAGMA membalas {response.status_code} untuk {path}."
                    )
                elif response.status_code >= 400:
                    self.stats["errors"] += 1
                    self.stats["last_error"] = f"http_{response.status_code}"
                    raise MagmaError(
                        f"MAGMA membalas {response.status_code} untuk {path}."
                    )
                else:
                    self.stats["last_success_at"] = utcnow()
                    self.stats["last_error"] = None
                    return response.text, {
                        "status_code": response.status_code,
                        "fetched_at": utcnow(),
                        "rate_limit": self._last_rate_limit,
                        "mock": False,
                    }

            attempt += 1
            if attempt <= self.max_retries:
                # Backoff berbatas + jitter agar job tidak menembak serentak.
                time.sleep(min(2**attempt, 8) * random.uniform(0.6, 1.0))

        self.stats["errors"] += 1
        self.stats["last_error"] = "unavailable"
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
        self.stats["requests"] += 1
        self.stats["last_success_at"] = utcnow()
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

    def press_releases(self, limit: int = 20, page: int = 1):
        return self.get_json(
            "/api/v2/press-release", {"page": page, "limit": min(limit, 100)}
        )

    def ground_movements(self, page: int = 1):
        return self.get_json("/api/v2/ground-movement", {"page": page})

    def earthquakes(self, page: int = 1):
        return self.get_json("/api/v2/earthquake-tsunami", {"page": page})

    def dashboard_statistics(self, period: int = 1):
        return self.get_json(
            "/api/v2/geohazard-dashboard/statistics", {"period": max(1, period)}
        )

    def dashboard_rektek(self):
        return self.get_json("/api/v2/geohazard-dashboard/rektek")

    def visual(self, volcano_code: str, size: int = 5, page: int = 0):
        return self.get_json(
            "/api/v2/volcano/visual",
            {"volcano_code": volcano_code, "page": page, "size": min(size, 20)},
        )

    def helicorder(self, volcano_code: str, size: int = 5, page: int = 0):
        return self.get_json(
            "/api/v2/volcano/helicorder",
            {"volcano_code": volcano_code, "page": page, "size": min(size, 20)},
        )

    def cap_feed(self):
        return self.get_text("/api/public/cap/feed")

    def my_location(self, lat: float, lng: float):
        return self.get_json(
            "/api/public/geohazard/my-location", {"lat": lat, "lng": lng}
        )
