"""Latar topografi share card KALDERA dari tile DEMNAS (BIG).

Mengambil mosaic tile terrarium lewat proxy backend, menyusun hillshade +
kontur, lalu menyimpan PNG siap pakai untuk template share card.
Open data: DEMNAS, Badan Informasi Geospasial (BIG).
"""
from __future__ import annotations

import io
import json
import math
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent
API = "http://127.0.0.1:5000/api/terrain/demnas/{z}/{x}/{y}.png"
Z = 14
CENTER_LAT = -7.4690
CENTER_LON = 110.4288
WIDTH = 720
HEIGHT = 1280
SUMMIT = (-7.4548, 110.4397)


def world_px(lat: float, lon: float) -> tuple[float, float]:
    scale = 256 * 2**Z
    x = (lon + 180.0) / 360.0 * scale
    y = (1.0 - math.log(math.tan(math.radians(lat)) + 1.0 / math.cos(math.radians(lat))) / math.pi) / 2.0 * scale
    return x, y


def tile_xy(lat: float, lon: float) -> tuple[int, int]:
    x, y = world_px(lat, lon)
    return int(x // 256), int(y // 256)


def fetch(z: int, x: int, y: int) -> tuple[bytes, int, int] | None:
    for attempt in range(3):
        try:
            with urllib.request.urlopen(API.format(z=z, x=x, y=y), timeout=90) as response:
                return response.read(), x, y
        except Exception as exc:  # noqa: BLE001
            if attempt == 2:
                print("gagal", x, y, exc)
                return None
    return None


def decode(blob: bytes) -> np.ndarray:
    image = np.asarray(Image.open(io.BytesIO(blob)).convert("RGB"), dtype=np.float64)
    return image[..., 0] * 256.0 + image[..., 1] + image[..., 2] / 256.0 - 32768.0


def hillshade(dem: np.ndarray) -> np.ndarray:
    cell = 5.6
    dy, dx = np.gradient(dem, cell)
    slope = np.pi / 2.0 - np.arctan(np.hypot(dx, dy))
    aspect = np.arctan2(-dx, dy)
    azimuth, altitude = math.radians(315.0), math.radians(42.0)
    shade = np.sin(altitude) * np.sin(slope) + np.cos(altitude) * np.cos(slope) * np.cos(azimuth - aspect)
    return np.clip(shade, 0.0, 1.0)
def colorize(dem: np.ndarray, shade: np.ndarray) -> np.ndarray:
    ramp = [
        (0.00, (17, 29, 30)),
        (0.14, (23, 42, 38)),
        (0.34, (33, 55, 45)),
        (0.54, (52, 72, 54)),
        (0.72, (86, 98, 68)),
        (0.86, (132, 136, 100)),
        (1.00, (198, 192, 158)),
    ]
    low, high = float(dem.min()), float(dem.max())
    norm = np.clip((dem - low) / max(high - low, 1.0), 0.0, 1.0)
    out = np.zeros((*dem.shape, 3), dtype=np.float64)
    for index in range(len(ramp) - 1):
        start, a = ramp[index]
        end, b = ramp[index + 1]
        mask = (norm >= start) & (norm <= end)
        t = (norm[mask] - start) / (end - start)
        for channel in range(3):
            out[..., channel][mask] = a[channel] + (b[channel] - a[channel]) * t
    light = 0.42 + np.power(shade, 1.15) * 1.18
    return np.clip(out * light[..., None], 0, 255)


def add_contours(rgb: np.ndarray, dem: np.ndarray) -> np.ndarray:
    band = np.floor(dem / 100.0)
    edge = np.zeros(dem.shape, dtype=bool)
    edge[:-1, :] |= band[:-1, :] != band[1:, :]
    edge[:, :-1] |= band[:, :-1] != band[:, 1:]
    major = np.floor(dem / 500.0)
    major_edge = np.zeros(dem.shape, dtype=bool)
    major_edge[:-1, :] |= major[:-1, :] != major[1:, :]
    major_edge[:, :-1] |= major[:, :-1] != major[:, 1:]
    out = rgb.copy()
    out[edge] = out[edge] * 0.86 + np.array([214, 226, 205]) * 0.14
    out[major_edge] = out[major_edge] * 0.66 + np.array([228, 236, 214]) * 0.34
    return out


def main() -> None:
    cx, cy = world_px(CENTER_LAT, CENTER_LON)
    left_px, top_px = int(cx - WIDTH / 2), int(cy - HEIGHT / 2)
    x0, y0 = left_px // 256, top_px // 256
    x1 = (left_px + WIDTH - 1) // 256
    y1 = (top_px + HEIGHT - 1) // 256
    coords = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    print(f"mengambil {len(coords)} tile z={Z}")
    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(lambda p: fetch(Z, p[0], p[1]), coords))
    mosaic = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), dtype=np.float64)
    for result in results:
        if result is None:
            continue
        blob, tx, ty = result
        mosaic[(ty - y0) * 256 : (ty - y0 + 1) * 256, (tx - x0) * 256 : (tx - x0 + 1) * 256] = decode(blob)
    ox, oy = left_px - x0 * 256, top_px - y0 * 256
    dem = mosaic[oy : oy + HEIGHT, ox : ox + WIDTH]
    if (dem <= -100).mean() > 0.4:
        raise SystemExit("DEMNAS tidak menutup area ini")
    dem = np.where(dem < -50, np.median(dem[dem > -50]), dem)
    kernel = np.array([1.0, 4.0, 6.0, 4.0, 1.0])
    kernel = kernel / kernel.sum()
    padded = np.pad(dem, 2, mode="edge")
    smooth = np.apply_along_axis(lambda row: np.convolve(row, kernel, mode="valid"), 1, padded)
    smooth = np.apply_along_axis(lambda col: np.convolve(col, kernel, mode="valid"), 0, smooth)
    rgb = add_contours(colorize(smooth, hillshade(smooth)), smooth)
    image = Image.fromarray(rgb.astype(np.uint8))
    image.save(ROOT / "terrain-merbabu.png", optimize=True)

    scale = 256 * 2**Z

    def to_px(lat: float, lon: float) -> list[int]:
        px, py = world_px(lat, lon)
        return [round(px - left_px), round(py - top_px)]

    route = {
        "size": [WIDTH, HEIGHT],
        "summit": to_px(*SUMMIT),
        "points": [
            to_px(-7.4830, 110.4180),
            to_px(-7.4770, 110.4215),
            to_px(-7.4725, 110.4250),
            to_px(-7.4680, 110.4290),
            to_px(-7.4625, 110.4330),
            to_px(-7.4585, 110.4362),
            to_px(-7.4548, 110.4397),
        ],
    }
    route["points"] = [[max(24, min(WIDTH - 24, p[0])), max(24, min(HEIGHT - 24, p[1]))] for p in route["points"]]
    (ROOT / "route.json").write_text(json.dumps(route, indent=2), encoding="utf-8")
    print("summit px", route["summit"], "route", route["points"][0], "->", route["points"][-1])


if __name__ == "__main__":
    main()
