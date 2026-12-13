# Lisensi dan Dependensi Modul Hipotermia

Dokumen ini mencatat pustaka dan sumber data yang dipakai modul ML risiko
hipotermia KALDERA. Modul ini hanya menganalisis stres dingin fisiologis
pendaki; modul tidak memprediksi erupsi dan tidak mengubah status resmi MAGMA
PVMBG, KRB, atau ZKGT.

## Pustaka Baru

Versi di bawah adalah versi yang diuji pada lingkungan pengembangan saat ini.
Rentang kompatibel yang dipakai di `requirements.txt` ditulis pada kolom
terakhir.

| Pustaka | Versi teruji | Lisensi | Kegunaan | Rentang requirements |
|---|---:|---|---|---|
| `numpy` | 2.5.2 | BSD-3-Clause | Matriks fitur dan perhitungan vektor | `>=1.26,<3` |
| `pandas` | 3.0.6 | BSD-3-Clause | Pembentukan dataset latih | `>=2.2,<4` |
| `scikit-learn` | 1.9.1 | BSD-3-Clause | `HistGradientBoostingClassifier` dan evaluasi | `>=1.5,<2` |
| `joblib` | 1.6.0 | BSD-3-Clause | Serialisasi artefak model | `>=1.3,<2` |

Tidak ada API ML atau layanan cuaca proprietary berbayar dalam modul ini.

## Pustaka Runtime yang Sudah Ada

| Pustaka | Lisensi |
|---|---|
| `Flask` | BSD-3-Clause |
| `Flask-SQLAlchemy` | BSD-3-Clause |
| `Flask-Limiter` | MIT |
| `SQLAlchemy` | MIT |
| `httpx` | BSD-3-Clause |
| `pydantic` | MIT |
| `APScheduler` | MIT |
| `python-dotenv` | BSD-3-Clause |
| `PyYAML` | MIT |
| `gunicorn` | MIT |
| `pytest` | MIT |

## Foto Gunung pada Kartu

Kartu halaman **Sumber** dan **Paket offline** memakai foto gunung dari
Wikimedia Commons. Semua berkas berlisensi bebas; tidak ada foto berbayar atau
yang status lisensinya tidak jelas. Atribusi per gunung (penulis, lisensi,
tautan berkas) disimpan di `frontend/public/volcanoes/credits.json` dan
dipakai langsung oleh kartu lewat `frontend/src/lib/volcano-photos.ts`.

| Lisensi | Jumlah foto |
|---|---:|
| Public domain | 27 |
| CC BY-SA 4.0 | 15 |
| CC BY-SA 3.0 | 12 |
| CC BY 2.0 | 5 |
| CC BY-SA 2.0 | 2 |
| CC BY 3.0 | 1 |
| CC BY-SA 2.5 | 1 |
| CC BY 4.0 | 1 |
| Attribution | 1 |

Total 65 foto, disimpan pada lebar maksimum ±1100 px (thumbnail
Commons) agar halaman tetap ringan. Foto **tidak** ikut precache service
worker (`globPatterns` hanya memuat js/css/html/svg/png/woff2), jadi tidak ada
unduhan massal saat kunjungan pertama.

Gunung yang tidak punya foto berlisensi bebas memakai ilustrasi siluet yang
dibuat sendiri (`frontend/src/components/volcano/mountain-art.tsx`) dan diberi
label "Ilustrasi KALDERA" — bukan foto.

Mengambil ulang atau menambah foto:

```bash
python3 tools/fetch_volcano_photos.py --out frontend/public/volcanoes
python3 tools/fetch_volcano_photos.py --resize 1100        # perkecil semua foto
```

Skrip hanya menerima berkas dengan lisensi CC0/PD/CC BY/CC BY-SA/Attribution,
menolak GFDL-saja, peta lokasi, lambang, dan berkas non-foto.

## Sumber Cuaca

- Layanan: **Open-Meteo Forecast API** (`https://api.open-meteo.com/v1/forecast`).
- Lisensi data: **CC-BY 4.0**.
- Variabel: `temperature_2m`, `wind_speed_10m`, `precipitation`,
  `relative_humidity_2m`.
- Atribusi wajib: **Weather data by Open-Meteo.com**.
- Atribusi disimpan pada output `supporting_weather.attribution` dan setiap
  respons `WeatherClient`.
- Cache lokal: SQLite di `backend/.cache/hypothermia_weather.sqlite3` dengan
  masa berlaku bawaan 3 jam. Data kedaluwarsa hanya dipakai sebagai fallback
  dan ditandai `stale: true`.

## Asal Label dan Batas Model

- Dataset latih adalah data sintetis *physics-informed*, 8.000 sampel,
  `random_state=42`, elevasi 1.200-3.700 mdpl.
- Label diturunkan dari wind chill, penalti hujan, durasi paparan, dan jalur
  terbuka. Ambang suhu efektif: `>=14 C` kelas 0, `>=8 C` kelas 1, `>=2 C`
  kelas 2, dan `<2 C` kelas 3.
- Kelas: `Kewaspadaan Rendah`, `Kewaspadaan Sedang`, `Risiko Tinggi`,
  `Risiko Ekstrem`. Tidak ada kelas `Aman`.
- Artefak: `backend/app/ml/hypothermia_hgb.joblib`. Artefak menyimpan model,
  urutan delapan fitur, baseline median, metrik uji, dan metadata domain.
- Ambang penerimaan: Macro F1 test **> 0,90**. Nilai artefak saat ini
  **0,9255**.

## Disclaimer Wajib

Setiap objek prediksi dan ringkasan analisis wajib memuat teks persis:

> Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status resmi PVMBG.

## Aset Peta dan Tipografi Frontend

- **MapLibre GL JS** versi 6.x — BSD-3-Clause. Renderer peta vektor dan terrain.
- **OpenFreeMap** (`https://tiles.openfreemap.org`) — tile vektor dan gaya; data
  peta berasal dari **OpenStreetMap** (ODbL 1.0). Atribusi “© OpenStreetMap
  contributors” ditampilkan di peta.
- **DEMNAS** — Badan Informasi Geospasial (BIG). Tile elevasi diambil melalui
  `exportImage` dan diubah menjadi terrarium PNG oleh backend KALDERA. Data
  DEMNAS tidak dipakai untuk penilaian medan.
- **Terrarium elevation tiles** (`elevation-tiles-prod`, Mapzen) — fallback
  ketika DEMNAS tidak mencakup area (laut, pulau kecil) atau gagal. Atribusi
  sumber dikirim lewat header `X-Terrain-Source`.
- **Archivo Variable** dan **IBM Plex Mono** — SIL Open Font License 1.1,
  dimuat lokal melalui `@fontsource`.
- **Lucide** ikon — ISC License.
- **shadcn/ui** dan **Radix UI** — MIT License.
