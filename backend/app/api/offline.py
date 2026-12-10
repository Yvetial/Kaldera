"""Manifest paket offline per gunung (F8, Plan §10.2)."""

from __future__ import annotations

import json
import re
from pathlib import Path

from flask import Blueprint, current_app, jsonify, request

from ..extensions import db
from ..models import Mountain
from ..utils import error

bp = Blueprint("offline", __name__)

SLUG = re.compile(r"^[a-z0-9-]{2,80}$")


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")


def _find_mountain(value: str) -> Mountain | None:
    if value.isdigit():
        return db.session.get(Mountain, int(value))
    slug = _slug(value)
    for mountain in Mountain.query.all():
        if _slug(mountain.name) == slug:
            return mountain
    return None


@bp.get("/api/offline/<mountain>/manifest")
def manifest(mountain: str):
    if not SLUG.match(_slug(mountain)):
        return error("Nama gunung tidak valid.", 422)

    row = _find_mountain(mountain)
    if row is None:
        return error("Gunung belum terdaftar untuk paket offline.", 404)

    package_dir = Path(current_app.config["DATA_DIR"]) / "offline" / _slug(row.name)
    stored_manifest = package_dir / "manifest.json"
    if stored_manifest.exists():
        payload = json.loads(stored_manifest.read_text(encoding="utf-8"))
    elif package_dir.is_dir():
        payload = {
            "version": row.package_version,
            "generated_at": None,
            "files": [
                {
                    "path": str(path.relative_to(package_dir)),
                    "size_bytes": path.stat().st_size,
                }
                for path in sorted(package_dir.rglob("*"))
                if path.is_file()
            ],
        }
    else:
        return error(
            "Paket offline belum dibuat untuk gunung ini.",
            404,
            hint="Jalankan tools/build_tiles.sh lalu salin paket ke data/offline/.",
        )

    payload.setdefault("mountain", row.name)
    payload.setdefault("version", row.package_version)
    payload["total_bytes"] = sum(
        int(item.get("size_bytes") or 0) for item in payload.get("files", [])
    )
    payload["note"] = "Paket selalu menampilkan umur snapshot; data kedaluwarsa "
    "tidak boleh tampil sebagai data terkini."
    return jsonify({"data": payload})


@bp.get("/api/offline")
def list_packages():
    base = Path(current_app.config["DATA_DIR"]) / "offline"
    packages = []
    for row in Mountain.query.order_by(Mountain.name).all():
        package_dir = base / _slug(row.name)
        packages.append(
            {
                "mountain": row.name,
                "magma_code": row.magma_code,
                "version": row.package_version,
                "available": package_dir.is_dir(),
                "manifest_url": f"{request.path}/{_slug(row.name)}/manifest",
            }
        )
    return jsonify({"data": packages})
