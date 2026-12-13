"""Tile terrain RGB untuk MapLibre 3D.

Sumber utama: **DEMNAS** (Badan Informasi Geospasial) melalui ArcGIS
ImageServer, dibaca sebagai float32 meter lalu dikemas ke PNG terrarium.
DEMNAS tidak menutup seluruh wilayah (mis. sebagian selat/laut dan beberapa
pulau kecil mengembalikan nodata); untuk tile seperti itu dipakai layanan
terrarium global sebagai cadangan dan tile ditandai di header respons.

Tidak ada layer status gunung di sini: ini murni visualisasi medan.
"""

from __future__ import annotations

import math
import struct
import zlib
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
from flask import Blueprint, Response, current_app

from ..extensions import limiter
from ..http import client as http_client
from ..utils import error

bp = Blueprint("terrain", __name__)

DEMNAS_EXPORT = (
    "https://geoservices.big.go.id/raster/rest/services/DEMNAS/"
    "DEM_Indonesia/ImageServer/exportImage"
)
FALLBACK_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
DEMNAS_ATTRIBUTION = "DEMNAS, Badan Informasi Geospasial (BIG)"
FALLBACK_ATTRIBUTION = "Terrain Tiles (Mapzen/AWS, SRTM)"
MIN_ZOOM = 5
MAX_ZOOM = 14
NODATA = 1.0e30
MIN_VALID_RATIO = 0.25


def _tile_bounds(z: int, x: int, y: int) -> tuple[float, float, float, float]:
    n = 2.0**z
    lon_left = x / n * 360.0 - 180.0
    lon_right = (x + 1) / n * 360.0 - 180.0
    lat_top = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))
    lat_bottom = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + 1) / n))))
    return lon_left, lat_bottom, lon_right, lat_top


def _read_float_tiff(payload: bytes) -> np.ndarray:
    """Baca TIFF float32 single-band (strip maupun tile) tanpa dependensi."""
    if payload[:2] == b"II":
        endian = "<"
    elif payload[:2] == b"MM":
        endian = ">"
    else:
        raise ValueError("Bukan TIFF")
    magic, ifd = struct.unpack(endian + "HI", payload[2:8])
    if magic != 42:
        raise ValueError("TIFF tidak didukung")
    count = struct.unpack(endian + "H", payload[ifd : ifd + 2])[0]
    tags: dict[int, tuple[int, int, bytes]] = {}
    type_size = {1: 1, 2: 1, 3: 2, 4: 4, 11: 4, 12: 8}
    for index in range(count):
        entry = ifd + 2 + index * 12
        tag, kind, items = struct.unpack(endian + "HHI", payload[entry : entry + 8])
        size = type_size.get(kind, 0) * items
        if size <= 4:
            raw = payload[entry + 8 : entry + 8 + size]
        else:
            offset = struct.unpack(endian + "I", payload[entry + 8 : entry + 12])[0]
            raw = payload[offset : offset + size]
        tags[tag] = (kind, items, raw)

    width = struct.unpack(endian + "H", tags[256][2])[0]
    height = struct.unpack(endian + "H", tags[257][2])[0]
    bits = struct.unpack(endian + "H", tags[258][2])[0]
    compression = struct.unpack(endian + "H", tags[259][2])[0]
    sample_format = struct.unpack(endian + "H", tags[339][2])[0] if 339 in tags else 1
    if bits != 32 or compression != 1 or sample_format != 3:
        raise ValueError("Format TIFF DEMNAS tidak dikenali")

    if 322 in tags:
        tile_width = struct.unpack(endian + "H", tags[322][2])[0]
        tile_height = struct.unpack(endian + "H", tags[323][2])[0]
        offsets = struct.unpack(endian + "I" * tags[324][1], tags[324][2])
        counts = struct.unpack(endian + "I" * tags[325][1], tags[325][2])
        buffer = np.empty((height, width), dtype=np.float32)
        across = math.ceil(width / tile_width)
        if len(offsets) < across * math.ceil(height / tile_height):
            raise ValueError("Jumlah tile TIFF DEMNAS tidak sesuai")
        for index, (offset, count) in enumerate(zip(offsets, counts)):
            chunk = np.frombuffer(payload[offset : offset + count], dtype=endian + "f4")
            if chunk.size != tile_width * tile_height:
                raise ValueError("Ukuran tile TIFF DEMNAS tidak sesuai")
            row = (index // across) * tile_height
            col = (index % across) * tile_width
            buffer[row : row + tile_height, col : col + tile_width] = chunk.reshape(
                tile_height, tile_width
            )
        return buffer

    offsets = struct.unpack(endian + "I" * tags[324][1], tags[324][2])
    counts = struct.unpack(endian + "I" * tags[325][1], tags[325][2])
    buffer = np.empty(width * height, dtype=np.float32)
    row_cursor = 0
    for offset, count in zip(offsets, counts):
        chunk = np.frombuffer(payload[offset : offset + count], dtype=endian + "f4")
        rows = min(chunk.size // width, height - row_cursor)
        if rows <= 0:
            break
        buffer[row_cursor * width : (row_cursor + rows) * width] = chunk[: rows * width]
        row_cursor += rows
    return buffer.reshape(height, width)


def _resample(elevation: np.ndarray, size: int = 256) -> np.ndarray:
    """Samakan ukuran tile; DEMNAS kadang mengembalikan piksel <256."""
    height, width = elevation.shape
    if (height, width) == (size, size):
        return elevation
    rows = np.clip((np.arange(size) * height / size).astype(int), 0, height - 1)
    cols = np.clip((np.arange(size) * width / size).astype(int), 0, width - 1)
    return elevation[np.ix_(rows, cols)]


def _clean(elevation: np.ndarray) -> tuple[np.ndarray, float]:
    """Ganti nodata dengan 0 dan laporkan rasio piksel valid."""
    values = np.asarray(elevation, dtype=np.float64)
    valid = np.isfinite(values) & (np.abs(values) < NODATA) & (values > -500.0) & (values < 9000.0)
    ratio = float(valid.mean()) if values.size else 0.0
    cleaned = np.where(valid, values, 0.0)
    return cleaned, ratio


def _terrarium_png(elevation: np.ndarray) -> bytes:
    height, width = elevation.shape
    values = np.clip(np.nan_to_num(elevation, nan=0.0, posinf=0.0, neginf=0.0), -100.0, 9000.0)
    shifted = np.clip(values + 32768.0, 0.0, 65535.999)
    red = np.floor(shifted / 256.0).astype(np.uint8)
    green = np.floor(shifted % 256.0).astype(np.uint8)
    blue = np.floor((shifted - np.floor(shifted)) * 256.0).astype(np.uint8)
    pixels = np.stack((red, green, blue), axis=-1).tobytes()

    raw = bytearray()
    stride = width * 3
    for row in range(height):
        raw.append(0)
        raw.extend(pixels[row * stride : (row + 1) * stride])

    def chunk(kind: bytes, body: bytes) -> bytes:
        return (
            struct.pack(">I", len(body))
            + kind
            + body
            + struct.pack(">I", zlib.crc32(kind + body) & 0xFFFFFFFF)
        )

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(bytes(raw), 6))
        + chunk(b"IEND", b"")
    )


