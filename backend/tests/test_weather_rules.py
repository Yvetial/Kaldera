"""Uji Komponen A: ambang cuaca dan agregasi kelas terburuk."""

from pathlib import Path

import pytest

from app.weather.rules import BAD, OK, WARN, WeatherRules, adjust_temperature

RULES_PATH = Path(__file__).resolve().parents[2] / "config" / "weather_rules.yaml"


@pytest.fixture(scope="module")
def rules():
    return WeatherRules.load(RULES_PATH)


@pytest.mark.parametrize(
    "hour,expected",
    [
        ({"rain_mm": 1.0}, OK),
        ({"rain_mm": 6.0}, WARN),
        ({"rain_mm": 12.0}, BAD),
        ({"rain_probability": 65}, WARN),
        ({"rain_probability": 90}, BAD),
        ({"wind_gust_kmh": 35}, WARN),
        ({"wind_gust_kmh": 55}, BAD),
        ({"summit_temp_c": 6.0}, WARN),
        ({"summit_temp_c": 2.0}, BAD),
        ({"visibility_m": 3000}, WARN),
        ({"visibility_m": 900}, BAD),
        ({"weather_code": 95}, BAD),
        ({"description": "Hujan Petir"}, BAD),
        ({"description": "Cerah berawan"}, OK),
        ({}, OK),
    ],
)
def test_variable_thresholds(rules, hour, expected):
    assert rules.classify_hour(hour)["severity"] == expected


def test_window_uses_worst_hour(rules):
    window = rules.classify_window(
        [
            {"time": "08:00", "rain_mm": 0.0},
            {"time": "09:00", "rain_mm": 12.0},
            {"time": "10:00", "rain_mm": 1.0},
        ]
    )
    assert window["severity"] == BAD
    assert window["class"] == "kurang mendukung"
    assert len(window["hours"]) == 3


def test_empty_window_is_not_claimed_as_supportive(rules):
    window = rules.classify_window([])
    assert window["severity"] is None
    assert window["class"] is None


def test_temperature_lapse_rate_assumption():
    # 6.5 C per 1000 m: 20 C di 0 m -> 0.5 C di 3000 m
    assert adjust_temperature(20.0, 0, 3000) == 0.5
    assert adjust_temperature(20.0, None, 3000) == 20.0


def test_summit_temperature_only_applies_to_summit(rules):
    # Di puncak, suhu dingin dinilai dari temperature_c (kunci tidak ada).
    assert rules.classify_hour({"temperature_c": 2.0})["severity"] == BAD
    # Di basecamp, trails mengisi summit_temp_c=None secara eksplisit.
    non_summit = {"temperature_c": 2.0, "summit_temp_c": None}
    assert rules.classify_hour(non_summit)["severity"] == OK
    # Suhu hangat di puncak tidak memicu ambang.
    assert rules.classify_hour({"temperature_c": 20.0})["severity"] == OK
