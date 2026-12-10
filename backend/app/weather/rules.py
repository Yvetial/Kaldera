"""Komponen A: kelas kondisi cuaca berbasis aturan (Plan §5.3).

Ambang dibaca dari `config/weather_rules.yaml` dan merupakan pilihan tim,
bukan standar resmi BMKG/PVMBG. Kelas satu jendela waktu adalah kelas terburuk
dari seluruh variabel di seluruh titik jalur.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

import yaml

OK, WARN, BAD = 0, 1, 2
DEFAULT_LABELS = {OK: "mendukung", WARN: "perlu waspada", BAD: "kurang mendukung"}


@dataclass
class Variable:
    key: str
    label: str
    direction: str = "above"
    unit: str | None = None
    warn: float | None = None
    bad: float | None = None
    bad_wmo_codes: tuple[int, ...] = ()
    bad_tokens: tuple[str, ...] = ()


@dataclass
class WeatherRules:
    variables: dict[str, Variable] = field(default_factory=dict)
    labels: dict[int, str] = field(default_factory=lambda: dict(DEFAULT_LABELS))
    version: int = 1

    @classmethod
    def load(cls, path: str | Path) -> WeatherRules:
        with open(path, encoding="utf-8") as handle:
            payload = yaml.safe_load(handle) or {}

        variables: dict[str, Variable] = {}
        for key, item in (payload.get("variables") or {}).items():
            variables[key] = Variable(
                key=key,
                label=item.get("label", key),
                direction=item.get("direction", "above"),
                unit=item.get("unit"),
                warn=item.get("warn"),
                bad=item.get("bad"),
                bad_wmo_codes=tuple(item.get("bad_wmo_codes") or ()),
                bad_tokens=tuple(str(token).lower() for token in item.get("bad_tokens") or ()),
            )

        raw_labels = payload.get("labels") or {}
        labels = {
            OK: raw_labels.get("ok", DEFAULT_LABELS[OK]),
            WARN: raw_labels.get("warn", DEFAULT_LABELS[WARN]),
            BAD: raw_labels.get("bad", DEFAULT_LABELS[BAD]),
        }
        return cls(variables=variables, labels=labels, version=payload.get("version", 1))

    # -- klasifikasi ---------------------------------------------------
    def severity(self, key: str, hour: dict) -> int:
        variable = self.variables.get(key)
        if variable is None:
            return OK

        if variable.direction == "flag":
            code = hour.get("weather_code")
            if code is not None and variable.bad_wmo_codes and int(code) in variable.bad_wmo_codes:
                return BAD
            description = str(hour.get("description") or "").lower()
            if any(token in description for token in variable.bad_tokens):
                return BAD
            return OK

        # `summit_temp_c` hanya berlaku di titik puncak. Bila kunci tidak ada,
        # pakai suhu titik itu; bila kunci ada tetapi None (titik non-puncak),
        # jangan periksa suhu sama sekali.
        if key in hour:
            value = hour.get(key)
        elif key == "summit_temp_c":
            value = hour.get("temperature_c")
        else:
            value = None
        try:
            value = float(value)
        except (TypeError, ValueError):
            return OK

        if variable.direction == "below":
            if variable.bad is not None and value <= variable.bad:
                return BAD
            if variable.warn is not None and value <= variable.warn:
                return WARN
            return OK

        if variable.bad is not None and value >= variable.bad:
            return BAD
        if variable.warn is not None and value >= variable.warn:
            return WARN
        return OK

    def classify_hour(self, hour: dict) -> dict:
        severities = {key: self.severity(key, hour) for key in self.variables}
        overall = max(severities.values(), default=OK)
        reasons = [
            self.variables[key].label
            for key, value in severities.items()
            if value == overall and value > OK
        ]
        return {
            "time": hour.get("time"),
            "class": self.labels[overall],
            "severity": overall,
            "reasons": reasons,
            "variables": severities,
        }

    def classify_window(self, hours: list[dict]) -> dict:
        classified = [self.classify_hour(hour) for hour in hours]
        if not classified:
            # Tanpa data, jangan mengklaim kondisi mendukung.
            return {
                "class": None,
                "severity": None,
                "hours": [],
                "rules_version": self.version,
                "thresholds_note": "Ambang tim KALDERA, bukan standar resmi.",
            }
        worst = max(item["severity"] for item in classified)
        return {
            "class": self.labels[worst],
            "severity": worst,
            "hours": classified,
            "rules_version": self.version,
            "thresholds_note": "Ambang tim KALDERA, bukan standar resmi.",
        }


def adjust_temperature(temp_c: float | None, source_elevation_m: float | None,
                       target_elevation_m: float | None,
                       lapse_rate_c_per_km: float = 6.5) -> float | None:
    """Koreksi lapse rate sederhana untuk data BMKG (tulis sebagai asumsi).

    Open-Meteo sudah punya parameter `elevation`; koreksi ini hanya untuk
    sumber yang tidak mengoreksi ketinggian sendiri.
    """
    if temp_c is None or source_elevation_m is None or target_elevation_m is None:
        return temp_c
    delta_km = (target_elevation_m - source_elevation_m) / 1000.0
    return round(temp_c - lapse_rate_c_per_km * delta_km, 1)
