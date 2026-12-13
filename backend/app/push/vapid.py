"""Kunci VAPID untuk Web Push.

Kunci diambil dari variabel lingkungan bila ada; kalau kosong (pengembangan),
kunci dibuat sekali dan disimpan di berkas `instance/vapid.json` dengan izin
0600 agar langganan browser tidak batal setiap restart. Di production kunci
wajib datang dari lingkungan.
"""

from __future__ import annotations

import base64
import json
import logging
import os
from pathlib import Path

log = logging.getLogger(__name__)

_CACHE_KEY = "vapid"


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _public_key_from_pem(pem: str) -> str:
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    key = serialization.load_pem_private_key(pem.encode("utf-8"), password=None)
    if not isinstance(key, ec.EllipticCurvePrivateKey):
        raise TypeError("Kunci VAPID harus ECDSA P-256.")
    numbers = key.public_key().public_numbers()
    point = b"\x04" + numbers.x.to_bytes(32, "big") + numbers.y.to_bytes(32, "big")
    return _b64url(point)


def _generate() -> dict[str, str]:
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    key = ec.generate_private_key(ec.SECP256R1())
    pem = key.private_bytes(
        serialization.Encoding.PEM,
        serialization.PrivateFormat.PKCS8,
        serialization.NoEncryption(),
    ).decode("ascii")
    return {"private_key": pem, "public_key": _public_key_from_pem(pem)}


def _load_file(path: Path) -> dict[str, str] | None:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    private_key = payload.get("private_key")
    public_key = payload.get("public_key")
    if not isinstance(private_key, str) or not isinstance(public_key, str):
        return None
    return {"private_key": private_key, "public_key": public_key}


def _store_file(path: Path, keys: dict[str, str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(keys), encoding="utf-8")
    try:
        os.chmod(path, 0o600)
    except OSError:
        log.warning("Tidak dapat mengatur izin berkas kunci VAPID: %s", path)


def ensure_vapid(app) -> dict[str, str] | None:
    """Kunci VAPID aktif atau `None` bila push dimatikan."""
    cached = app.extensions.get(_CACHE_KEY)
    if cached is not None:
        return cached or None
    if not app.config.get("PUSH_ENABLED"):
        app.extensions[_CACHE_KEY] = {}
        return None

    private_key = str(app.config.get("VAPID_PRIVATE_KEY") or "").strip()
    public_key = str(app.config.get("VAPID_PUBLIC_KEY") or "").strip()
    if private_key:
        private_key = private_key.replace("\\n", "\n")
        keys = {
            "private_key": private_key,
            "public_key": public_key or _public_key_from_pem(private_key),
        }
    else:
        path = Path(app.config["VAPID_KEY_FILE"])
        keys = _load_file(path) or {}
        if not keys:
            if app.config.get("IS_PRODUCTION"):
                log.error(
                    "PUSH_ENABLED aktif tetapi kunci VAPID belum diisi; push dimatikan."
                )
                app.extensions[_CACHE_KEY] = {}
                return None
            keys = _generate()
            _store_file(path, keys)
            log.warning(
                "Kunci VAPID pengembangan dibuat di %s. Isi VAPID_PRIVATE_KEY/"
                "VAPID_PUBLIC_KEY di production.",
                path,
            )

    app.extensions[_CACHE_KEY] = keys
    return keys


def public_key(app) -> str | None:
    keys = ensure_vapid(app)
    return keys["public_key"] if keys else None
