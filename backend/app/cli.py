"""Perintah CLI: inisialisasi, akun pengelola, data demo, dan worker manual."""

from __future__ import annotations

import secrets
import time
from math import ceil

import click
from flask import current_app
from flask.cli import with_appcontext

from .extensions import db
from .models import (
    ManagerUser,
    Mountain,
    Poi,
    Trail,
    TrailExposure,
)
from .security.auth import hash_password


def register_cli(app) -> None:
    app.cli.add_command(init_db)
    app.cli.add_command(create_manager)
    app.cli.add_command(seed_demo)
    app.cli.add_command(poll_magma)
    app.cli.add_command(check_overdue_command)
    app.cli.add_command(purge_plans)
    app.cli.add_command(compute_exposure)
    app.cli.add_command(prune_weather)


@click.command("init-db")
@with_appcontext
def init_db():
    """Buat seluruh tabel."""
    db.create_all()
    click.echo("Tabel dibuat.")


@click.command("create-manager")
@click.option("--email", required=True)
@click.option("--password", default=None, help="Kosongkan untuk membuat sandi acak.")
@click.option("--volcano-codes", default="", help="Koma, mis. KRA,SMR")
@with_appcontext
def create_manager(email: str, password: str | None, volcano_codes: str):
    """Buat akun pengelola (satu-satunya jalur admin)."""
    password = password or secrets.token_urlsafe(9)
    existing = ManagerUser.query.filter(
        db.func.lower(ManagerUser.email) == email.lower()
    ).first()
    if existing:
        raise click.ClickException("Email pengelola sudah terdaftar.")

    user = ManagerUser(
        email=email.strip().lower(),
        password_hash=hash_password(password),
        role="manager",
        volcano_codes=[code.strip().upper() for code in volcano_codes.split(",") if code.strip()],
    )
    db.session.add(user)
    db.session.commit()
    click.echo(f"Pengelola dibuat: {user.email}")
    if not password:
        click.echo("Sandi acak tidak dicetak.")


SAMPLE_POINTS = [
    # lat, lon, krb_level
    (-6.090, 105.420, 0),
    (-6.095, 105.421, 0),
    (-6.099, 105.422, 1),
    (-6.101, 105.423, 2),
    (-6.102, 105.423, 3),
]


@click.command("seed-demo")
@click.option("--email", default="manager@kaldera.local")
@click.option("--password", default=None)
@with_appcontext
def seed_demo(email: str, password: str | None):
    """Data contoh BERLABEL untuk pengembangan UI. Bukan jalur resmi."""
    mountain = Mountain.query.filter_by(name="Anak Krakatau").first()
    if mountain is None:
        mountain = Mountain(
            name="Anak Krakatau",
            magma_code="KRA",
            bbox=[105.30, -6.20, 105.50, -6.00],
            package_version="demo-1",
        )
        db.session.add(mountain)
        db.session.flush()

    if not mountain.trails:
        for name, offsets, distance, ascent in (
            ("Jalur Sertung (data contoh)", 0.0, 3.2, 420),
            ("Jalur Timur (data contoh)", 0.004, 1.8, 260),
        ):
            trail = Trail(
                mountain_id=mountain.id,
                name=name,
                geometry=[
                    [lat + offsets, lon] for lat, lon, _ in SAMPLE_POINTS
                ],
                distance_km=distance,
                ascent_m=ascent,
                data_source="Data contoh KALDERA — bukan jalur resmi, belum diverifikasi",
                verified_at=None,
            )
            db.session.add(trail)
            db.session.flush()

            for index, (lat, lon, level) in enumerate(SAMPLE_POINTS):
                db.session.add(
                    TrailExposure(
                        trail_id=trail.id,
                        point_index=index,
                        latitude=lat + offsets,
                        longitude=lon,
                        krb_level=level,
                        ground_movement_zone="Contoh: zona menengah",
                    )
                )
            db.session.add(
                Poi(
                    trail_id=trail.id,
                    mountain_id=mountain.id,
                    kind="checkpoint",
                    name="Checkpoint contoh",
                    latitude=SAMPLE_POINTS[2][0] + offsets,
                    longitude=SAMPLE_POINTS[2][1],
                    validation_status="sample",
                    source="Data contoh KALDERA",
                )
            )
            db.session.add(
                Poi(
                    trail_id=trail.id,
                    mountain_id=mountain.id,
                    kind="evacuation",
                    name="Titik evakuasi contoh",
                    latitude=SAMPLE_POINTS[0][0] + offsets,
                    longitude=SAMPLE_POINTS[0][1],
                    validation_status="sample",
                    source="Data contoh KALDERA — perlu validasi pengelola",
                )
            )

    generated = password is None
    password = password or secrets.token_urlsafe(9)
    if not ManagerUser.query.filter(
        db.func.lower(ManagerUser.email) == email.lower()
    ).first():
        db.session.add(
            ManagerUser(
                email=email.lower(),
                password_hash=hash_password(password),
                role="manager",
                volcano_codes=["KRA"],
            )
        )
        if generated:
            click.echo(f"Pengelola demo: {email} (sandi acak, tidak dicetak).")
        else:
            click.echo(f"Pengelola demo: {email}.")
    db.session.commit()
    click.echo("Data demo siap. Gunung: Anak Krakatau (KRA).")


