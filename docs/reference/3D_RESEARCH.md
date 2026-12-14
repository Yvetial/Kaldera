# Riset 3D Gunung — KALDERA

Status: 12 Des 2026. Semua klaim lisensi di bawah sudah dicek langsung ke API/repo sumber.

## Kesimpulan singkat

Untuk holder/overview, opsi paling aman dan offline-ready adalah **mesh GLB lokal hasil olahan DEM**, dirender dengan **Three.js**. Model Sketchfab CC-BY bisa jadi referensi visual, tetapi unduhannya butuh akun dan viewer-nya online/proprietary.

## Opsi A — Model Sketchfab (CC-BY)

| Model | UID | Faces | Lisensi | Penilaian |
|---|---|---|---|---|
| Krakatau (ipay) | `90c5e873d0b34779b52f03b449ce349b` | 9.909 | CC-BY | Paling ringan; cocok untuk card. Tampilan low-poly berwarna elevasi (bukan tekstur foto). |
| merapi (danylaksono) | `f390e18907fd49dd8732bdf3fdf621d7` | 439.920 | CC-BY | Terrain tekstur fotorealistis, paling bagus secara visual; wajib decimate + kompresi. |
| Satonda (secad) | `4e63ffebd4ae4e96ba83ac3f4e362130` | 80.000 | CC-BY | Alternatif ringan, tetapi bukan gunung di fixture. |
| Merapi (drmprovider) | `7677d1c77951476ca4d3875f40b1115a` | 28.933 | CC-BY-NC-SA | **Ditolak**: NC + ShareAlike menyulitkan distribusi. |
| KRI Project Semeru | `d332e1f664d84071a2528767399de107` | 68.540 | CC-BY | **Bukan gunung**: model kapal perang (KRI). Jangan dipakai. |

Catatan penting:
- `GET /v3/models/{uid}/download` tidak bisa diakses tanpa token; unduhan normal lewat akun Sketchfab. Artinya pipeline build butuh langkah manual/OAuth.
- Sketchfab embed memakai viewer proprietary dan butuh internet — tidak cocok untuk mode offline KALDERA.
- Semua model di atas CC-BY, jadi atribusi nama author + link model wajib ditampilkan.

## Opsi B — DEM menjadi GLB (rekomendasi)

Sumber data: **Mapzen/AWS Terrain Tiles (Terrarium)**, `https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png`.
- Tile sudah diuji: HTTP 200, PNG, ukuran 15–65 KB per tile.
- Akurasi diuji pada koordinat puncak: Merapi 2.910 m, Semeru 3.664 m, Krakatau 260 m (selisih wajar terhadap angka resmi).
- Lisensi: data komposit, atribusi wajib. Untuk Indonesia relevan: Mapzen + SRTM courtesy USGS + ETOPO1 NOAA. SRTM sendiri public domain.
- Format Terrarium mudah didekode: `elev = R*256 + G + B/256 - 32768`.

Tool pipeline (semua open source):
- `tilezen/joerd` — MIT (dekode/kompilasi tile).
- `heremaps/tin-terrain` — MIT (DEM ke mesh, decimation).
- `three.js` — MIT (render di browser).
- `geotiff.js` — MIT (jika langsung baca GeoTIFF SRTM).

Rencana produksi:
1. Build sekali di luar runtime: unduh tile z12–z13 area tiap gunung.
2. Potong radius ~4–6 km, resample ke grid 128x128–192x192.
3. Ekspor GLB + vertex color/hipso, target 10–25 ribu triangle, < 1 MB.
4. Simpan di `frontend/public/models/{code}.glb`, render dengan Three.js (auto-rotate lambat, tanpa tekstur besar).
5. Hasilnya tetap tampil saat offline.

## Opsi C — MapLibre 3D terrain untuk peta penuh

- MapLibre GL JS: BSD-3-Clause. Bisa `setTerrain` dengan DEM tiles.
- Cocok untuk peta utama, tetapi lebih berat dan butuh tile online atau cache PMTiles lokal.
- Untuk card holder, Three.js + GLB lebih ringan dan mudah dikontrol.

## Rekomendasi arsitektur

- **Holder/overview**: Three.js + GLB per gunung (hasil DEM), fallback ke SVG saat WebGL tidak tersedia.
- **Peta penuh**: MapLibre + DEM tiles, cache untuk offline.
- **Sketchfab**: hanya referensi/QA visual, bukan dependensi runtime.

## Atribusi yang perlu ditampilkan

```text
Terrain data: Mapzen Terrain Tiles; SRTM courtesy of the U.S. Geological Survey;
ETOPO1 courtesy of NOAA. Modifikasi: dipotong, disederhanakan, dan diwarnai oleh KALDERA.
Model 3D (jika dipakai): nama author, link model Sketchfab, lisensi CC-BY 4.0.
```

## Berkas riset

- Thumbnail/model preview: `design/3d_research/`
- Dokumen ini: `design/3D_RESEARCH.md`
