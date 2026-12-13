"""Email notifikasi (SMTP). Tanpa SMTP_HOST, pesan hanya dicatat di log.

Header email dibersihkan dari CR/LF (`hiker_name` berasal dari pengguna) agar
tidak bisa menyuntikkan header tambahan. Pengiriman dibatasi waktu dan tidak
pernah mencatat alamat penerima ke log (data pribadi).
"""

from __future__ import annotations

import logging
import re
import smtplib
import ssl
from email.message import EmailMessage

from flask import current_app

log = logging.getLogger(__name__)

_HEADER_UNSAFE = re.compile(r"[\r\n]+")
_EMAIL_SHAPE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _clean_header(value: str) -> str:
    return _HEADER_UNSAFE.sub(" ", str(value)).strip()[:200]


def send_email(to: str, subject: str, body: str) -> bool:
    config = current_app.config
    recipient = _clean_header(to)
    if not _EMAIL_SHAPE.match(recipient):
        log.warning("Email tidak dikirim: alamat penerima tidak valid.")
        return False
    if not config.get("SMTP_HOST"):
        log.info("SMTP belum diatur; email tidak terkirim.")
        return False

    message = EmailMessage()
    message["From"] = _clean_header(config["SMTP_FROM"])
    message["To"] = recipient
    message["Subject"] = _clean_header(subject)
    message.set_content(body)

    timeout = int(config.get("SMTP_TIMEOUT_SECONDS", 8))
    host = config["SMTP_HOST"]
    port = int(config["SMTP_PORT"])
    try:
        # Verifikasi sertifikat server eksplisit: bawaan stdlib memakai konteks
        # tanpa verifikasi, sehingga kredensial SMTP bisa disadap.
        context = ssl.create_default_context()
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=timeout, context=context) as smtp:
                _login(smtp, config)
                smtp.send_message(message)
        else:
            with smtplib.SMTP(host, port, timeout=timeout) as smtp:
                smtp.ehlo()
                if config.get("SMTP_STARTTLS", True):
                    smtp.starttls(context=context)
                    smtp.ehlo()
                _login(smtp, config)
                smtp.send_message(message)
        return True
    except (OSError, smtplib.SMTPException, ValueError):
        log.exception("Email gagal dikirim (SMTP %s:%s).", host, port)
        return False


def _login(smtp, config) -> None:
    if config.get("SMTP_USER"):
        smtp.login(config["SMTP_USER"], config["SMTP_PASSWORD"])
