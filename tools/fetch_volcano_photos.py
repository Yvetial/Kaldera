"""Ambil foto gunung berlisensi bebas untuk kartu KALDERA.

Sumber: Wikipedia Indonesia (utama) lalu Wikipedia Inggris, dengan metadata
lisensi dari Wikimedia Commons. Hanya berkas berlisensi bebas (CC0/PD/CC BY/
CC BY-SA) yang disimpan; sisanya dilewati dan kartu memakai ilustrasi SVG.

Keluaran:
  frontend/public/volcanoes/<CODE>.webp    foto 640 px (thumbnail Commons)
  frontend/public/volcanoes/credits.json   atribusi per gunung
"""

from __future__ import annotations

import argparse
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

USER_AGENT = "kaldera-volcano-cards/1.0 (https://github.com/kaldera; kaldera@example.org)"
API = {
    "id": "https://id.wikipedia.org/w/api.php",
    "en": "https://en.wikipedia.org/w/api.php",
}
COMMONS = "https://commons.wikimedia.org/w/api.php"
# "Attribution" adalah nama pendek CC BY di Commons; GFDL saja ditolak.
FREE = ("cc0", "public domain", "cc by", "cc-by", "pd-", "attribution")
THUMB_WIDTH = 1200
# Berkas yang bukan foto gunung (peta lokasi, lambang, diagram) ditolak walau
# muncul sebagai gambar utama artikel.
NOT_A_PHOTO = (
    "map", "locator", "topography", "topographic", "diagram", "logo", "flag",
    "coat_of_arms", "location", "peta", "lambang", "god", "deity", "svg",
)


def looks_like_photo(file_name: str) -> bool:
    name = file_name.lower()
    if not name.endswith((".jpg", ".jpeg", ".png")):
        return False
    return not any(word in name for word in NOT_A_PHOTO)
# Nama alternatif untuk gunung yang artikelnya tidak memakai "Gunung <nama>".
ALIASES: dict[str, list[str]] = {
    "DIE": ["Dieng Plateau", "Dataran Tinggi Dieng"],
    "SAN": ["Sangeang Api", "Sangeangapi"],
    "TAR": ["Batu Tara", "Batutara"],
    "WEL": ["Arjuno-Welirang", "Gunung Arjuno", "Gunung Welirang"],
    "TEL": ["Burni Telong", "Bur Ni Telong"],
    "PEU": ["Peuet Sague", "Peut Sague"],
    "LWP": ["Lewotobi", "Lewotobi Perempuan"],
    "WER": ["Werung", "Ile Werung"],
    "BOL": ["Boleng", "Ili Boleng"],
    "LER": ["Lereboleng"],
    "LEW": ["Ili Lewotolok", "Lewotolo", "Ili Lewotolo"],
    "HOB": ["Hobal", "Gunung Hobal"],
    "WER": ["Ile Werung", "Werung"],
}


def api(base: str, params: dict, attempts: int = 4) -> dict:
    """GET ke API MediaWiki dengan backoff saat kena 429."""
    params = {"format": "json", "formatversion": "2", **params}
    url = f"{base}?{urllib.parse.urlencode(params)}"
    delay = 4.0
    for attempt in range(attempts):
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                return json.loads(response.read().decode())
        except urllib.error.HTTPError as exc:
            if exc.code != 429 or attempt == attempts - 1:
                raise
            wait = float(exc.headers.get("Retry-After") or delay)
            print(f"    429, tunggu {wait:.0f}s", flush=True)
            time.sleep(wait)
            delay *= 2
    return {}


def lead_image(lang: str, name: str) -> tuple[str, str] | None:
    """Cari judul halaman lalu ambil gambar utama + nama berkasnya."""
    candidates = [f"Gunung {name}", name]
    for title in candidates:
        try:
            data = api(
                API[lang],
                {
                    "action": "query",
                    "titles": title,
                    "prop": "pageimages",
                    "piprop": "thumbnail|name",
                    "pithumbsize": THUMB_WIDTH,
                    "redirects": "1",
                },
            )
        except (urllib.error.URLError, TimeoutError):
            continue
        pages = (data.get("query") or {}).get("pages") or []
        for page in pages:
            if page.get("missing"):
                continue
            thumb = ((page.get("thumbnail") or {}).get("source") or "").split("?")[0]
            file_name = page.get("pageimage") or ""
            if thumb and file_name and looks_like_photo(file_name):
                return thumb, file_name
    return None


