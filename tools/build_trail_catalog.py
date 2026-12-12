"""Bangun katalog jalur `data/trails/catalog.json` dari ekstrak Overpass.

Dipakai sekali saat menyiapkan rilis (butuh jaringan ke Overpass + Open-Meteo
Elevation). Hasilnya berkas JSON yang ikut repo, jadi `flask seed-trails` bisa
dijalankan tanpa jaringan dan tanpa memanggil API pihak ketiga.

    python tools/build_trail_catalog.py --osm /tmp/osm --out backend/data/trails/catalog.json
"""

from __future__ import annotations

import argparse
import json
import math
import random
import sqlite3
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

HIGHWAY = {"path", "footway", "steps", "track"}
HIKING_WORDS = (
    "jalur",
    "pendakian",
    "hiking",
    "hike",
    "trek",
    "trekking",
    "trail",
    "track",
    "rute",
    "route",
    "summit",
    "puncak",
    "via",
    "gunung",
)
MAX_TRAILS = 3
MAX_POINTS = 220
SUMMIT_TOLERANCE_M = 3500.0
# Ujung way OSM yang bersambung dianggap satu jalur; satu jalur pendakian
# sering dipecah menjadi banyak way.
JOIN_TOLERANCE_M = 60.0
# Batas panjang hasil penyambungan agar dua jalur berbeda tidak tercampur.
MAX_ROUTE_KM = 30.0


def haversine_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1 = a
    lat2, lon2 = b
    radius = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = phi2 - phi1
    d_lambda = math.radians(lon2 - lon1)
    h = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(h))


def simplify(points: list[list[float]], tolerance_m: float = 8.0) -> list[list[float]]:
    """Douglas-Peucker pada koordinat lat/lon (meter perkiraan)."""
    if len(points) <= 2:
        return points

    def perp(point, start, end) -> float:
        if start == end:
            return haversine_m((point[0], point[1]), (start[0], start[1]))
        # proyeksi lokal datar dalam meter
        lat0 = math.radians(start[0])
        scale = 111_320.0
        px = (point[1] - start[1]) * math.cos(lat0) * scale
        py = (point[0] - start[0]) * scale
        ex = (end[1] - start[1]) * math.cos(lat0) * scale
        ey = (end[0] - start[0]) * scale
        length = math.hypot(ex, ey)
        if length == 0:
            return math.hypot(px, py)
        cross = abs(px * ey - py * ex) / length
        return cross

    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        start, end = stack.pop()
        best, best_index = 0.0, -1
        for index in range(start + 1, end):
            distance = perp(points[index], points[start], points[end])
            if distance > best:
                best, best_index = distance, index
        if best_index != -1 and best > tolerance_m:
            keep[best_index] = True
            stack.append((start, best_index))
            stack.append((best_index, end))
    return [point for point, flag in zip(points, keep) if flag]


def thin(points: list[list[float]], limit: int = MAX_POINTS) -> list[list[float]]:
    if len(points) <= limit:
        return points
    stride = len(points) / (limit - 1)
    out = [points[0]]
    for index in range(1, limit - 1):
        out.append(points[min(len(points) - 1, int(index * stride))])
    out.append(points[-1])
    return out


def elevation_batch(coords: list[tuple[float, float]]) -> list[float | None]:
    if not coords:
        return []
    lat = ",".join(f"{point[0]:.5f}" for point in coords)
    lon = ",".join(f"{point[1]:.5f}" for point in coords)
    url = f"https://api.open-meteo.com/v1/elevation?latitude={lat}&longitude={lon}"
    for attempt in range(2):
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                payload = json.loads(response.read().decode("utf-8"))
            values = payload.get("elevation") or []
            if len(values) == len(coords):
                return [None if value is None else float(value) for value in values]
        except Exception as exc:  # noqa: BLE001 - retry lalu beri None
            print("  elevation error", type(exc).__name__, flush=True)
        time.sleep(1.5 + attempt)
    return [None] * len(coords)


