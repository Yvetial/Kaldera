"""Ringkasan paparan jalur terhadap KRB (F3/F4).

Input adalah titik-titik hasil pra-hitung `my-location` yang disimpan di tabel
`trail_exposure`. Persentase dihitung dari panjang segmen, bukan jumlah titik,
supaya jalur yang rapat di satu bagian tidak mendominasi.
"""

from __future__ import annotations

from collections import defaultdict

from ..utils import haversine_m


def summarize(points: list[dict], crater: tuple[float, float] | None = None) -> dict:
    tolerance = 1.0  # meter: poin duplikat diabaikan
    total = 0.0
    by_level: dict[int, float] = defaultdict(float)

    for first, second in zip(points, points[1:]):
        try:
            distance = haversine_m(
                float(first["lat"]), float(first["lon"]),
                float(second["lat"]), float(second["lon"]),
            )
        except (KeyError, TypeError, ValueError):
            continue
        if distance < tolerance:
            continue
        total += distance
        level = first.get("krb_level")
        by_level[int(level) if level is not None else 0] += distance

    percentages = {
        f"krb_{level}": round(distance / total * 100, 1) if total else 0.0
        for level, distance in sorted(by_level.items())
    }

    zones = sorted(
        {point.get("ground_movement_zone") for point in points if point.get("ground_movement_zone")}
    )
    nearest = None
    if crater and points:
        nearest = min(
            (
                haversine_m(float(point["lat"]), float(point["lon"]), crater[0], crater[1])
                for point in points
                if point.get("lat") is not None and point.get("lon") is not None
            ),
            default=None,
        )

    max_level = max(by_level, default=0)
    return {
        "total_length_km": round(total / 1000, 2),
        "percent_by_krb": percentages,
        "max_krb_level": max_level,
        "ground_movement_zones": zones,
        "distance_to_crater_m": round(nearest) if nearest is not None else None,
        "point_count": len(points),
    }


def points_from_rows(rows) -> list[dict]:
    return [
        {
            "lat": row.latitude,
            "lon": row.longitude,
            "krb_level": row.krb_level,
            "ground_movement_zone": row.ground_movement_zone,
            "earthquake_zone": row.earthquake_zone,
            "tsunami_zone": row.tsunami_zone,
        }
        for row in rows
    ]
