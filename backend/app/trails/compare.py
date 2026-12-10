"""Perbandingan jalur berdampingan (F4).

Sengaja TANPA skor tunggal. Setiap faktor ditampilkan terpisah supaya pendaki
membaca trade-off-nya sendiri, dan tidak ada kesan "jalur paling aman".
"""

from __future__ import annotations

from .exposure import points_from_rows, summarize


def estimate_hours(distance_km: float | None, ascent_m: float | None) -> float | None:
    """Naismith sederhana: 4 km/jam datar + 600 m tanjakan per jam."""
    if distance_km is None and ascent_m is None:
        return None
    hours = (distance_km or 0) / 4.0 + (ascent_m or 0) / 600.0
    return round(hours, 1)


def build_row(trail, evacuation_count: int = 0, crater=None) -> dict:
    points = points_from_rows(trail.exposure_points.order_by("point_index").all())
    exposure = summarize(points, crater=crater)
    return {
        "trail_id": trail.id,
        "name": trail.name,
        "mountain": trail.mountain.name if trail.mountain else None,
        "distance_km": trail.distance_km,
        "ascent_m": trail.ascent_m,
        "estimated_hours": estimate_hours(trail.distance_km, trail.ascent_m),
        "exposure": exposure,
        "facilities": evacuation_count,
        "closed_by_manager": bool(trail.closed_by_manager),
        "data_source": trail.data_source,
        "verified_at": trail.verified_at.isoformat() if trail.verified_at else None,
    }


def compare(trails: list, evacuation_counts: dict[int, int] | None = None,
            craters: dict[int, tuple[float, float]] | None = None) -> dict:
    counts = evacuation_counts or {}
    craters = craters or {}
    rows = [
        build_row(trail, counts.get(trail.id, 0), crater=craters.get(trail.mountain_id))
        for trail in trails
    ]
    return {
        "trails": rows,
        "note": "Perbandingan faktor per jalur. Tidak ada skor tunggal dan tidak "
                "ada label jalur paling aman.",
    }