def enrich_elevation(points: list[list[float]]) -> list[list[float]]:
    """Sampel elevasi maksimal 90 titik lalu interpolasi linear."""
    if len(points) < 2:
        return points
    count = min(90, len(points))
    stride = (len(points) - 1) / (count - 1) if count > 1 else 1
    sample_indexes = [round(index * stride) for index in range(count)]
    sample_coords = [(points[index][0], points[index][1]) for index in sample_indexes]
    values = elevation_batch(sample_coords)
    known = [(idx, val) for idx, val in zip(sample_indexes, values) if val is not None]
    if not known:
        return points

    def lookup(index: int) -> float:
        if index <= known[0][0]:
            return known[0][1]
        if index >= known[-1][0]:
            return known[-1][1]
        for (i0, v0), (i1, v1) in zip(known, known[1:]):
            if i0 <= index <= i1:
                if i1 == i0:
                    return v0
                ratio = (index - i0) / (i1 - i0)
                return v0 + (v1 - v0) * ratio
        return known[-1][1]

    return [[point[0], point[1], round(lookup(index), 1)] for index, point in enumerate(points)]


def descent_ascent(points: list[list[float]]) -> float:
    if len(points) < 2 or len(points[0]) < 3:
        return 0.0
    smoothed = []
    window = 3
    for index in range(len(points)):
        lo = max(0, index - window)
        hi = min(len(points), index + window + 1)
        vals = [p[2] for p in points[lo:hi] if len(p) > 2 and p[2] is not None]
        smoothed.append(sum(vals) / len(vals) if vals else None)
    gain = 0.0
    for previous, current in zip(smoothed, smoothed[1:]):
        if previous is None or current is None:
            continue
        gain += max(0.0, current - previous)
    return round(gain, 1)


def length_km(points: list[list[float]]) -> float:
    total = 0.0
    for a, b in zip(points, points[1:]):
        total += haversine_m((a[0], a[1]), (b[0], b[1]))
    return round(total / 1000, 2)


def normalize_name(name: str) -> str:
    text = name.lower().strip()
    for word in ("jalur pendakian", "jalur", "hiking trail", "trail", "track", "rute"):
        text = text.replace(word, " ")
    return " ".join(text.split())


def stitch_ways(
    rows: list[dict], summit: tuple[float, float], tolerance_m: float = JOIN_TOLERANCE_M
) -> list[dict]:
    """Gabungkan way OSM yang ujungnya bersambung menjadi jalur menerus.

    OSM memecah satu jalur pendakian menjadi banyak way. Tanpa penyambungan,
    setiap way muncul sebagai "jalur" sendiri yang hanya sebagian (mis. 0,6 km
    dengan tanjakan 0 m). Di sini way disambung ujung-ke-ujung sampai tidak ada
    way lain yang menempel, dengan batas panjang agar tidak menggabungkan jalur
    yang berbeda.
    """
    pending = [dict(row) for row in rows]
    chains: list[dict] = []
    while pending:
        seed = pending.pop(0)
        points = [list(point) for point in seed["points"]]
        names = [seed["name"]] if seed["name"] else []
        named = seed["named_hiking"]
        sac = seed["sac_scale"]
        osm_ids = [seed["osm_id"]]
        grew = True
        while grew and length_km(points) <= MAX_ROUTE_KM:
            grew = False
            for index, row in enumerate(pending):
                other = [list(point) for point in row["points"]]
                if haversine_m(points[-1], other[0]) <= tolerance_m:
                    points.extend(other[1:])
                elif haversine_m(points[-1], other[-1]) <= tolerance_m:
                    points.extend(list(reversed(other))[1:])
                elif haversine_m(points[0], other[-1]) <= tolerance_m:
                    points = other[:-1] + points
                elif haversine_m(points[0], other[0]) <= tolerance_m:
                    points = list(reversed(other))[:-1] + points
                else:
                    continue
                pending.pop(index)
                if row["name"]:
                    names.append(row["name"])
                named = named or row["named_hiking"]
                sac = sac or row["sac_scale"]
                osm_ids.append(row["osm_id"])
                grew = True
                break
        distances = [haversine_m((point[0], point[1]), summit) for point in points]
        nearest = min(distances)
        chains.append(
            {
                "osm_id": osm_ids[0],
                "osm_ids": osm_ids,
                "name": max(names, key=len) if names else "",
                "named_hiking": named,
                "sac_scale": sac,
                "points": points,
                "nearest_m": nearest,
                "nearest_index": distances.index(nearest),
                "length_m": haversine_m(
                    (points[0][0], points[0][1]), (points[-1][0], points[-1][1])
                ),
            }
        )
    return chains