def commons_file(term: str) -> tuple[str, str] | None:
    """Cari berkas di Commons bila artikel Wikipedia tidak punya gambar utama."""
    try:
        data = api(
            COMMONS,
            {
                "action": "query",
                "list": "search",
                "srsearch": f"{term} volcano Indonesia",
                "srnamespace": "6",
                "srlimit": "10",
            },
        )
    except (urllib.error.URLError, TimeoutError):
        return None
    for hit in (data.get("query") or {}).get("search") or []:
        title = hit.get("title", "")
        file_name = title.removeprefix("File:")
        if not looks_like_photo(file_name):
            continue
        meta = license_of(file_name)
        if meta and meta.get("free") and meta.get("thumb"):
            return meta["thumb"], file_name
    return None


def license_of(file_name: str) -> dict | None:
    try:
        data = api(
            COMMONS,
            {
                "action": "query",
                "titles": f"File:{file_name}",
                "prop": "imageinfo",
                "iiprop": "url|extmetadata",
                "iiurlwidth": THUMB_WIDTH,
            },
        )
    except (urllib.error.URLError, TimeoutError):
        return None
    pages = (data.get("query") or {}).get("pages") or []
    if not pages or pages[0].get("missing"):
        return None
    info = (pages[0].get("imageinfo") or [{}])[0]
    meta = info.get("extmetadata") or {}
    license_name = (meta.get("LicenseShortName") or {}).get("value", "")
    if not license_name.lower().startswith(FREE):
        return {"license": license_name, "free": False}
    # Nama penulis datang sebagai HTML; ambil teksnya saja.
    import html
    import re

    artist = re.sub(r"<[^>]+>", " ", (meta.get("Artist") or {}).get("value", ""))
    artist = html.unescape(artist)
    artist = re.sub(r"\s+", " ", artist).strip()
    artist = re.split(r"\(=\s*user|\buser\b", artist)[0].strip() or artist
    return {
        "license": license_name,
        "free": True,
        "artist": artist[:120] or "Wikimedia Commons",
        "source": info.get("descriptionurl") or "",
        "url": info.get("url") or "",
        "thumb": info.get("thumburl") or "",
    }


def download(url: str, target: Path) -> int:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=90) as response:
        payload = response.read()
    if target.suffix == ".webp":
        import shutil
        import subprocess
        import tempfile

        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise RuntimeError("ffmpeg dibutuhkan untuk mengubah foto menjadi WebP.")
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as temp:
            temp.write(payload)
            source = temp.name
        try:
            subprocess.run(
                [ffmpeg, "-loglevel", "error", "-y", "-i", source, "-vf", "scale='min(640,iw)':-2",
                 "-c:v", "libwebp", "-quality", "74", "-compression_level", "5", str(target)],
                check=True,
            )
        finally:
            Path(source).unlink(missing_ok=True)
        return target.stat().st_size
    target.write_bytes(payload)
    return len(payload)


MANIFEST_HEADER = """// Dibuat oleh tools/fetch_volcano_photos.py — jangan diedit manual.
// Setiap foto berasal dari Wikimedia Commons dengan lisensi bebas.
export type VolcanoPhotoCredit = {
  file: string
  artist: string
  license: string
  source: string
}

export const VOLCANO_PHOTOS: Record<string, VolcanoPhotoCredit> = {
"""


def write_manifest(credits: dict[str, dict], target: Path) -> None:
    """Tulis manifest TypeScript agar frontend tidak perlu menebak berkas mana yang ada."""
    lines = [MANIFEST_HEADER]
    for code in sorted(credits):
        item = credits[code]
        artist = item["artist"].replace("\\", "").replace('"', "'")
        lines.append(
            f'  {code}: {{ file: "{item["file"]}", artist: "{artist}", '
            f'license: "{item["license"]}", source: "{item["source"]}" }},\n'
        )
    lines.append("}\n")
    target.write_text("".join(lines))


