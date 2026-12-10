"""Klien HTTP bersama (connection pooling untuk MAGMA, BMKG, Open-Meteo).

Satu `httpx.Client` dipakai ulang oleh seluruh thread worker. Membuat klien baru
per request memaksa handshake TLS baru dan menghabiskan file descriptor saat
polling berjalan; klien bersama memangkas latensi dan menjaga koneksi tetap
hidup. Klien ditutup otomatis saat proses berakhir.
"""

from __future__ import annotations

import atexit
import threading

import httpx

USER_AGENT = "KALDERA/1.0 (backend; +https://kaldera.local)"

_lock = threading.Lock()
_client: httpx.Client | None = None


def client() -> httpx.Client:
    global _client
    if _client is None:
        with _lock:
            if _client is None:
                _client = httpx.Client(
                    timeout=httpx.Timeout(connect=5.0, read=15.0, write=10.0, pool=5.0),
                    limits=httpx.Limits(
                        max_connections=24,
                        max_keepalive_connections=12,
                        keepalive_expiry=30.0,
                    ),
                    headers={"User-Agent": USER_AGENT, "Accept": "application/json, application/xml;q=0.9, */*;q=0.8"},
                    follow_redirects=False,  # sumber tetap: jangan ikut redirect tak dikenal
                )
    return _client


def close() -> None:
    global _client
    with _lock:
        if _client is not None:
            try:
                _client.close()
            finally:
                _client = None


atexit.register(close)
