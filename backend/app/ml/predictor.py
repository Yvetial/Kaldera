"""Inferensi risiko hipotermia per pos/segmen + penjelasan faktor utama."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Iterable

import joblib
import numpy as np

from .features import (
    DISCLAIMER,
    FEATURES,
    LABELS,
    WEATHER_SOURCE,
    clamp_features,
    correct_temperature,
    feature_row,
    open_ridge_flag,
    wind_chill_c,
)

DEFAULT_MODEL_PATH = Path(__file__).with_name("hypothermia_hgb.joblib")


class ModelNotReady(RuntimeError):
    """Artefak model belum tersedia atau rusak."""


_ARTIFACT: dict[str, Any] | None = None
_ARTIFACT_PATH: Path | None = None


def model_path() -> Path:
    override = os.getenv("HYPOTHERMIA_MODEL_PATH")
    return Path(override) if override else DEFAULT_MODEL_PATH


def load_artifact(reload: bool = False) -> dict[str, Any]:
    global _ARTIFACT, _ARTIFACT_PATH
    path = model_path()
    if _ARTIFACT is not None and _ARTIFACT_PATH == path and not reload:
        return _ARTIFACT
    try:
        artifact = joblib.load(path)
    except (OSError, ValueError) as exc:
        raise ModelNotReady(
            f"Artefak model hipotermia belum tersedia di {path}."
        ) from exc
    if not isinstance(artifact, dict) or "model" not in artifact:
        raise ModelNotReady("Artefak model hipotermia tidak valid.")
    if list(artifact.get("features", [])) != list(FEATURES):
        raise ModelNotReady("Urutan fitur artefak tidak sesuai kontrak predictor.")
    _ARTIFACT, _ARTIFACT_PATH = artifact, path
    return artifact


def model_available() -> bool:
    try:
        load_artifact()
    except ModelNotReady:
        return False
    return True


def risk_label(code: int) -> str:
    return LABELS[int(code)] if 0 <= int(code) < len(LABELS) else LABELS[-1]


def _factor_text(name: str, value: float, values: dict[str, float], chill: float) -> str | None:
    if name == "temp_c":
        if value < 10:
            return f"Suhu rendah ({value:.1f}\u00b0C)"
        if value < 15:
            return f"Suhu sejuk ({value:.1f}\u00b0C)"
        return None
    if name == "wind_kmh":
        if value >= 20:
            return f"Angin kencang ({value:.0f} km/jam)"
        if value >= 12:
            return f"Angin sedang ({value:.0f} km/jam)"
        return None
    if name == "rain_mm":
        if value > 0.2:
            return f"Hujan menambah penalti basah ({value:.1f} mm/jam)"
        return None
    if name == "humidity_pct":
        if value >= 90:
            return f"Kelembapan sangat tinggi ({value:.0f}%)"
        if value >= 80:
            return f"Kelembapan tinggi ({value:.0f}%)"
        return None
    if name == "exposure_hours":
        if value >= 4:
            return f"Paparan dingin lama ({value:.1f} jam)"
        return None
    if name == "is_open_ridge":
        if value >= 0.5:
            return "Jalur terbuka tanpa perlindungan vegetasi"
        return None
    if name == "wind_chill_c":
        if chill <= 5:
            return f"Wind chill efektif rendah ({chill:.1f}\u00b0C)"
        return None
    if name == "elevation_m":
        if value >= 3000:
            return f"Ketinggian ekstrem ({value:.0f} mdpl)"
        return None
    return None


def _primary_factors(
    artifact: dict[str, Any],
    vector: np.ndarray,
    predicted_probability: float,
    values: dict[str, float],
    chill: float,
) -> list[str]:
    """Occlusion: ganti satu fitur dengan median latih, ukur penurunan keyakinan."""
    model = artifact["model"]
    baseline = artifact.get("baseline") or {}
    deltas: list[tuple[str, float]] = []
    for index, name in enumerate(FEATURES):
        reference = baseline.get(name)
        if reference is None:
            continue
        perturbed = vector.copy()
        perturbed[index] = float(reference)
        try:
            probability = float(model.predict_proba(perturbed.reshape(1, -1))[0].max())
        except (ValueError, AttributeError):
            continue
        deltas.append((name, predicted_probability - probability))

    factors: list[str] = []
    for name, delta in sorted(deltas, key=lambda item: item[1], reverse=True):
        if delta <= 0.004 or len(factors) >= 3:
            continue
        if name == "wind_chill_c" and any("Wind chill" in item for item in factors):
            continue
        text = _factor_text(name, values[name], values, chill)
        if text and text not in factors:
            factors.append(text)

    if len(factors) < 2:
        fallback = [
            _factor_text(name, values[name], values, chill)
            for name in ("temp_c", "wind_kmh", "rain_mm", "humidity_pct", "is_open_ridge")
        ]
        for text in fallback:
            if text and text not in factors:
                factors.append(text)
            if len(factors) >= 2:
                break
    if not factors:
        factors.append(
            f"Kombinasi suhu {values['temp_c']:.1f}\u00b0C dan angin {values['wind_kmh']:.0f} km/jam"
        )
    return factors[:4]


def predict_segment_risk(
    *,
    checkpoint_name: str,
    forecast_time: str,
    elevation_m: float,
    forecast: dict[str, Any],
    exposure_hours: float,
    is_open_ridge: int | bool | None = None,
    weather_source: str = WEATHER_SOURCE,
    artifact: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Prediksi satu pos pada satu jam.

    `forecast` memuat temp_c, wind_kmh, rain_mm, humidity_pct, dan opsional
    `elevation_m` (elevasi grid Open-Meteo) untuk koreksi lapse rate.
    """
    artifact = artifact or load_artifact()
    temp = correct_temperature(
        float(forecast.get("temp_c", 0.0)),
        float(elevation_m),
        forecast.get("elevation_m"),
    )
    wind = float(forecast.get("wind_kmh", 0.0) or 0.0)
    rain = float(forecast.get("rain_mm", 0.0) or 0.0)
    humidity = forecast.get("humidity_pct")
    humidity = 80.0 if humidity is None else float(humidity)
    ridge = open_ridge_flag(float(elevation_m), is_open_ridge)

    vector = np.asarray(
        clamp_features(
            feature_row(
                elevation_m=float(elevation_m),
                temp_c=temp,
                wind_kmh=wind,
                rain_mm=rain,
                humidity_pct=humidity,
                exposure_hours=float(exposure_hours),
                is_open_ridge=ridge,
            )
        ),
        dtype=float,
    )

    model = artifact["model"]
    probabilities = model.predict_proba(vector.reshape(1, -1))[0]
    code = int(np.argmax(probabilities))
    confidence = float(probabilities[code])
    chill = wind_chill_c(temp, wind)

    values = {
        "elevation_m": float(elevation_m),
        "temp_c": temp,
        "wind_kmh": wind,
        "rain_mm": rain,
        "humidity_pct": humidity,
        "exposure_hours": float(exposure_hours),
        "is_open_ridge": float(ridge),
        "wind_chill_c": float(chill),
    }

    return {
        "checkpoint_name": str(checkpoint_name),
        "forecast_time": str(forecast_time),
        "hypothermia_risk_code": code,
        "hypothermia_risk_label": risk_label(code),
        "confidence": round(confidence, 3),
        "effective_wind_chill_c": round(float(chill), 1),
        "primary_factors": _primary_factors(artifact, vector, confidence, values, float(chill)),
        "weather_source": weather_source,
        "disclaimer": DISCLAIMER,
    }


def predict_hourly(
    *,
    checkpoint_name: str,
    elevation_m: float,
    hourly: Iterable[dict[str, Any]],
    exposure_start_hours: float,
    exposure_rate_per_hour: float,
    is_open_ridge: int | bool | None = None,
    weather_source: str = WEATHER_SOURCE,
) -> list[dict[str, Any]]:
    """Prediksi berurutan untuk satu pos; model hanya dimuat sekali."""
    artifact = load_artifact()
    predictions = []
    for index, hour in enumerate(hourly):
        predictions.append(
            predict_segment_risk(
                checkpoint_name=checkpoint_name,
                forecast_time=str(hour.get("time")),
                elevation_m=elevation_m,
                forecast=hour,
                exposure_hours=exposure_start_hours + exposure_rate_per_hour * index,
                is_open_ridge=is_open_ridge,
                weather_source=weather_source,
                artifact=artifact,
            )
        )
    return predictions
