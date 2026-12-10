"""Kalimat tetap untuk gerbang keputusan (Plan §5.5).

Kosakata tetap: tidak ada kata "aman", tidak ada prakiraan status, dan teks
rekomendasi resmi tidak diurai menjadi kesimpulan boleh/tidak boleh.
"""

from __future__ import annotations

import re

SOURCE_FOOTER = "Sumber: MAGMA Indonesia, PVMBG. Bukan kanal peringatan resmi PVMBG."

CLOSED_LEVEL = (
    "Status resmi saat ini {level}. KALDERA tidak menampilkan jalur ini sebagai "
    "opsi. Baca rekomendasi resmi di bawah."
)
OPEN_ACK = "Ikuti rekomendasi resmi. Kondisi cuaca: {weather}."
OPEN = (
    "Pada data MAGMA terakhir ({source_time}), {level}. Kondisi cuaca untuk "
    "jendela waktu ini: {weather}. Ini bukan jaminan keselamatan."
)
UNKNOWN = (
    "Data resmi tidak terkini. Periksa MAGMA atau tanyakan pengelola sebelum "
    "merencanakan."
)
CLOSED_BY_MANAGER = "Jalur ditutup oleh pengelola. Sumber dan waktu: {detail}."
WEATHER_NOT_EVALUATED = "belum dinilai"
REQUIRES_ACK = "Baca dan centang rekomendasi resmi sebelum melanjutkan."

# Kata yang dilarang muncul di antarmuka, notifikasi, dan dokumentasi.
FORBIDDEN_WORDS = ("aman",)


def level_text(level: int | None, label: str | None = None) -> str:
    """Tampilkan label resmi apa adanya; hanya beri fallback angka level."""
    if label:
        return str(label)
    if level is None:
        return "level tidak diketahui"
    return f"Level {level}"


def closed_by_manager(detail: str) -> str:
    return CLOSED_BY_MANAGER.format(detail=detail)


def closed_level_summary(level: int | None, label: str | None = None) -> str:
    return CLOSED_LEVEL.format(level=level_text(level, label))


def open_ack_summary(weather: str | None) -> str:
    return OPEN_ACK.format(weather=weather or WEATHER_NOT_EVALUATED)


def open_summary(source_time: str | None, level, label, weather: str | None) -> str:
    return OPEN.format(
        source_time=source_time or "waktu tidak tercatat",
        level=level_text(level, label),
        weather=weather or WEATHER_NOT_EVALUATED,
    )


def contains_forbidden_word(text: str) -> bool:
    return any(
        re.search(rf"\b{word}\b", text, flags=re.IGNORECASE)
        for word in FORBIDDEN_WORDS
    )
