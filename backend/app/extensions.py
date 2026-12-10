"""Ekstensi Flask yang dipakai bersama."""

import logging

from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import event
from sqlalchemy.engine import Engine

log = logging.getLogger(__name__)

db = SQLAlchemy()
limiter = Limiter(key_func=get_remote_address)


@event.listens_for(Engine, "connect")
def _sqlite_pragmas(dbapi_connection, _record) -> None:
    """Pragmas SQLite untuk konkurensi baca/tulis dan integritas data.

    WAL memungkinkan pembaca tidak terblokir saat worker menulis; busy_timeout
    mencegah `database is locked` sesaat; foreign_keys menegakkan relasi.
    """
    if "sqlite" not in type(dbapi_connection).__module__:
        return
    cursor = dbapi_connection.cursor()
    try:
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=15000")
        cursor.execute("PRAGMA synchronous=NORMAL")
        cursor.execute("PRAGMA journal_mode=WAL")
    except Exception as exc:  # noqa: BLE001 - pragma tidak didukung: jangan gagal start
        log.debug("Pragma SQLite dilewati: %s", exc)
    finally:
        cursor.close()
