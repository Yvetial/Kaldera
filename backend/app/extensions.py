"""Ekstensi Flask yang dipakai bersama."""

import logging
import threading

from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from flask_sqlalchemy import SQLAlchemy
from limits.storage import SCHEMES, MemoryStorage
from sqlalchemy import event
from sqlalchemy.engine import Engine

log = logging.getLogger(__name__)


class LockedMemoryStorage(MemoryStorage):
    """`limits.MemoryStorage` dengan penjadwalan timer yang aman thread.

    `limits` 5.8.0 memanggil `self.timer.is_alive()` lalu `self.timer.start()`
    tanpa kunci. Dua request paralel dapat sama-sama melihat timer mati,
    saling menimpa `self.timer`, lalu memanggil `start()` pada objek yang sama:
    `RuntimeError: thread already started` dan respons 500. Kelas ini
    menserialkan seluruh siklus sehingga satu timer saja yang berjalan.
    """

    def __init__(self, *args, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        self._schedule_lock = threading.Lock()

    def _MemoryStorage__schedule_expiry(self) -> None:  # noqa: N802 - nama mangling
        with self._schedule_lock:
            if not self.timer.is_alive():
                self.timer = threading.Timer(0.01, self._MemoryStorage__expire_events)
                self.timer.daemon = True
                self.timer.start()


# Skema khusus agar flask-limiter (yang hanya menerima URI) memakai kelas di atas.
SCHEMES["kaldera-memory"] = LockedMemoryStorage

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
