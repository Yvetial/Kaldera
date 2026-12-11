"""Kontrak model, cache cuaca, dan integrasi bundle hipotermia."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import httpx

from app.ml.features import DISCLAIMER, FEATURES, LABELS
from app.ml.predictor import load_artifact, predict_segment_risk
from app.orchestrator.bundle_builder import build_bundle
from app.services.weather_client import WeatherClient

WIB = timezone(timedelta(hours=7))


def _forecast_payload() -> dict:
    return {
        "elevation": 1800,
        "hourly": {
            "time": ["2026-12-11T18:00", "2026-12-11T19:00"],
            "temperature_2m": [9.5, 9.2],
            "wind_speed_10m": [18.0, 21.0],
            "precipitation": [0.0, 0.4],
            "relative_humidity_2m": [88, 93],
        },
    }


class StubWeatherClient:
    def __init__(self) -> None:
        self.calls = 0
        now = datetime.now(WIB).replace(minute=0, second=0, microsecond=0)
        self.hourly = [
            {
                "time": (now + timedelta(hours=index)).isoformat(timespec="seconds"),
                "temp_c": 7.4,
                "wind_kmh": 26.0,
                "rain_mm": 0.0,
                "humidity_pct": 91.0,
            }
            for index in range(12)
        ]

    def forecast(self, **_kwargs):
        self.calls += 1
        return {
            "source": "Open-Meteo (CC-BY 4.0)",
            "attribution": "Weather data by Open-Meteo.com",
            "attribution_url": "https://open-meteo.com/",
            "elevation_m": 1700.0,
            "hourly": self.hourly,
            "cached": False,
            "stale": False,
        }


def test_training_artifact_matches_feature_contract():
    artifact = load_artifact(reload=True)

    assert artifact["features"] == list(FEATURES)
    assert artifact["labels"] == list(LABELS)
    assert artifact["domain"] == "cold_stress_only"
    assert artifact["macro_f1_test"] > 0.90
    assert all("Aman" not in label for label in artifact["labels"])


def test_prediction_output_contract():
    result = predict_segment_risk(
        checkpoint_name="Pos 3 - Batas Vegetasi",
        forecast_time="2026-12-12T04:00:00+07:00",
        elevation_m=2900.0,
        forecast={
            "temp_c": 8.2,
            "wind_kmh": 28.0,
            "rain_mm": 0.0,
            "humidity_pct": 94.0,
        },
        exposure_hours=4.0,
        is_open_ridge=1,
    )

    assert set(result) == {
        "checkpoint_name",
        "forecast_time",
        "hypothermia_risk_code",
        "hypothermia_risk_label",
        "confidence",
        "effective_wind_chill_c",
        "primary_factors",
        "weather_source",
        "disclaimer",
    }
    assert 0 <= result["hypothermia_risk_code"] <= 3
    assert result["hypothermia_risk_label"] in LABELS
    assert "Aman" not in result["hypothermia_risk_label"]
    assert 0.0 <= result["confidence"] <= 1.0
    assert result["effective_wind_chill_c"] < 8.2
    assert 2 <= len(result["primary_factors"]) <= 4
    assert result["weather_source"] == "Open-Meteo (CC-BY 4.0)"
    assert result["disclaimer"] == DISCLAIMER


def test_weather_client_uses_sqlite_cache(tmp_path):
    requests = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json=_forecast_payload())

    weather = WeatherClient(
        cache_path=tmp_path / "weather.sqlite3",
        transport=httpx.MockTransport(handler),
    )
    first = weather.forecast(latitude=-6.1, longitude=105.4, elevation_m=1800)
    second = weather.forecast(latitude=-6.1, longitude=105.4, elevation_m=1800)

    assert len(requests) == 1
    assert first["cached"] is False
    assert second["cached"] is True
    assert second["hourly"][0]["time"] == "2026-12-11T18:00:00+07:00"
    assert requests[0].url.params["hourly"] == (
        "temperature_2m,wind_speed_10m,precipitation,relative_humidity_2m"
    )
    assert requests[0].url.params["elevation"] == "1800"


def test_bundle_keeps_official_magma_separate():
    volcano = SimpleNamespace(
        code="KRA",
        name="Anak Krakatau",
        elevation_m=813.0,
        level=3,
        level_label="Level III (Siaga)",
        level_since=None,
        fetched_at=None,
    )
    mountain = SimpleNamespace(
        id=1,
        name="Anak Krakatau",
        magma_code="KRA",
        package_version="demo-1",
    )
    trail = SimpleNamespace(
        id=7,
        name="Jalur Uji",
        distance_km=3.2,
        ascent_m=420.0,
        geometry=[[-6.10, 105.42], [-6.08, 105.44], [-6.06, 105.46]],
    )

    bundle = build_bundle(
        mountain=mountain,
        trails=[trail],
        volcano=volcano,
        pois_by_trail={},
        hours=6,
        client=StubWeatherClient(),
    )

    assert bundle["official_magma"]["level"] == 3
    assert bundle["official_magma"]["code"] == "KRA"
    assert "hypothermia" not in str(bundle["official_magma"]).lower()
    risks = bundle["trails"][0]["segment_hypothermia_risk"]
    assert risks
    assert all(item["disclaimer"] == DISCLAIMER for item in risks)
    assert all("Aman" not in item["hypothermia_risk_label"] for item in risks)
    assert bundle["supporting_weather"]["hypothermia_model"]["available"] is True
    assert bundle["supporting_weather"]["hypothermia_model"]["version"] == "1.0.0"


def test_offline_bundle_endpoint(client, seeded, monkeypatch):
    from app.api import bundles as bundles_api

    stub = StubWeatherClient()
    monkeypatch.setattr(
        bundles_api.WeatherClient,
        "from_config",
        classmethod(lambda _cls, _config: stub),
    )

    response = client.get(
        "/api/v1/mountains/Anak%20Krakatau/offline-bundle?hours=6"
    )
    assert response.status_code == 200
    bundle = response.get_json()["data"]

    assert bundle["schema_version"] == "1.0"
    assert bundle["hours"] == 6
    assert bundle["official_magma"]["code"] == "KRA"
    assert bundle["official_magma"]["level"] == 3
    assert bundle["supporting_weather"]["points"]
    assert bundle["trails"]
    assert bundle["trails"][0]["segment_hypothermia_risk"]
    assert stub.calls > 0

def test_hypothermia_summary_endpoint(client, seeded, monkeypatch):
    from app.api import bundles as bundles_api

    stub = StubWeatherClient()
    monkeypatch.setattr(
        bundles_api.WeatherClient,
        "from_config",
        classmethod(lambda _cls, _config: stub),
    )

    response = client.get(
        "/api/v1/mountains/Anak%20Krakatau/hypothermia-summary?hours=3"
    )
    assert response.status_code == 200
    summary = response.get_json()["data"]

    assert summary["risk"] is not None
    assert summary["risk"]["disclaimer"] == DISCLAIMER
    assert "Aman" not in summary["risk"]["hypothermia_risk_label"]
    assert summary["risk"]["primary_factors"]
    assert summary["trails"][0]["risk"]["checkpoint_name"]
    assert summary["model_available"] is True
    assert stub.calls >= 1


def test_hypothermia_summary_falls_back_to_magma_summit(client, seeded, monkeypatch):
    from app.api import bundles as bundles_api

    stub = StubWeatherClient()
    monkeypatch.setattr(
        bundles_api.WeatherClient,
        "from_config",
        classmethod(lambda _cls, _config: stub),
    )

    response = client.get("/api/v1/mountains/Semeru/hypothermia-summary?hours=2")
    assert response.status_code == 200
    summary = response.get_json()["data"]

    # Semeru belum punya geometri jalur; estimasi puncak tetap tersedia.
    assert summary["risk"]["checkpoint_name"] == "Puncak (estimasi)"
    assert summary["trails"][0]["estimated"] is True
    assert summary["disclaimer"] == DISCLAIMER

