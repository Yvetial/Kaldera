"""Uji parser terhadap contoh bentuk respons MAGMA."""

import json
from pathlib import Path

from app.magma import cap
from app.magma.parsers import (
    normalize_name,
    parse_status_dates,
    parse_var,
    parse_ven,
    parse_volcano_list,
    parse_vona,
)

FIXTURES = Path(__file__).parent / "fixtures" / "magma"


def load(name: str):
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def test_parse_volcano_list_array_polos():
    volcanoes = parse_volcano_list(load("volcano_list.json"))
    assert len(volcanoes) == 3
    krakatau = next(item for item in volcanoes if item["code"] == "KRA")
    assert krakatau["level"] == 3
    assert krakatau["level_since"] == "2026-12-01"


def test_parse_status_dates_maps_official_label_by_name():
    statuses = parse_status_dates(load("status_date.json"))
    assert statuses["by_name"][normalize_name("Anak Krakatau")] == {
        "level": 3,
        "label": "Level III (Siaga)",
        "date": "2026-12-01",
    }
    assert len(statuses["latest"]) == 4
    assert statuses["latest"][3]["count"] == 0


def test_parse_var_keeps_recommendation_verbatim():
    reports = parse_var(load("var_KRA.json"))
    assert len(reports) == 1
    report = reports[0]
    assert report["noticenumber"] == "202612100600"
    assert "dilarang mendekati kawah" in report["recommendation"]
    assert report["recommendation"].startswith("1.")


def test_parse_ven_and_vona_shapes():
    ven = parse_ven(load("ven_latest.json"))
    assert ven[0]["uuid"].startswith("1ab9e0cb")
    assert ven[0]["level_label"] == "Level II (Waspada)"

    vona = parse_vona(load("vona_latest.json"))
    assert vona[0]["noticenumber"] == "2026SMR1415"
    assert vona[0]["color_code"] == "ORANGE"


def test_cap_feed_and_alert_parsing():
    feed = cap.parse_feed((FIXTURES / "cap_feed.xml").read_text(encoding="utf-8"))
    assert {entry["kind"] for entry in feed} == {"ven", "vona"}
    vona_entry = next(entry for entry in feed if entry["kind"] == "vona")
    assert vona_entry["ref"] == "2026SMR1415"

    alert = cap.parse_alert((FIXTURES / "cap_alert.xml").read_text(encoding="utf-8"))
    assert alert["identifier"] == "2026SMR1415"
    assert alert["parameters"]["aviation_color_code"] == "ORANGE"
    assert alert["area"]["circle"] == "-8.108000,112.920000 10"
    assert alert["expires_at"] is not None


def test_cap_parser_rejects_invalid_xml():
    import pytest

    with pytest.raises(ValueError):
        cap.parse_feed("bukan xml")
