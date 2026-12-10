import pytest

from app import create_app
from app.config import TestConfig


@pytest.fixture()
def app():
    return create_app(TestConfig)


@pytest.fixture()
def client(app):
    return app.test_client()


@pytest.fixture()
def seeded(app):
    """Isi cache dari fixture MAGMA + data jalur contoh."""
    with app.app_context():
        from app.magma.poller import (
            sync_cap_feed,
            sync_earthquakes,
            sync_ground_movements,
            sync_helicorder,
            sync_press,
            sync_rektek,
            sync_statistics,
            sync_statuses,
            sync_var,
            sync_ven_latest,
            sync_visual,
            sync_volcanoes,
            sync_vona_latest,
        )

        sync_volcanoes()
        sync_statuses()
        sync_var("KRA")
        sync_ven_latest()
        sync_vona_latest()
        sync_cap_feed()
        sync_press()
        sync_ground_movements()
        sync_earthquakes()
        sync_visual("KRA")
        sync_helicorder("KRA")
        sync_statistics()
        sync_rektek()

        runner = app.test_cli_runner()
        result = runner.invoke(
            args=["seed-demo", "--email", "manager@example.com", "--password", "rahasia12345"]
        )
        assert result.exit_code == 0, result.output
    return app
