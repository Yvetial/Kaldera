#!/usr/bin/env python
"""Cek apakah lingkungan Python siap menjalankan model hipotermia KALDERA.

Yang diperiksa:
  1. Versi Python (kode memakai `datetime.UTC`, jadi minimal 3.11).
  2. Setiap paket di `requirements.txt` terpasang dan versinya memenuhi batas.
  3. Modul yang benar-benar dibutuhkan inferensi bisa diimpor.
  4. Artefak `hypothermia_hgb.joblib` ada, bisa dimuat, dan kontraknya utuh
     (urutan fitur, jumlah kelas, jumlah fitur).
  5. Versi scikit-learn saat artefak dibuat sama dengan yang terpasang.
     Joblib menyimpan metadata versi; bila berbeda, sklearn memperingatkan
     "InconsistentVersionWarning" dan hasil prediksi bisa berubah diam-diam.
  6. Uji asap: prediksi sungguhan untuk kondisi hangat vs dingin, plus cek
     determinisme.

Keluaran: tabel ringkas + kode keluar.
  0 = siap, 1 = ada masalah (error), 2 = hanya peringatan, 3 = gagal total.

Contoh:
    .venv/bin/python tools/check_model_env.py
    .venv/bin/python tools/check_model_env.py --strict --json
"""

from __future__ import annotations

import argparse
import importlib
import json
import os
import re
import sys
import warnings
from importlib import metadata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
REQUIREMENTS = ROOT / "requirements.txt"

MIN_PYTHON = (3, 11)  # datetime.UTC
# Modul yang dipakai jalur inferensi model (bukan sekadar pelatihan).
INFERENCE_MODULES = ("numpy", "joblib", "sklearn")

ERROR, WARNING, OK = "error", "warning", "ok"


class Result:
    def __init__(self, name: str, level: str, detail: str) -> None:
        self.name = name
        self.level = level
        self.detail = detail


def add(results: list[Result], name: str, level: str, detail: str) -> None:
    results.append(Result(name, level, detail))


# --------------------------------------------------------------------------- #
# 1. Python
# --------------------------------------------------------------------------- #
def check_python(results: list[Result]) -> None:
    current = sys.version_info[:3]
    text = ".".join(str(part) for part in current)
    if current < MIN_PYTHON:
        add(
            results,
            "Versi Python",
            ERROR,
            f"{text} — butuh >= {'.'.join(map(str, MIN_PYTHON))} (datetime.UTC).",
        )
    else:
        add(results, "Versi Python", OK, text)


# --------------------------------------------------------------------------- #
# 2. requirements.txt
# --------------------------------------------------------------------------- #
def _specifier_ok(installed: str, spec: str) -> bool:
    """Bandingkan versi tanpa dependensi baru; fallback bila `packaging` tak ada."""
    try:
        from packaging.requirements import Requirement  # type: ignore[import-not-found]
    except ImportError:  # pragma: no cover - hanya bila venv sangat minimal
        return _specifier_ok_simple(installed, spec)
    try:
        return Requirement(f"pkg{spec}").specifier.contains(installed, prereleases=True)
    except Exception:  # noqa: BLE001 - spec tak lazim: jangan gagalkan pemeriksaan
        return True


def _specifier_ok_simple(installed: str, spec: str) -> bool:
    def parse(value: str) -> tuple[int, ...]:
        parts = re.findall(r"\d+", value)
        return tuple(int(part) for part in parts[:3]) or (0,)

    have = parse(installed)
    for clause in spec.split(","):
        match = re.match(r"\s*(>=|<=|==|!=|>|<)\s*([\w.]+)", clause)
        if not match:
            continue
        op, want = match.group(1), parse(match.group(2))
        if op == ">=" and not have >= want:
            return False
        if op == "<=" and not have <= want:
            return False
        if op == ">" and not have > want:
            return False
        if op == "<" and not have < want:
            return False
        if op == "==" and have != want:
            return False
        if op == "!=" and have == want:
            return False
    return True


def check_requirements(results: list[Result]) -> None:
    if not REQUIREMENTS.exists():
        add(results, "requirements.txt", ERROR, f"Tidak ditemukan: {REQUIREMENTS}")
        return
    seen = 0
    for line in REQUIREMENTS.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        match = re.match(r"([A-Za-z0-9_.\-]+)\s*(\[[^\]]*\])?\s*(.*)", line)
        if not match:
            continue
        name, _, spec = match.groups()
        spec = spec.strip()
        seen += 1
        try:
            installed = metadata.version(name)
        except metadata.PackageNotFoundError:
            add(results, f"Paket {name}", ERROR, "belum terpasang")
            continue
        if _specifier_ok(installed, spec):
            add(results, f"Paket {name}", OK, f"{installed}")
        else:
            add(
                results,
                f"Paket {name}",
                ERROR,
                f"terpasang {installed}, dibutuhkan {spec}",
            )
    add(results, "requirements.txt", OK, f"{seen} paket diperiksa")


