"""Regresi untuk balapan penjadwal `limits.MemoryStorage`.

`limits` 5.8.0 menjalankan `self.timer.is_alive()` lalu `self.timer = Timer(...)`
lalu `self.timer.start()` tanpa kunci. Dua request paralel dapat saling menimpa
`self.timer` di antara langkah-langkah itu, lalu sama-sama memanggil `start()`
pada objek Timer yang sama: `RuntimeError: thread already started` -> HTTP 500.

Kelas uji di bawah memperlebar jendela itu (getter `timer` menunggu sampai dua
penugasan terjadi), sehingga balapan pada kelas dasar terjadi deterministik,
sementara `LockedMemoryStorage` — yang dipakai
`RATELIMIT_STORAGE_URI=kaldera-memory://` — tetap bersih.
"""

from __future__ import annotations

import threading

import limits.storage.memory as memory_module
from limits.storage import MemoryStorage, SCHEMES

from app.extensions import LockedMemoryStorage

WAIT_SECONDS = 0.05


class DoubleStartGuard:
    """Timer palsu: `start()` kedua pada objek yang sama melempar RuntimeError."""

    def __init__(self, interval: float, function) -> None:  # noqa: ANN001
        self._function = function
        self.starts = 0

    def is_alive(self) -> bool:
        return False

    def start(self) -> None:
        self.starts += 1
        if self.starts > 1:
            raise RuntimeError("thread already started")


class _Racing:
    """Mixin: `timer` menunggu kedua thread menugaskan sebelum dibaca ulang."""

    assignments = 0
    assigned = threading.Event()
    lock = threading.Lock()

    @property
    def timer(self):  # noqa: ANN201
        # Pembacaan kedua (= saat `start()`) menunggu sampai dua penugasan
        # terjadi; ini mereproduksi saling-timpa `self.timer` di produksi.
        self.assigned.wait(WAIT_SECONDS)
        return self._timer_value

    @timer.setter
    def timer(self, value) -> None:  # noqa: ANN001
        with _Racing.lock:
            self._timer_value = value
            _Racing.assignments += 1
            # 1 penugasan dari __init__ + 2 dari worker: baru setelah keduanya
            # menugaskan, `self.timer` menunjuk objek yang sama untuk keduanya.
            if _Racing.assignments >= 3:
                _Racing.assigned.set()


def _storage(klass):
    class Racing(_Racing, klass):  # type: ignore[misc, valid-type]
        def __init__(self, *args, **kwargs) -> None:
            self._timer_value = DoubleStartGuard(0.01, None)
            super().__init__(*args, **kwargs)

    _Racing.assignments = 0
    _Racing.assigned = threading.Event()
    _Racing.lock = threading.Lock()
    return Racing("memory://")


def _run(klass) -> list[str]:
    storage = _storage(klass)
    errors: list[str] = []

    def worker() -> None:
        try:
            storage.incr(f"k{threading.get_ident()}", 60)
        except Exception as exc:  # noqa: BLE001 - yang diuji: exception apa pun
            errors.append(f"{type(exc).__name__}: {exc}")

    threads = [threading.Thread(target=worker) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return errors


def test_base_memory_storage_races(monkeypatch) -> None:
    monkeypatch.setattr(memory_module.threading, "Timer", DoubleStartGuard)
    errors = _run(MemoryStorage)
    assert any("thread already started" in error for error in errors), errors


def test_locked_memory_storage_is_serialized(monkeypatch) -> None:
    monkeypatch.setattr(memory_module.threading, "Timer", DoubleStartGuard)
    assert _run(LockedMemoryStorage) == []


def test_locked_scheme_registered() -> None:
    assert SCHEMES["kaldera-memory"] is LockedMemoryStorage
