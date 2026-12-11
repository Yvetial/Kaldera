# KALDERA — frontend

React 19 + Vite + TypeScript + Tailwind v4 + shadcn/ui. Bahasa Indonesia untuk seluruh UI.

## Menjalankan

```bash
# backend (terminal 1)
cd backend
PYTHONPATH=. MAGMA_MODE=live WEATHER_ENABLED=true PORT=5000 ../.venv/bin/python run.py

# frontend (terminal 2)
cd frontend
npm install
npm run dev          # http://127.0.0.1:5173
```

Vite mem-proxy `/api` ke `http://127.0.0.1:5000`; frontend tidak pernah memegang token MAGMA.

```bash
npm run build        # tsc -b + vite build
npm run lint         # oxlint
npx tsc -b           # typecheck saja
```

## Struktur

| Path | Isi |
| --- | --- |
| `src/pages/` | Rute: beranda, detail gunung/jalur, perbandingan, peringatan, rencana, paket offline, mode pendakian, sumber, bantuan, pengelola |
| `src/components/ui/` | Komponen shadcn (Radix) |
| `src/components/map/` | MapLibre: peta ringkas, peta jalur, terrain 3D lazy |
| `src/services/` | Pemanggilan `/api` + token pengelola di `sessionStorage` |
| `src/offline/` | Dexie: paket tersimpan, antrean check-in/SOS, sinkronisasi |
| `src/maps/styles.ts` | Gaya vektor OpenFreeMap (terang/gelap, overview/jalur) |
| `src/lib/` | Format WIB, pemetaan status resmi, indeks rencana lokal |

## Peta dan terrain

- Vektor: OpenFreeMap `https://tiles.openfreemap.org/planet`, data © OpenStreetMap (ODbL).
- Terrain 3D: `GET /api/terrain/demnas/{z}/{x}/{y}.png` (backend) menghasilkan terrarium PNG dari DEMNAS BIG. Bila DEMNAS tidak mencakup laut/pulau kecil atau gagal, backend memakai tile terrarium Mapzen dan mengirim `X-Terrain-Source`.
- `MountainOverview3D` hanya diimpor saat pengguna menekan tombol 3D; mode pendakian tidak pernah memuatnya.
- Label tetap: “Visualisasi medan, bukan penilaian medan”. Bukan pengganti peta topografi resmi.

## Batasan yang disengaja

- Status gunung selalu berasal dari MAGMA/PVMBG beserta `source`, waktu ambil, dan penanda `stale`; tidak ada skor gabungan atau kata “aman”.
- Hanya satu gunung (`Anak Krakatau`) memiliki jalur contoh di basis data; `data_source` yang mengandung “contoh” memunculkan banner demo dan label jalur contoh.
- Paket offline belum membundel tile koridor peta; `readiness` melaporkan item yang belum lengkap apa adanya.
- Profil elevasi jalur menginterpolasi basecamp → puncak karena data elevasi per titik belum tersedia.
- Service worker: `NetworkFirst` untuk `/api` non-sensitif, `CacheFirst` untuk tile; endpoint rencana/pengelola/SOS/auth tidak di-cache.

## Lisensi aset

MapLibre GL JS (BSD-3), OpenFreeMap/OpenStreetMap (ODbL), DEMNAS/BIG, terrarium Mapzen, Archivo dan IBM Plex Mono (SIL OFL).
