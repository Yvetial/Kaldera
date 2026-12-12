"""Ambil way OSM di sekitar gunung api untuk katalog jalur pendakian.

Dipakai sekali saat menyiapkan rilis; hasilnya disimpan sebagai `<CODE>.json`
(jalur kaki) dan `<CODE>.access.json` (jalan akses untuk rute estimasi), lalu
dipakai `tools/build_trail_catalog.py`. Overpass publik punya kuota, jadi
pengambilan dilakukan berurutan dengan jeda dan beberapa mirror.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

MIRRORS = (
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)
USER_AGENT = "kaldera-trail-catalog/1.0 (+https://github.com/kaldera)"
FOOT_RADIUS_M = 3500
ACCESS_RADIUS_M = 14000
FOOT_HIGHWAY = "path|footway|steps|track"
ACCESS_HIGHWAY = "primary|secondary|tertiary|unclassified|residential|service|track"


def overpass(query: str, timeout: float = 120.0) -> dict:
    """Jalankan satu kueri Overpass; coba mirror berikutnya bila gagal."""
    last: Exception | None = None
    for mirror in MIRRORS:
        body = urllib.parse.urlencode({"data": query}).encode()
        request = urllib.request.Request(
            mirror, data=body, headers={"User-Agent": USER_AGENT}
        )
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return json.loads(response.read().decode())
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            last = exc
            print(f"    mirror {urllib.parse.urlparse(mirror).netloc} gagal: {exc}", flush=True)
            time.sleep(2)
    raise RuntimeError(f"Semua mirror Overpass gagal: {last}")


def foot_query(lat: float, lon: float) -> str:
    return (
        "[out:json][timeout:90];"
        f'way(around:{FOOT_RADIUS_M},{lat},{lon})["highway"~"^({FOOT_HIGHWAY})$"];'
        "out geom tags;"
    )


def access_query(lat: float, lon: float) -> str:
    return (
        "[out:json][timeout:90];"
        f'way(around:{ACCESS_RADIUS_M},{lat},{lon})["highway"~"^({ACCESS_HIGHWAY})$"];'
        "out geom tags;"
    )


def volcanoes(db: str, codes: set[str] | None) -> list[dict]:
    connection = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    rows = connection.execute(
        "select code,name,latitude,longitude from volcano "
        "where latitude is not null and longitude is not null order by code"
    ).fetchall()
    result = [
        {"code": code, "name": name, "latitude": lat, "longitude": lon}
        for code, name, lat, lon in rows
        if codes is None or code in codes
    ]
    return result


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="/tmp/osm", help="Direktori keluaran.")
    parser.add_argument("--db", default="backend/instance/kaldera.db")
    parser.add_argument("--codes", help="Daftar kode dipisah koma; kosong = semua gunung.")
    parser.add_argument("--pause", type=float, default=2.0, help="Jeda antar gunung (detik).")
    args = parser.parse_args()

    codes = {item.strip().upper() for item in args.codes.split(",")} if args.codes else None
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    for volcano in volcanoes(args.db, codes):
        code = volcano["code"]
        target = out / f"{code}.json"
        if target.is_file() and target.stat().st_size > 40:
            print(f"skip {code} {volcano['name']} (sudah ada)", flush=True)
            continue
        print(f"ambil {code} {volcano['name']}", flush=True)
        try:
            payload = overpass(foot_query(volcano["latitude"], volcano["longitude"]))
        except RuntimeError as exc:
            print(f"  gagal: {exc}", flush=True)
            continue
        target.write_text(json.dumps(payload))
        elements = len(payload.get("elements") or [])
        print(f"  {elements} way jalur kaki", flush=True)
        if elements == 0:
            # Tanpa jalur kaki OSM: simpan jalan akses untuk rute pendekatan.
            try:
                access = overpass(access_query(volcano["latitude"], volcano["longitude"]))
                (out / f"{code}.access.json").write_text(json.dumps(access))
                print(f"  {len(access.get('elements') or [])} way akses", flush=True)
            except RuntimeError as exc:
                print(f"  akses gagal: {exc}", flush=True)
        time.sleep(max(0.0, args.pause))
    return 0


if __name__ == "__main__":
    sys.exit(main())