@click.command("poll-magma")
@click.option("--full/--no-var", default=True, help="Sertakan VAR per gunung dipantau.")
@with_appcontext
def poll_magma(full: bool):
    """Satu siklus polling manual (butuh MAGMA_MODE=mock atau kredensial)."""
    from .magma.poller import run_cycle

    codes = current_app.config["WATCHED_VOLCANO_CODES"] if full else []
    result = run_cycle(codes)
    for key, value in result.items():
        click.echo(f"{key}: {value}")


@click.command("check-overdue")
@with_appcontext
def check_overdue_command():
    """Periksa rencana yang melewati batas turun."""
    from .plans.overdue import check_overdue

    click.echo(check_overdue())


@click.command("purge-plans")
@with_appcontext
def purge_plans():
    """Hapus rencana lama sesuai masa retensi (data pribadi)."""
    from .plans.overdue import purge_expired

    click.echo(f"{purge_expired()} rencana dihapus.")


@click.command("compute-exposure")
@click.option("--trail", "trail_ids", type=int, multiple=True, help="ID jalur (boleh berulang).")
@click.option("--max-points", default=120, show_default=True, help="Titik sampling maksimal per jalur.")
@click.option("--sleep", "sleep_seconds", default=0.1, show_default=True, help="Jeda antar panggilan (detik).")
@with_appcontext
def compute_exposure(trail_ids, max_points: int, sleep_seconds: float):
    """Pra-hitung paparan jalur memakai `my-location` (butuh MAGMA_MODE=live)."""
    from .magma.client import MagmaError, MagmaRateLimited
    from .models import Trail, TrailExposure
    from .utils import get_magma_client

    client = get_magma_client()
    if client.mode != "live":
        raise click.ClickException(
            "compute-exposure butuh MAGMA_MODE=live; fixture mock tidak memetakan "
            "poligon hazard untuk koordinat sembarang."
        )

    query = Trail.query
    if trail_ids:
        query = query.filter(Trail.id.in_(trail_ids))
    trails = query.order_by(Trail.id).all()
    if not trails:
        raise click.ClickException("Tidak ada jalur yang cocok.")

    total_points = 0
    for trail in trails:
        geometry = trail.geometry or []
        step = max(1, ceil(len(geometry) / max(1, max_points)))
        samples = geometry[::step]
        if not samples:
            click.echo(f"Jalur {trail.id}: geometri kosong, dilewati.")
            continue

        TrailExposure.query.filter_by(trail_id=trail.id).delete(synchronize_session=False)
        for index, item in enumerate(samples):
            try:
                lat, lon = (item["lat"], item["lon"]) if isinstance(item, dict) else (item[0], item[1])
            except (TypeError, KeyError, IndexError):
                continue
            try:
                payload, _ = client.my_location(float(lat), float(lon))
            except MagmaRateLimited as exc:
                wait = exc.retry_after or 60
                click.echo(f"Batas laju MAGMA; menunggu {wait} detik.")
                time.sleep(min(wait, 65))
                continue
            except MagmaError as exc:
                raise click.ClickException(f"my-location gagal: {exc}") from exc

            data = payload.get("data") or {}
            volcano = data.get("volcano") or {}
            movement = data.get("ground_movement") or {}
            quake = data.get("earthquake") or {}
            tsunami = data.get("tsunami") or {}
            db.session.add(
                TrailExposure(
                    trail_id=trail.id,
                    point_index=index,
                    latitude=float(lat),
                    longitude=float(lon),
                    krb_level=int(volcano.get("indga") or 0),
                    ground_movement_zone=movement.get("zona") or movement.get("unsur"),
                    earthquake_zone=quake.get("kelas"),
                    tsunami_zone=tsunami.get("unsur"),
                )
            )
            total_points += 1
            time.sleep(max(0.0, sleep_seconds))
        db.session.commit()
        click.echo(f"Jalur {trail.id}: {len(samples)} titik diproses.")

    click.echo(f"Selesai: {total_points} titik paparan disimpan.")


@click.command("prune-weather")
@click.option("--days", default=14, show_default=True)
@with_appcontext
def prune_weather(days: int):
    """Buang cache cuaca yang lebih tua dari N hari."""
    from .weather import prune_cache

    click.echo(f"{prune_cache(days)} baris cache cuaca dihapus.")
