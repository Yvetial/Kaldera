# KALDERA · Share Card Template

Base design share card untuk rencana pendakian. Tiga varian siap ekspor, semuanya
memakai data contoh Gunung Merbabu via Selo.

| Varian | File | Ukuran |
| --- | --- | --- |
| Story 9:16 | `share-card-story@2x.png` | 1080 x 1920 |
| Feed 4:5 | `share-card-feed@2x.png` | 1080 x 1350 |
| Overlay transparan (ala Strava) | `share-card-overlay@2x.png` | 1080 x 1920, RGBA |

`share-card-overlay-preview.jpg` adalah contoh overlay yang ditempel di atas peta
terrain, `share-card-board.png` adalah board 3-up untuk presentasi desain.

## Struktur

- `build_terrain.py` - ambil tile DEMNAS (BIG) z14 Gunung Merbabu, susun hillshade
  dan kontur 100 m/500 m, hasil `terrain-merbabu.png` + `route.json`.
- `index.html` - board desain dan ketiga kartu (semua style inline di file ini).
- `key_overlay.py` - rekonstruksi alpha overlay: render konten di atas hitam,
  lalu alpha dihitung dari kanal maksimum (additive keying).
- `../../frontend/export-share-card.mjs` - exporter Puppeteer (deviceScaleFactor 2).

## Cara regenerasi

```powershell
# 1. dari root repo (sekali saja)
python -X utf8 design/share-card/build_terrain.py

# 2. dari folder frontend (butuh puppeteer-core)
node export-share-card.mjs

# 3. dari root repo: ubah overlay flat menjadi RGBA
python -X utf8 design/share-card/key_overlay.py
```

`export-share-card.mjs` menghasilkan story/feed/board plus
`share-card-overlay-flat.png`; `key_overlay.py` mengubah file flat itu menjadi
`share-card-overlay@2x.png` yang transparan.

## Sumber & lisensi

- Terrain: DEMNAS, Badan Informasi Geospasial (BIG) - data terbuka.
- Cuaca (untuk data nyata di produksi): Open-Meteo, CC-BY 4.0.
- Font: Plus Jakarta Sans, SIL Open Font License 1.1.
- Logo: aset internal KALDERA (`frontend/public/brand/`).

## Catatan

Angka wind chill dan label risiko pada kartu hanya contoh presentasi dari modul
hipotermia KALDERA. Tidak memakai kata "Aman" dan bukan status resmi PVMBG:
"Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status resmi PVMBG."