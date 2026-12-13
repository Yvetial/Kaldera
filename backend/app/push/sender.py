"""Pengiriman satu notifikasi Web Push lewat pywebpush."""

from __future__ import annotations

import json
import logging

log = logging.getLogger(__name__)


def _credential(private_key: str):
    """pywebpush tidak menerima PEM mentah sebagai string, jadi kunci diubah
    menjadi penanda tangan `py_vapid`."""
    try:
        from py_vapid import Vapid
    except ImportError:  # pragma: no cover - dependensi opsional saat deploy
        return private_key
    if "BEGIN" in private_key:
        return Vapid.from_pem(private_key.encode("utf-8"))
    return Vapid.from_string(private_key)


def send_push(subscription, payload: dict, app) -> tuple[str, str | None]:
    """Kirim `payload` ke satu `PushSubscription`.

    Kembalikan `(status, pesan)` dengan status `sent`, `gone` (langganan mati,
    hapus), `disabled` (tanpa kunci VAPID), atau `error`.
    """
    from .vapid import ensure_vapid

    keys = ensure_vapid(app)
    if not keys:
        return "disabled", None

    try:
        from pywebpush import WebPushException, webpush
    except ImportError:  # pragma: no cover - dependensi opsional saat deploy
        log.error("pywebpush tidak terpasang; notifikasi push dilewati.")
        return "disabled", "pywebpush tidak tersedia"

    info = {
        "endpoint": subscription.endpoint,
        "keys": {"p256dh": subscription.p256dh, "auth": subscription.auth},
    }
    try:
        webpush(
            subscription_info=info,
            data=json.dumps(
                {
                    "title": payload["title"],
                    "body": payload["body"],
                    "tag": payload.get("tag"),
                    "url": payload.get("url") or "/peringatan",
                    "meta": payload.get("meta"),
                    "tone": payload.get("tone") or "info",
                },
                ensure_ascii=False,
            ),
            vapid_private_key=_credential(keys["private_key"]),
            vapid_claims={"sub": app.config["VAPID_SUBJECT"]},
            ttl=3600,
            timeout=10,
            # Bahaya harus sampai cepat; layanan push menurunkan prioritas
            # notifikasi tanpa header ini.
            headers={"Urgency": "high" if (payload.get("tone") or "info") == "danger" else "normal"},
        )
        return "sent", None
    except WebPushException as exc:
        status = getattr(getattr(exc, "response", None), "status_code", None)
        # 401/403 juga berarti langganan tidak bisa dipakai lagi (kunci VAPID
        # berubah atau langganan dicabut): hapus agar tidak diulang terus.
        if status in {401, 403, 404, 410}:
            return "gone", f"HTTP {status}"
        log.warning("Push gagal: %s", exc)
        return "error", str(exc)[:200]
    except Exception as exc:  # noqa: BLE001 - kunci rusak/jaringan
        log.warning("Push gagal tak terduga: %s", exc)
        return "error", type(exc).__name__