def _cache_path(z: int, x: int, y: int) -> Path:
    root = Path(current_app.config["DATA_DIR"]) / "terrain" / "demnas"
    return root / str(z) / str(x) / f"{y}.png"


def _serve_cache(path: Path, source: str) -> Response | None:
    if not path.is_file():
        return None
    response = current_app.response_class(path.read_bytes(), mimetype="image/png")
    response.headers["Cache-Control"] = "public, max-age=2592000, immutable"
    response.headers["X-Terrain-Source"] = source
    return response


def _fetch_demnas(z: int, x: int, y: int) -> tuple[bytes, float] | None:
    left, bottom, right, top = _tile_bounds(z, x, y)
    params = {
        "bbox": f"{left},{bottom},{right},{top}",
        "bboxSR": "4326",
        "imageSR": "4326",
        "size": "256,256",
        "format": "tiff",
        "pixelType": "F32",
        "interpolation": "RSP_BilinearInterpolation",
        "adjustAspectRatio": "false",
        "f": "image",
    }
    response = http_client().get(
        DEMNAS_EXPORT, params=params, timeout=20.0, headers={"Accept": "image/tiff"}
    )
    response.raise_for_status()
    elevations = _resample(_read_float_tiff(response.content), 256)
    cleaned, ratio = _clean(elevations)
    if ratio < MIN_VALID_RATIO:
        return None
    return _terrarium_png(cleaned), ratio


def _fetch_fallback(z: int, x: int, y: int) -> bytes:
    response = http_client().get(
        FALLBACK_TILES.format(z=z, x=x, y=y), timeout=20.0, headers={"Accept": "image/png"}
    )
    response.raise_for_status()
    return response.content


@bp.get("/api/terrain/demnas/<int:z>/<int:x>/<int:y>.png")
@limiter.limit("600 per hour")
def demnas_tile(z: int, x: int, y: int):
    """Tile terrarium 256px: DEMNAS lebih dulu, cadangan terrarium global."""
    if not (MIN_ZOOM <= z <= MAX_ZOOM):
        return error("Zoom terrain di luar rentang yang didukung.", 404)
    limit = 2**z
    if not (0 <= x < limit and 0 <= y < limit):
        return error("Koordinat tile terrain tidak valid.", 404)

    cached = _serve_cache(_cache_path(z, x, y), DEMNAS_ATTRIBUTION)
    if cached is not None:
        return cached

    source = DEMNAS_ATTRIBUTION
    png: bytes | None = None
    try:
        result = _fetch_demnas(z, x, y)
        if result is not None:
            png, _ratio = result
    except Exception as exc:  # noqa: BLE001 - sumber eksternal; jangan jatuhkan app
        current_app.logger.warning("DEMNAS gagal z=%s x=%s y=%s: %s", z, x, y, exc)

    if png is None:
        try:
            png = _fetch_fallback(z, x, y)
            source = FALLBACK_ATTRIBUTION
        except Exception as exc:  # noqa: BLE001
            current_app.logger.warning("Terrain cadangan gagal z=%s x=%s y=%s: %s", z, x, y, exc)
            return error("Tile terrain tidak tersedia.", 502)

    path = _cache_path(z, x, y)
    try:
        # Tulis ke berkas sementara lalu ganti atomik, supaya tile setengah jadi
        # tidak pernah tersaji ke klien lain.
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix(".tmp")
        temp.write_bytes(png)
        temp.replace(path)
    except OSError:
        current_app.logger.warning("Gagal menulis cache terrain %s", path)

    response = current_app.response_class(png, mimetype="image/png")
    response.headers["Cache-Control"] = "public, max-age=2592000, immutable"
    response.headers["X-Terrain-Source"] = source
    response.headers["X-Terrain-Generated"] = datetime.now(UTC).isoformat(timespec="seconds")
    return response
