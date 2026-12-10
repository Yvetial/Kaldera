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
            sync_var,
            sync_ven_latest,
            sync_volcanoes,
            sync_vona_latest,
        )

        sync_volcanoes()
        sync_var("KRA")
        sync_ven_latest()
        sync_vona_latest()
        sync_cap_feed()

        runner = app.test_cli_runner()
        result = runner.invoke(
            args=["seed-demo", "--email", "manager@example.com", "--password", "rahasia12345"]
        )
        assert result.exit_code == 0, result.output
    return app
