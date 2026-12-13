"""Sampling elevasi jalur dari tile DEMNAS lokal (terrarium PNG).

Tile diambil lewat fungsi terrain yang sudah ada (DEMNAS BIG, cadangan SRTM)
dan disimpan di cache `DATA_DIR/terrain/demnas`, jadi pengisian elevasi jalur
tidak menambah panggilan ke pihak ketiga. Dipakai CLI `enrich-trails`; bila
tile tidak tersedia, fungsi mengembalikan `None` dan UI memakai interpolasi.
"""

from __future__ import annotations

import math
import struct
import zlib

import numpy as np


def decode_png_rgb(payload: bytes) -> np.ndarray:
    """Decode PNG 8-bit RGB/RGBA tanpa dependensi eksternal.

    Hanya mendukung mode yang dipakai tile terrarium (non-interlaced, 8 bit).
    """
    if payload[:8] != b"\x89PNG\r\n\x1a\n":
        raise ValueError("Bukan PNG.")
    offset = 8
    header: tuple[int, int, int, int] | None = None
    data = bytearray()
    while offset + 8 <= len(payload):
        (length,) = struct.unpack(">I", payload[offset : offset + 4])
        kind = payload[offset + 4 : offset + 8]
        chunk = payload[offset + 8 : offset + 8 + length]
        offset += 12 + length
        if kind == b"IHDR":
            width, height, depth, color = struct.unpack(">IIBB", chunk[:10])
            interlace = chunk[12]
            if depth != 8 or color not in (2, 6) or interlace != 0:
                raise ValueError("Format PNG tidak didukung.")
            header = (width, height, color, 0)
        elif kind == b"IDAT":
            data.extend(chunk)
        elif kind == b"IEND":
            break
    if header is None:
        raise ValueError("IHDR tidak ditemukan.")
    width, height, color, _ = header
    channels = 3 if color == 2 else 4
    raw = zlib.decompress(bytes(data))
    stride = width * channels
    out = np.zeros((height, stride), dtype=np.uint8)
    previous = np.zeros(stride, dtype=np.int16)
    pos = 0
    bpp = channels
    for row in range(height):
        filter_type = raw[pos]
        pos += 1
        line = np.frombuffer(raw[pos : pos + stride], dtype=np.uint8).astype(np.int16)
        pos += stride
        if filter_type == 0:
            recon = line
        elif filter_type == 1:
            recon = line.copy()
            for index in range(bpp, stride):
                recon[index] = (recon[index] + recon[index - bpp]) & 0xFF
        elif filter_type == 2:
            recon = (line + previous) & 0xFF
        elif filter_type == 3:
            recon = line.copy()
            for index in range(stride):
                left = recon[index - bpp] if index >= bpp else 0
                recon[index] = (recon[index] + ((left + previous[index]) >> 1)) & 0xFF
        elif filter_type == 4:
            recon = line.copy()
            for index in range(stride):
                left = int(recon[index - bpp]) if index >= bpp else 0
                up = int(previous[index])
                up_left = int(previous[index - bpp]) if index >= bpp else 0
                p = left + up - up_left
                pa, pb, pc = abs(p - left), abs(p - up), abs(p - up_left)
                pred = left if pa <= pb and pa <= pc else (up if pb <= pc else up_left)
                recon[index] = (recon[index] + pred) & 0xFF
        else:
            raise ValueError(f"Filter PNG tidak dikenal: {filter_type}")
        out[row] = recon.astype(np.uint8)
        previous = recon
    return out.reshape(height, width, channels)


def terrarium_height(rgb: np.ndarray) -> np.ndarray:
    red = rgb[..., 0].astype(np.float64)
    green = rgb[..., 1].astype(np.float64)
    blue = rgb[..., 2].astype(np.float64)
    return (red * 256.0 + green + blue / 256.0) - 32768.0


def tile_of(lat: float, lon: float, zoom: int) -> tuple[int, int, int, int]:
    n = 2**zoom
    x = (lon + 180.0) / 360.0 * n
    lat_rad = math.radians(lat)
    y = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    tile_x, tile_y = int(x), int(y)
    px = int((x - tile_x) * 256)
    py = int((y - tile_y) * 256)
    return tile_x, tile_y, min(255, px), min(255, py)


def sample_points(points: list[list[float]], zoom: int = 12) -> list[float | None]:
    """Elevasi (meter) untuk setiap [lat, lon]; `None` bila tile tidak tersedia."""
    from ..api.terrain import _cache_path, _fetch_demnas, _read_float_tiff  # noqa: PLC2701

    tiles: dict[tuple[int, int], np.ndarray | None] = {}
    heights: list[float | None] = []
    for point in points:
        lat, lon = float(point[0]), float(point[1])
        tile_x, tile_y, px, py = tile_of(lat, lon, zoom)
        key = (tile_x, tile_y)
        if key not in tiles:
            tiles[key] = _load_tile(zoom, tile_x, tile_y, _cache_path, _fetch_demnas, _read_float_tiff)
        grid = tiles[key]
        if grid is None:
            heights.append(None)
            continue
        try:
            heights.append(float(grid[py, px]))
        except IndexError:
            heights.append(None)
    return heights


_TILE_CACHE: dict[tuple[int, int, int], np.ndarray | None] = {}


def _load_tile(zoom, tile_x, tile_y, cache_path, fetch, read_tiff):
    key = (zoom, tile_x, tile_y)
    if key in _TILE_CACHE:
        return _TILE_CACHE[key]
    grid = _read_tile(zoom, tile_x, tile_y, cache_path, fetch)
    _TILE_CACHE[key] = grid
    return grid


def _read_tile(zoom, tile_x, tile_y, cache_path, fetch):
    tile_path = cache_path(zoom, tile_x, tile_y)
    try:
        if tile_path.is_file():
            payload = tile_path.read_bytes()
        else:
            result = fetch(zoom, tile_x, tile_y)
            if result is None:
                return None
            payload, _ratio = result
        return terrarium_height(decode_png_rgb(payload))
    except Exception:  # noqa: BLE001 - tile rusak/tidak tersedia: pakai interpolasi
        return None