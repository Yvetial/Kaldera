"""Latih model risiko hipotermia KALDERA (dataset sintetis physics-informed).

Jalankan dari folder backend:
    python -m app.ml.train_hypothermia

Model hanya menilai stres dingin pendaki. Skrip menolak menyimpan artefak bila
Macro F1 pada test split <= 0,90.
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.metrics import classification_report, f1_score
from sklearn.model_selection import train_test_split

from .features import (
    DISCLAIMER,
    FEATURES,
    LABEL_THRESHOLDS_C,
    LABELS,
    MODEL_VERSION,
    feature_row,
    label_for_effective_temp,
    wind_chill_c,
)

MIN_MACRO_F1 = 0.90
N_SAMPLES = 8_000
SEED = 42
MODEL_PATH = Path(__file__).with_name("hypothermia_hgb.joblib")


def generate_dataset(n_samples: int = N_SAMPLES, seed: int = SEED) -> tuple[pd.DataFrame, np.ndarray, dict]:
    """Dataset sintetis gunung tropis 1.200-3.700 mdpl.

    Label dibentuk dari suhu efektif: wind chill dikurangi penalti basah
    (3,5 + 0,35 * rain_mm), penalti paparan (0,35 * exposure_hours), dan
    penalti jalur terbuka (1,5). Semua konstanta disimpan di metadata artefak.
    """
    rng = np.random.default_rng(seed)

    elevation = rng.uniform(1200.0, 3700.0, n_samples)
    hour = rng.integers(0, 24, n_samples)
    # Suhu dasar tropis dengan lapse rate + siklus diurnal (dingin dini hari).
    temp = (
        26.8
        - 0.0062 * elevation
        + 3.2 * np.cos((hour - 13) * np.pi / 12.0)
        + rng.normal(0.0, 1.1, n_samples)
    )
    wind = np.clip(rng.gamma(2.4, 5.6, n_samples) + 0.0045 * elevation, 0.0, 60.0)
    rain = np.where(
        rng.random(n_samples) < 0.62,
        0.0,
        rng.gamma(1.4, 2.2, n_samples),
    )
    humidity = np.clip(
        rng.normal(78.0, 10.0, n_samples)
        + np.where(rain > 0.2, 12.0, 0.0)
        + (elevation - 2400.0) * 0.004,
        40.0,
        100.0,
    )
    exposure = np.clip(
        0.5 + 7.5 * rng.beta(1.5, 2.2, n_samples) + (elevation - 1200.0) / 2500.0,
        0.5,
        12.0,
    )
    open_ridge = (
        ((elevation > 2600.0) & (rng.random(n_samples) < 0.88))
        | ((elevation <= 2600.0) & (rng.random(n_samples) < 0.06))
    ).astype(int)

    rows = [
        feature_row(
            elevation_m=float(elevation[i]),
            temp_c=float(temp[i]),
            wind_kmh=float(wind[i]),
            rain_mm=float(rain[i]),
            humidity_pct=float(humidity[i]),
            exposure_hours=float(exposure[i]),
            is_open_ridge=int(open_ridge[i]),
        )
        for i in range(n_samples)
    ]
    frame = pd.DataFrame(rows, columns=list(FEATURES))

    chill = frame["wind_chill_c"].to_numpy()
    wet_penalty = np.where(rain > 0.2, 3.5 + 0.35 * rain, 0.0)
    effective = (
        chill
        - wet_penalty
        - 0.35 * exposure
        - 1.5 * open_ridge
        + rng.normal(0.0, 0.6, n_samples)
    )
    labels = np.array([label_for_effective_temp(value) for value in effective], dtype=int)

    metadata = {
        "seed": seed,
        "n_samples": n_samples,
        "wet_penalty": "rain_mm > 0.2 -> 3.5 + 0.35 * rain_mm",
        "exposure_penalty": "0.35 * exposure_hours",
        "open_ridge_penalty": "1.5 * is_open_ridge",
        "temp_model": "26.8 - 0.0062*elevation + 3.2*cos((hour-13)*pi/12) + N(0, 1.1)",
        "label_thresholds_c": list(LABEL_THRESHOLDS_C),
        "wind_chill_formula": "13.12 + 0.6215*T - 11.37*v^0.16 + 0.3965*T*v^0.16",
    }
    return frame, labels, metadata


def train(model_path: Path = MODEL_PATH, n_samples: int = N_SAMPLES) -> dict:
    frame, labels, metadata = generate_dataset(n_samples=n_samples)

    counts = np.bincount(labels, minlength=len(LABELS)).tolist()
    print("Distribusi kelas:", {LABELS[i]: counts[i] for i in range(len(LABELS))})
    if any(count == 0 for count in counts):
        raise SystemExit(
            "Dataset tidak memuat keempat kelas; sesuaikan label_thresholds atau seed."
        )

    x_train, x_test, y_train, y_test = train_test_split(
        frame,
        labels,
        test_size=0.2,
        stratify=labels,
        random_state=SEED,
    )

    model = HistGradientBoostingClassifier(
        max_iter=150,
        max_depth=5,
        learning_rate=0.06,
        random_state=SEED,
    )
    # Model dilatih pada matriks NumPy agar artefak tidak menyimpan nama kolom.
    # Inferensi produksi juga mengirim ndarray; ini mencegah warning sklearn dan
    # memastikan bentuk input latih sama dengan bentuk input runtime.
    x_train_matrix = x_train.to_numpy(dtype=float)
    x_test_matrix = x_test.to_numpy(dtype=float)
    model.fit(x_train_matrix, y_train)

    predictions = model.predict(x_test_matrix)
    report = classification_report(
        y_test,
        predictions,
        labels=list(range(len(LABELS))),
        target_names=list(LABELS),
        digits=4,
        zero_division=0,
    )
    macro_f1 = float(f1_score(y_test, predictions, average="macro"))
    print(report)
    print(f"Macro F1 (test): {macro_f1:.4f}")

    if macro_f1 <= MIN_MACRO_F1:
        raise SystemExit(
            f"Macro F1 {macro_f1:.4f} <= {MIN_MACRO_F1:.2f}; artefak tidak disimpan."
        )

    baseline = {name: float(frame[name].median()) for name in FEATURES}
    artifact = {
        "model": model,
        "features": list(FEATURES),
        "labels": list(LABELS),
        "label_thresholds_c": list(LABEL_THRESHOLDS_C),
        "baseline": baseline,
        "model_version": MODEL_VERSION,
        "trained_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "macro_f1_test": round(macro_f1, 4),
        "class_counts": counts,
        "metadata": metadata,
        "disclaimer": DISCLAIMER,
        "weather_source": "Open-Meteo (CC-BY 4.0)",
        "domain": "cold_stress_only",
        "output_note": "Tidak memprediksi erupsi dan tidak mengubah status MAGMA PVMBG.",
    }

    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(artifact, model_path, compress=3)
    print(f"Artefak disimpan: {model_path}")
    print(json.dumps({"macro_f1_test": round(macro_f1, 4), "class_counts": counts}))
    return artifact


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--samples", type=int, default=N_SAMPLES)
    parser.add_argument("--output", type=Path, default=MODEL_PATH)
    args = parser.parse_args()
    train(model_path=args.output, n_samples=args.samples)


if __name__ == "__main__":
    main()
