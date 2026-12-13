"""Uji logika pembanding versi di `tools/check_model_env.py`.

Alat itu menentukan apakah lingkungan Python siap menjalankan model hipotermia.
Salah membandingkan `>=x,<y` membuat alat melaporkan "siap" padahal tidak, jadi
batas-batasnya dikunci di sini.
"""

from __future__ import annotations

import importlib.util
from pathlib import Path

import pytest

TOOL = Path(__file__).resolve().parents[2] / "tools" / "check_model_env.py"


@pytest.fixture(scope="module")
def checker():
    spec = importlib.util.spec_from_file_location("check_model_env", TOOL)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.parametrize(
    ("installed", "spec", "expected"),
    [
        ("3.1.3", ">=3.0,<4", True),
        ("4.0.0", ">=3.0,<4", False),
        ("3.0.0", ">=3.0,<4", True),
        ("1.10.0", ">=1.5,<2", True),
        ("2.0.0", ">=1.5,<2", False),
        ("2.9.0", ">=2.2,<4", True),
        ("2.1.0", ">=2.2,<4", False),
        ("1.9.1", "==1.9.1", True),
        ("1.9.1", "!=1.9.1", False),
        ("", "", True),
    ],
)
def test_specifier_matches_packaging_semantics(checker, installed, spec, expected):
    assert checker._specifier_ok(installed, spec) is expected
    # Jalur cadangan tanpa `packaging` harus sepakat.
    assert checker._specifier_ok_simple(installed, spec) is expected


def test_detects_missing_requirement(checker, tmp_path, monkeypatch):
    req = tmp_path / "requirements.txt"
    req.write_text("Flask>=3.0,<4\npaket-yang-tidak-ada>=1.0\n", encoding="utf-8")
    monkeypatch.setattr(checker, "REQUIREMENTS", req)
    results: list = []
    checker.check_requirements(results)
    errors = {r.name for r in results if r.level == checker.ERROR}
    assert "Paket paket-yang-tidak-ada" in errors
    assert "Paket Flask" not in errors