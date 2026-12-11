# KALDERA — Frontend Beranda (Base Design)

Export-to-code dari frame FigCraft `KALDERA — Web Beranda · Peta` dan
`KALDERA — Web Beranda · Hover Merbabu`. Static HTML/CSS/JS tanpa build step,
supaya mudah dilanjutkan ke framework apa pun.

## Menjalankan

```powershell
cd C:\Users\Perry\Kaldera
python -m http.server 8080 --directory frontend
```

Buka `http://localhost:8080`. Jangan buka `index.html` langsung lewat `file://`
karena browser memblokir `fetch` untuk `data/mountains.json`.

## Struktur

```text
frontend/
  index.html                 layout peta, rail, topbar, card
  styles/beranda.css         token, layout, marker, card, responsif
  scripts/beranda.js         render marker, hover 3D, filter, zoom
  data/mountains.json        data contoh enam gunung
  assets/beranda-basemap.jpg basemap Natural Earth, 2880x1920
  assets/fonts/              Plus Jakarta Sans (SIL OFL 1.1)
  preview/                   screenshot frame default dan hover
```

## Interaksi yang sudah jalan

- Hover atau fokus marker: kerucut 3D muncul, marker lain meredup, card terbuka.
- Klik marker: card terkunci; tombol tutup, klik peta, atau `Escape` melepas.
- Filter wilayah dan pencarian menyaring marker serta jumlah gunung.
- `Ctrl K` fokus ke kolom cari; tombol zoom dan recenter menggeser peta.
- Card memuat dua blok terpisah: `STATUS RESMI MAGMA` dan `ANALISIS KALDERA`.
- Tombol yang belum punya halaman menampilkan toast, bukan navigasi palsu.

Breakpoint 760 px mengubah rail menjadi dock bawah dan card menjadi panel bawah.
State loading, error cuaca, dan halaman detail belum didesain.

## Kontrak Data ke Backend

Ganti `data/mountains.json` dengan respons
`GET /api/v1/mountains/{id}/offline-bundle` (envelope `data`). Pemetaan:

| UI | Field API |
|---|---|
| Blok status resmi | `data.official_magma` (teruskan apa adanya) |
| Label/code risiko | `data.trails[].segment_hypothermia_risk.hypothermia_risk_label` / `hypothermia_risk_code` |
| Wind chill dan confidence | `effective_wind_chill_c`, `confidence` |
| Faktor pemicu | `primary_factors` (dipakai sebagai tooltip blok analisis) |
| Disclaimer | `disclaimer` atau `analysis_disclaimer` |
| Cuaca pendukung | `data.supporting_weather` |

Jangan membaca status PVMBG dari model. `official_magma`, KRB, dan ZKGT hanya
berasal dari MAGMA/PVMBG. Tidak ada label kelas `Aman`.

Disclaimer wajib, jangan diubah:

> Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status resmi PVMBG.

## Lisensi Aset

- Basemap: Natural Earth 1:50m, public domain.
- Cuaca contoh: Open-Meteo, CC-BY 4.0, atribusi tampil di peta.
- Plus Jakarta Sans: SIL OFL 1.1, teks lisensi di `assets/fonts/OFL.txt`.
- Tidak ada tile peta, API cuaca, atau library proprietary.