def candidates(payload: dict, summit: tuple[float, float]) -> list[dict]:
    out = []
    for element in payload.get("elements") or []:
        tags = element.get("tags") or {}
        if tags.get("highway") not in HIGHWAY:
            continue
        geometry = element.get("geometry") or []
        points = [
            [float(point["lat"]), float(point["lon"])]
            for point in geometry
            if point.get("lat") is not None and point.get("lon") is not None
        ]
        if len(points) < 2:
            continue
        distances = [haversine_m((p[0], p[1]), summit) for p in points]
        nearest = min(distances)
        nearest_index = distances.index(nearest)
        if nearest > SUMMIT_TOLERANCE_M:
            continue
        name = tags.get("name") or ""
        named_hiking = bool(name) and any(word in name.lower() for word in HIKING_WORDS)
        out.append(
            {
                "osm_id": f"way/{element.get('id')}",
                "name": name,
                "named_hiking": named_hiking,
                "sac_scale": tags.get("sac_scale"),
                "points": points,
                "nearest_m": nearest,
                "nearest_index": nearest_index,
                "length_m": haversine_m(
                    (points[0][0], points[0][1]), (points[-1][0], points[-1][1])
                ),
            }
        )
    return out


def derived_entry(volcano: dict, access: dict, with_elevation: bool = False) -> list[dict]:
    """Rute pendekatan dari akses jalan terdekat ke puncak (garis lurus).

    Dipakai hanya bila OSM tidak memetakan jalur kaki sama sekali. Garis ini
    BUKAN jalur pendakian: nama dan sumbernya menyatakan itu eksplisit.
    """
    summit = (volcano["latitude"], volcano["longitude"])
    # Pilih akses jalan yang jaraknya wajar untuk titik awal pendakian
    # (≈4 km dari puncak); jalan yang menempel puncak tidak informatif.
    best = None
    for element in access.get("elements") or []:
        for point in element.get("geometry") or []:
            lat, lon = point.get("lat"), point.get("lon")
            if lat is None or lon is None:
                continue
            distance = haversine_m((float(lat), float(lon)), summit)
            if not 800 <= distance <= 14000:
                continue
            score = abs(distance - 4000)
            if best is None or score < best[0]:
                best = (score, distance, float(lat), float(lon))
    if best is None:
        return []
    # Sampel 24 titik agar profil elevasi punya resolusi cukup.
    steps = 24
    points = [
        [best[2] + (summit[0] - best[2]) * index / steps, best[3] + (summit[1] - best[3]) * index / steps]
        for index in range(steps + 1)
    ]
    if with_elevation:
        points = enrich_elevation(points)
    return [
        {
            "name": f"Rute pendekatan {volcano['name']} (estimasi garis lurus)",
            "kind": "derived",
            "geometry": [[round(p[0], 5), round(p[1], 5)] + ([p[2]] if len(p) > 2 else []) for p in points],
            "distance_km": length_km(points),
            "ascent_m": descent_ascent(points),
            "osm_ids": [],
            "sac_scale": None,
            "access_offset_km": round(best[1] / 1000, 2),
        }
    ]


