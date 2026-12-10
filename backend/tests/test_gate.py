"""Uji tabel keputusan gerbang (Plan §5.5)."""

from datetime import datetime

import pytest

from app.decision import wording
from app.decision.gate import (
    CLOSED,
    NOT_EVALUABLE,
    OPEN,
    OPEN_REQUIRES_ACK,
    evaluate,
)

FETCHED = datetime(2026, 12, 10, 1, 0)
SINCE = datetime(2026, 10, 2)


def base(**overrides):
    payload = {
        "level": 1,
        "level_label": "Level I (Normal)",
        "level_since": SINCE,
        "fetched_at": FETCHED,
        "stale": False,
    }
    payload.update(overrides)
    return payload


@pytest.mark.parametrize("level,label", [(3, "Level III (Siaga)"), (4, "Level IV (Awas)")])
def test_level_iii_iv_closed(level, label):
    result = evaluate(**base(level=level, level_label=label))
    assert result["status"] == CLOSED
    assert label in result["summary"]
    assert result["requires_ack"] is False


def test_level_ii_requires_acknowledgement():
    result = evaluate(**base(level=2, level_label="Level II (Waspada)"))
    assert result["status"] == OPEN_REQUIRES_ACK
    assert result["requires_ack"] is True
    assert "Ikuti rekomendasi resmi" in result["summary"]


def test_level_i_opens_without_safety_claim():
    result = evaluate(**base())
    assert result["status"] == OPEN
    assert "Level I (Normal)" in result["summary"]
    assert "bukan jaminan keselamatan" in result["summary"]


def test_stale_or_missing_data_is_not_evaluable():
    assert evaluate(**base(stale=True))["status"] == NOT_EVALUABLE
    assert evaluate(**base(fetched_at=None))["status"] == NOT_EVALUABLE
    assert evaluate(**base(level=None))["status"] == NOT_EVALUABLE


def test_unknown_level_is_not_interpreted():
    assert evaluate(**base(level=0))["status"] == NOT_EVALUABLE


def test_manager_closure_wins_over_everything():
    result = evaluate(
        **base(path_closed=True, closed_reason="Jembatan rusak", closed_at=FETCHED)
    )
    assert result["status"] == CLOSED
    assert "ditutup oleh pengelola" in result["summary"]


def test_weather_never_opens_a_closed_gate():
    result = evaluate(**base(level=3, level_label="Level III (Siaga)", weather_class="mendukung"))
    assert result["status"] == CLOSED
    assert result["combined_class"] is None
    assert "mendukung" not in result["summary"]


def test_weather_never_relaxes_unknown_gate():
    result = evaluate(**base(stale=True, weather_class="mendukung"))
    assert result["status"] == NOT_EVALUABLE
    assert result["combined_class"] is None


def test_weather_can_only_reduce_open_summary():
    result = evaluate(**base(level=1, weather_class="kurang mendukung"))
    assert result["status"] == OPEN  # status resmi tidak berubah
    assert result["combined_class"] == "kurang mendukung"
    assert "kurang mendukung" in result["summary"]


def test_level_ii_with_weather_keeps_ack_flag():
    result = evaluate(**base(level=2, weather_class="perlu waspada"))
    assert result["status"] == OPEN_REQUIRES_ACK
    assert result["requires_ack"] is True


def test_no_forbidden_word_in_decision_texts():
    texts = [
        wording.SOURCE_FOOTER,
        wording.CLOSED_LEVEL.format(level="Level III (Siaga)"),
        wording.OPEN_ACK.format(weather="mendukung"),
        wording.OPEN.format(
            source_time="2026-10-02", level="Level I (Normal)", weather="mendukung"
        ),
        wording.UNKNOWN,
        wording.closed_by_manager("pengelola 2026-12-10"),
    ]
    for text in texts:
        assert not wording.contains_forbidden_word(text), text