# --------------------------------------------------------------------------- #
# 3. Impor modul inferensi
# --------------------------------------------------------------------------- #
def check_imports(results: list[Result]) -> None:
    for module in INFERENCE_MODULES:
        try:
            loaded = importlib.import_module(module)
        except Exception as exc:  # noqa: BLE001 - pesan ke pengguna
            add(results, f"Impor {module}", ERROR, f"{type(exc).__name__}: {exc}")
            continue
        add(results, f"Impor {module}", OK, getattr(loaded, "__version__", "ok"))

    # sklearn butuh numpy/scipy yang kompatibel ABI; pastikan estimator bisa dibuat.
    try:
        from sklearn.ensemble import HistGradientBoostingClassifier

        HistGradientBoostingClassifier(max_iter=2).fit([[0.0, 1.0], [1.0, 0.0]], [0, 1])
        add(results, "Estimator HGB", OK, "fit/predict berjalan")
    except Exception as exc:  # noqa: BLE001
        add(results, "Estimator HGB", ERROR, f"{type(exc).__name__}: {exc}")


# --------------------------------------------------------------------------- #
# 4-6. Artefak model + uji asap
# --------------------------------------------------------------------------- #
def _add_backend() -> None:
    if str(BACKEND) not in sys.path:
        sys.path.insert(0, str(BACKEND))


def check_artifact(results: list[Result]) -> dict[str, Any] | None:
    _add_backend()
    try:
        from app.ml.features import FEATURES, LABELS
        from app.ml.predictor import DEFAULT_MODEL_PATH, model_path
    except Exception as exc:  # noqa: BLE001
        add(results, "Modul app.ml", ERROR, f"tidak bisa diimpor: {type(exc).__name__}: {exc}")
        return None

    path = model_path()
    env_override = bool(os.environ.get("HYPOTHERMIA_MODEL_PATH"))
    if not path.exists():
        hint = (
            "Periksa HYPOTHERMIA_MODEL_PATH: nilainya dipakai apa adanya, "
            "path relatif dihitung dari direktori kerja."
            if env_override
            else f"Berkas bawaan tidak ada: {DEFAULT_MODEL_PATH}"
        )
        add(results, "Berkas model", ERROR, f"{path} tidak ditemukan. {hint}")
        return None
    size_kb = round(path.stat().st_size / 1024)
    add(results, "Berkas model", OK, f"{path} ({size_kb} KB)")

    try:
        import joblib
    except Exception as exc:  # noqa: BLE001
        add(results, "Muat model", ERROR, f"joblib tidak tersedia: {exc}")
        return None

    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        try:
            artifact = joblib.load(path)
        except Exception as exc:  # noqa: BLE001
            add(
                results,
                "Muat model",
                ERROR,
                f"berkas tidak bisa dibaca sebagai joblib ({type(exc).__name__}: {exc}). "
                "Unduh/latih ulang artefak.",
            )
            return None

    # 5. Versi sklearn saat artefak dibuat.
    trained_versions: set[str] = set()
    for item in caught:
        if type(item.message).__name__ != "InconsistentVersionWarning":
            continue
        found = re.search(r"from version ([\d.]+) when using version ([\d.]+)", str(item.message))
        if found:
            trained_versions.add(found.group(1))
    installed_sklearn = metadata.version("scikit-learn")
    if trained_versions:
        trained = ", ".join(sorted(trained_versions))
        add(
            results,
            "Versi scikit-learn",
            WARNING,
            f"artefak dibuat dengan {trained}, terpasang {installed_sklearn} — "
            "prediksi bisa bergeser; pasang scikit-learn==%s atau latih ulang model." % trained,
        )
    else:
        add(results, "Versi scikit-learn", OK, f"{installed_sklearn} (cocok dengan artefak)")

    # 4. Kontrak artefak.
    problems: list[str] = []
    if not isinstance(artifact, dict) or "model" not in artifact:
        problems.append("bukan dict berisi kunci 'model'")
    else:
        if list(artifact.get("features", [])) != list(FEATURES):
            problems.append("urutan fitur berbeda dari app.ml.features.FEATURES")
        labels = list(artifact.get("labels", []))
        if len(labels) != len(LABELS):
            problems.append(f"jumlah label {len(labels)} != {len(LABELS)}")
        n_features = getattr(artifact["model"], "n_features_in_", None)
        if n_features is not None and int(n_features) != len(FEATURES):
            problems.append(f"n_features_in_ {n_features} != {len(FEATURES)}")
        classes = list(getattr(artifact["model"], "classes_", []))
        if classes and sorted(int(c) for c in classes) != list(range(len(LABELS))):
            problems.append(f"classes_ {classes} tidak sesuai jumlah label")
    if problems:
        add(results, "Kontrak model", ERROR, "; ".join(problems))
    else:
        add(
            results,
            "Kontrak model",
            OK,
            f"{len(FEATURES)} fitur, {len(LABELS)} kelas, versi {artifact.get('model_version', '?')}",
        )
    return artifact