def build_entry(volcano: dict, payload: dict, access: dict | None = None, with_elevation: bool = False) -> list[dict]:
    summit = (volcano["latitude"], volcano["longitude"])
    rows = stitch_ways(candidates(payload, summit), summit)
    if not rows:
        return derived_entry(volcano, access or {}, with_elevation)

    rows.sort(
        key=lambda row: (
            0 if row["named_hiking"] else 1,
            row["nearest_m"],
            -row["length_m"],
        )
    )
    selected: list[dict] = []
    seen: set[str] = set()
    for row in rows:
        key = normalize_name(row["name"]) or row["osm_id"]
        if key in seen:
            continue
        seen.add(key)
        selected.append(row)
        if len(selected) >= MAX_TRAILS:
            break

    trails = []
    for row in selected:
        points = [list(point) for point in row["points"]]
        # Arahkan dari titik terjauh menuju puncak.
        if row["nearest_index"] < len(points) / 2:
            points.reverse()
        # Sambungkan ke puncak hanya bila jaraknya wajar (<=1,5 km). Lebih dari
        # itu berarti jalur OSM memang belum lengkap: biarkan geometri asli.
        if 200 < row["nearest_m"] <= 1500:
            points.append([summit[0], summit[1]])
        points = thin(simplify(points), MAX_POINTS)
        if len(points) < 2:
            continue
        if length_km(points) < 0.4:
            continue
        if with_elevation:
            points = enrich_elevation(points)
        kind = "osm" if row["named_hiking"] else "osm_unnamed"
        name = row["name"] or f"Rute OSM {volcano['name']}"
        trails.append(
            {
                "name": name,
                "kind": kind,
                "geometry": [[round(p[0], 5), round(p[1], 5)] + ([p[2]] if len(p) > 2 else []) for p in points],
                "distance_km": length_km(points),
                "ascent_m": descent_ascent(points),
                "osm_ids": [row["osm_id"]],
                "sac_scale": row["sac_scale"],
            }
        )
    if not trails:
        return derived_entry(volcano, access or {}, with_elevation)
    return trails


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--osm", required=True, help="Direktori berisi <CODE>.json")
    parser.add_argument("--db", default="backend/instance/kaldera.db")
    parser.add_argument("--out", default="backend/data/trails/catalog.json")
    parser.add_argument(
        "--elevation",
        action="store_true",
        help="Sampel elevasi Open-Meteo (butuh kuota). Bila mati, elevasi diisi DEMNAS saat seed.",
    )
    args = parser.parse_args()

    connection = sqlite3.connect(f"file:{args.db}?mode=ro", uri=True)
    volcanoes = [
        {
            "code": row[0],
            "name": row[1],
            "latitude": row[2],
            "longitude": row[3],
            "elevation_m": row[4],
        }
        for row in connection.execute(
            "select code,name,latitude,longitude,elevation_m from volcano "
            "where latitude is not null and longitude is not null order by code"
        )
    ]
    osm_dir = Path(args.osm)
    entries = []
    for volcano in volcanoes:
        path = osm_dir / f"{volcano['code']}.json"
        if not path.is_file():
            print("skip (tanpa data)", volcano["code"], volcano["name"], flush=True)
            continue
        payload = json.loads(path.read_text())
        access_path = osm_dir / f"{volcano['code']}.access.json"
        access_path2 = osm_dir / f"{volcano['code']}.access2.json"
        access = json.loads(access_path.read_text()) if access_path.is_file() else None
        if access_path2.is_file():
            extra = json.loads(access_path2.read_text())
            if access is None:
                access = extra
            else:
                access = {"elements": (access.get("elements") or []) + (extra.get("elements") or [])}
        trails = build_entry(volcano, payload, access, with_elevation=args.elevation)
        if not trails:
            print("skip (tanpa jalur)", volcano["code"], volcano["name"], flush=True)
            continue
        entries.append(
            {
                "code": volcano["code"],
                "name": volcano["name"],
                "trails": trails,
            }
        )
        print(
            f"OK {volcano['code']} {volcano['name']} jalur={len(trails)} "
            + " ".join(f"[{t['name'][:28]} {t['distance_km']}km +{t['ascent_m']}m]" for t in trails),
            flush=True,
        )

    catalog = {
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "attribution": "© OpenStreetMap contributors (ODbL 1.0)",
        "elevation_source": "Open-Meteo Elevation API (SRTM/Copernicus DEM)",
        "version": "osm-2026.12",
        "volcanoes": entries,
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")))
    print(f"\n{len(entries)} gunung, {sum(len(e['trails']) for e in entries)} jalur -> {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
