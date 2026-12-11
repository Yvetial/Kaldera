"""Fitur fisik dan kontrak model risiko hipotermia KALDERA.

Modul ini sengaja hanya menangani stres dingin fisiologis pendaki. Tidak ada
fitur letusan, status MAGMA, atau zona bahaya di sini (lihat disclaimer).
"""

from __future__ import annotations

from typing import Iterable

DISCLAIMER = (
    "Indikator risiko cuaca & medan (analisis internal KALDERA). "
    "Bukan status resmi PVMBG."
)
WEATHER_SOURCE = "Open-Meteo (CC-BY 4.0)"
WEATHER_ATTRIBUTION = "Weather data by Open-Meteo.com"
WEATHER_ATTRIBUTION_URL = "https://open-meteo.com/"
MODEL_VERSION = "1.0.0"

# Urutan fitur adalah kontrak artefak: predictor tidak boleh menebak urutan.
FEATURES: tuple[str, ...] = (
    "elevation_m",
    "temp_c",
    "wind_kmh",
    "rain_mm",
    "humidity_pct",
    "exposure_hours",
    "is_open_ridge",
    "wind_chill_c",
)

# Tidak ada label "Aman": kelas 0 tetap menyatakan kewaspadaan, bukan jaminan.
LABELS: tuple[str, ...] = (
    "Kewaspadaan Rendah",
    "Kewaspadaan Sedang",
    "Risiko Tinggi",
    "Risiko Ekstrem",
)

# Ambang efektif (derajat C) hanya dipakai saat membuat label sintetis.
# Nilainya didokumentasikan di docs/LICENSES_AND_DEPS.md dan disimpan di artefak.
LABEL_THRESHOLDS_C: tuple[float, float, float] = (2.0, 8.0, 14.0)

LAPSE_RATE_C_PER_M = 0.006


def wind_chill_c(temp_c: float, wind_kmh: float) -> float:
    """Wind chill standar (Celsius) untuk suhu <= 15 C dan angin > 4,8 km/jam."""
    temp_c = float(temp_c)
    wind_kmh = max(float(wind_kmh), 0.0)
    if temp_c <= 15.0 and wind_kmh > 4.8:
        v = max(wind_kmh, 4.8)
        factor = v ** 0.16
        return 13.12 + 0.6215 * temp_c - 11.37 * factor + 0.3965 * temp_c * factor
    return temp_c


def correct_temperature(
    temp_c: float,
    target_elevation_m: float,
    forecast_elevation_m: float | None,
) -> float:
    """Koreksi lapse rate -0,6 C per +100 m dari elevasi grid prakiraan."""
    if forecast_elevation_m is None:
        return float(temp_c)
    delta = float(target_elevation_m) - float(forecast_elevation_m)
    return float(temp_c) - LAPSE_RATE_C_PER_M * delta


def open_ridge_flag(elevation_m: float, metadata_flag: bool | int | None = None) -> int:
    if metadata_flag is not None:
        return 1 if bool(metadata_flag) else 0
    return 1 if float(elevation_m) > 2600.0 else 0


def feature_row(
    *,
    elevation_m: float,
    temp_c: float,
    wind_kmh: float,
    rain_mm: float,
    humidity_pct: float,
    exposure_hours: float,
    is_open_ridge: int,
) -> list[float]:
    """Bangun vektor 8 fitur sesuai urutan FEATURES."""
    return [
        float(elevation_m),
        float(temp_c),
        float(wind_kmh),
        float(rain_mm),
        float(humidity_pct),
        float(exposure_hours),
        int(is_open_ridge),
        float(wind_chill_c(temp_c, wind_kmh)),
    ]


def label_for_effective_temp(effective_temp_c: float) -> int:
    """0 = kewaspadaan rendah ... 3 = risiko ekstrem (tidak ada label 'Aman')."""
    low, mid, high = LABEL_THRESHOLDS_C
    value = float(effective_temp_c)
    if value >= high:
        return 0
    if value >= mid:
        return 1
    if value >= low:
        return 2
    return 3


def clamp_features(values: Iterable[float]) -> list[float]:
    elev, temp, wind, rain, humidity, exposure, ridge, chill = values
    return [
        max(0.0, float(elev)),
        float(temp),
        max(0.0, float(wind)),
        max(0.0, float(rain)),
        min(100.0, max(0.0, float(humidity))),
        max(0.0, float(exposure)),
        1.0 if float(ridge) >= 0.5 else 0.0,
        float(chill),
    ]