def check_smoke(results: list[Result], artifact: dict[str, Any] | None) -> None:
    if artifact is None:
        add(results, "Uji prediksi", WARNING, "dilewati: artefak tidak tersedia")
        return
    _add_backend()
    try:
        from app.ml.predictor import predict_segment_risk
    except Exception as exc:  # noqa: BLE001
        add(results, "Uji prediksi", ERROR, f"predictor tidak bisa diimpor: {exc}")
        return

    def run(forecast: dict[str, Any]) -> dict[str, Any]:
        return predict_segment_risk(
            checkpoint_name="cek-env",
            forecast_time="2026-01-01T00:00:00Z",
            elevation_m=2800.0,
            forecast=forecast,
            exposure_hours=6.0,
            is_open_ridge=1,
            artifact=artifact,
        )

    warm = {"temp_c": 20.0, "wind_kmh": 4.0, "rain_mm": 0.0, "humidity_pct": 70.0}
    cold = {"temp_c": -2.0, "wind_kmh": 55.0, "rain_mm": 4.0, "humidity_pct": 95.0}

    try:
        first = run(cold)
        second = run(cold)
        hot = run(warm)
    except Exception as exc:  # noqa: BLE001
        add(results, "Uji prediksi", ERROR, f"{type(exc).__name__}: {exc}")
        return

    problems: list[str] = []
    code = first.get("hypothermia_risk_code")
    confidence = first.get("confidence")
    if not isinstance(code, int) or not 0 <= code <= 3:
        problems.append(f"kode risiko tidak valid: {code!r}")
    if not isinstance(confidence, float) or not 0.0 <= confidence <= 1.0:
        problems.append(f"confidence tidak valid: {confidence!r}")
    if not first.get("primary_factors"):
        problems.append("primary_factors kosong")
    if (first.get("hypothermia_risk_code"), first.get("confidence")) != (
        second.get("hypothermia_risk_code"),
        second.get("confidence"),
    ):
        problems.append("hasil tidak deterministik untuk input yang sama")
    if first.get("hypothermia_risk_code", 0) < hot.get("hypothermia_risk_code", 0):
        problems.append(
            "kondisi dingin menghasilkan risiko lebih rendah daripada hangat "
            f"({first.get('hypothermia_risk_code')} < {hot.get('hypothermia_risk_code')})"
        )

    if problems:
        add(results, "Uji prediksi", ERROR, "; ".join(problems))
    else:
        add(
            results,
            "Uji prediksi",
            OK,
            f"dingin → {first['hypothermia_risk_label']} "
            f"(p={first['confidence']:.2f}), hangat → {hot['hypothermia_risk_label']}",
        )


# --------------------------------------------------------------------------- #
# Keluaran
# --------------------------------------------------------------------------- #
def render(results: list[Result], *, as_json: bool) -> int:
    errors = [r for r in results if r.level == ERROR]
    warns = [r for r in results if r.level == WARNING]
    code = 1 if errors else (2 if warns else 0)

    if as_json:
        print(
            json.dumps(
                {
                    "ok": not errors,
                    "exit_code": code,
                    "python": sys.version.split()[0],
                    "checks": [
                        {"name": r.name, "level": r.level, "detail": r.detail} for r in results
                    ],
                },
                ensure_ascii=False,
                indent=2,
            )
        )
        return code

    width = max(len(r.name) for r in results) if results else 10
    icon = {OK: "OK  ", WARNING: "WARN", ERROR: "FAIL"}
    for result in results:
        print(f"[{icon[result.level]}] {result.name:{width}}  {result.detail}")

    print()
    if errors:
        print(f"{len(errors)} masalah harus diperbaiki, {len(warns)} peringatan.")
        print("Saran: .venv/bin/pip install -r requirements.txt")
    elif warns:
        print(f"Siap jalan, tetapi ada {len(warns)} peringatan (lihat WARN).")
    else:
        print("Siap: semua pemeriksaan lulus.")
    return code


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--json", action="store_true", help="keluaran JSON (untuk CI)")
    parser.add_argument(
        "--strict",
        action="store_true",
        help="peringatan (mis. versi sklearn berbeda) dihitung sebagai gagal",
    )
    args = parser.parse_args(argv)

    results: list[Result] = []
    try:
        check_python(results)
        check_requirements(results)
        check_imports(results)
        artifact = check_artifact(results)
        check_smoke(results, artifact)
    except Exception as exc:  # noqa: BLE001 - alat diagnosa tidak boleh crash
        add(results, "Pemeriksaan", ERROR, f"berhenti tak terduga: {type(exc).__name__}: {exc}")
    code = render(results, as_json=args.json)
    if args.strict and code == 2:
        return 1
    return code


if __name__ == "__main__":
    raise SystemExit(main())