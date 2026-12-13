"""Gerbang konfigurasi produksi dan health check data basi.

Guard ini fail-closed: nilai pengembangan yang lolos ke produksi pernah membuat
token dapat dipalsukan dan data contoh tampak resmi.
"""

from __future__ import annotations

from datetime import timedelta

import pytest

from app import create_app
from app.config import TestConfig
from app.extensions import db
from app.models import Volcano
from app.utils import utcnow


class ProductionConfig(TestConfig):
    TESTING = False
    RUN_SCHEDULER = False
    APP_ENV = "production"
    IS_PRODUCTION = True
    AUTO_CREATE_DB = False
    SECRET_KEY = "k" * 48
    MAGMA_MODE = "live"
    MAGMA_APP_ID = "app"
    MAGMA_SECRET_KEY = "rahasia"
    TRUSTED_PROXY_HOPS = 1


def make(**overrides):
    return type("Cfg", (ProductionConfig,), overrides)


def test_valid_production_config_boots():
    app = create_app(make())
    assert app.config["IS_PRODUCTION"] is True


def test_weak_secret_key_is_rejected():
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        create_app(make(SECRET_KEY="ganti-dengan-nilai-acak"))
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        create_app(make(SECRET_KEY="pendek"))


def test_mock_magma_is_rejected_in_production():
    with pytest.raises(RuntimeError, match="mock"):
        create_app(make(MAGMA_MODE="mock"))


def test_mock_magma_allowed_with_explicit_flag():
    app = create_app(make(MAGMA_MODE="mock", ALLOW_MOCK_IN_PRODUCTION=True))
    assert app.config["MAGMA_MODE"] == "mock"


def test_auto_create_db_is_rejected_in_production():
    with pytest.raises(RuntimeError, match="AUTO_CREATE_DB"):
        create_app(make(AUTO_CREATE_DB=True))


def test_force_https_without_proxy_hops_is_rejected():
    with pytest.raises(RuntimeError, match="TRUSTED_PROXY_HOPS"):
        create_app(make(FORCE_HTTPS=True, TRUSTED_PROXY_HOPS=0))


def test_health_reports_stale_or_missing_scheduler():
    app = create_app(make(POLLER_ENABLED=True))
    with app.app_context():
        db.create_all()
        db.session.add(
            Volcano(
                code="TST",
                name="Uji",
                latitude=-7.5,
                longitude=110.4,
                elevation_m=1000,
                level="Level I",
                fetched_at=utcnow() - timedelta(hours=5),
            )
        )
        db.session.commit()

    response = app.test_client().get("/api/health")
    payload = response.get_json()
    assert response.status_code == 503
    assert payload["status"] == "degraded"
    assert payload["data_freshness"]["stale"] is True
    assert payload["scheduler_missing"] is True