def volcanoes(path: str) -> list[dict]:
    import sqlite3

    connection = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    rows = connection.execute("select code, name from volcano order by code").fetchall()
    return [{"code": code, "name": name} for code, name in rows]


def resize_all(credits: dict[str, dict], out: Path, width: int) -> None:
    """Unduh ulang sebagai thumbnail Commons pada lebar tertentu."""
    saved = 0
    for code in sorted(credits):
        target = out / f"{code}.webp"
        title = urllib.parse.quote(credits[code]["title"], safe="")
        url = f"https://commons.wikimedia.org/wiki/Special:FilePath/{title}?width={width}"
        before = target.stat().st_size if target.is_file() else 0
        try:
            size = download(url, target)
        except (urllib.error.URLError, TimeoutError) as exc:
            print(f"gagal {code}: {exc}", flush=True)
            continue
        saved += max(0, before - size)
        print(f"{code} {before//1024:5d} -> {size//1024:4d} KB", flush=True)
        time.sleep(0.3)
    print(f"hemat {saved/1048576:.1f} MB", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", default="backend/instance/kaldera.db")
    parser.add_argument("--out", default="frontend/public/volcanoes")
    parser.add_argument("--pause", type=float, default=1.2)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--codes", help="Batasi ke kode ini (dipisah koma).")
    parser.add_argument("--resize", type=int, help="Unduh ulang semua foto pada lebar ini.")
    parser.add_argument("--manifest", default="frontend/src/lib/volcano-photos.ts")
    args = parser.parse_args()

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    credits_path = out / "credits.json"
    credits: dict[str, dict] = json.loads(credits_path.read_text()) if credits_path.is_file() else {}

    if args.resize:
        resize_all(credits, out, args.resize)
        write_manifest(credits, Path(args.manifest))
        return 0

    found = skipped = failed = 0
    wanted = {item.strip().upper() for item in args.codes.split(",")} if args.codes else None
    for volcano in volcanoes(args.db):
        if wanted and volcano["code"] not in wanted:
            continue
        code, name = volcano["code"], volcano["name"]
        target = out / f"{code}.webp"
        if target.is_file() and not args.force:
            print(f"skip {code} {name} (ada)", flush=True)
            found += 1
            continue
        picked = None
        for lang in ("id", "en"):
            picked = lead_image(lang, name)
            if picked:
                picked = (*picked, lang)
                break
            time.sleep(0.15)
        if not picked:
            for term in [*ALIASES.get(code, []), name]:
                for lang in ("id", "en"):
                    picked = lead_image(lang, term)
                    if picked:
                        picked = (*picked, f"{lang} ({term})")
                        break
                if picked:
                    break
                time.sleep(0.15)
        if not picked:
            for term in [*ALIASES.get(code, []), name]:
                hit = commons_file(term)
                if hit:
                    thumb, file_name = hit
                    meta = license_of(file_name)
                    if meta and meta.get("free"):
                        picked = (meta["thumb"], file_name, "commons")
                        break
        if not picked:
            print(f"kosong {code} {name}", flush=True)
            failed += 1
            continue
        thumb, file_name, lang = picked
        meta = license_of(file_name)
        if not meta or not meta.get("free"):
            reason = (meta or {}).get("license", "lisensi tidak diketahui")
            print(f"tolak  {code} {name} ({reason})", flush=True)
            skipped += 1
            continue
        try:
            size = download(thumb, target)
        except (urllib.error.URLError, TimeoutError) as exc:
            print(f"gagal  {code} {name}: {exc}", flush=True)
            failed += 1
            continue
        credits[code] = {
            "file": f"/volcanoes/{code}.webp",
            "title": file_name,
            "artist": meta["artist"],
            "license": meta["license"],
            "source": meta["source"],
            "wikipedia": f"https://{lang}.wikipedia.org",
            "bytes": size,
        }
        credits_path.write_text(json.dumps(credits, ensure_ascii=False, indent=1, sort_keys=True))
        write_manifest(credits, Path(args.manifest))
        found += 1
        print(f"ok     {code} {name:28s} {size//1024:4d} KB  {meta['license']}", flush=True)
        time.sleep(max(0.0, args.pause))

    write_manifest(credits, Path(args.manifest))
    print(f"\n{found} foto, {skipped} ditolak lisensi, {failed} tanpa gambar -> {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())