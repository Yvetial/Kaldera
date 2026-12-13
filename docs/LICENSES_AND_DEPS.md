# Komponen dan Lisensi Perangkat Lunak

Dokumen ini adalah daftar lengkap komponen pihak ketiga yang dipakai KALDERA,
sebagaimana disyaratkan bagian 6 ayat (5) Peraturan MAGMA API Hackathon 2026.
Setiap entri mencantumkan nama, versi yang diuji, sumber, dan jenis lisensi.

Versi di bawah dibaca langsung dari lingkungan pengembangan pada 13 Desember
2026 (`importlib.metadata` untuk Python, `npm ls --depth=0` untuk Node).
Rentang kompatibel yang dipakai ada di `requirements.txt` dan
`frontend/package.json`; rentang itu boleh lebih longgar daripada versi uji.

Seluruh komponen runtime berlisensi open source. Tidak ada SDK, API, atau
layanan proprietary berbayar di jalur runtime. Kredensial MAGMA hanya dipakai
di server dan tidak pernah masuk ke bundel klien.

## 1. Backend (Python)

| Komponen | Versi | Sumber | Lisensi | Kegunaan |
|---|---:|---|---|---|
| Flask | 3.1.3 | https://palletsprojects.com/p/flask/ | BSD-3-Clause | Kerangka HTTP API |
| Werkzeug | 3.1.9 | https://palletsprojects.com/p/werkzeug/ | BSD-3-Clause | Server WSGI pengembangan, utilitas HTTP |
| Flask-SQLAlchemy | 3.1.1 | https://github.com/pallets-eco/flask-sqlalchemy | BSD-3-Clause | Integrasi ORM |
| Flask-Limiter | 4.1.1 | https://github.com/alisaifee/flask-limiter | MIT | Pembatas laju permintaan |
| SQLAlchemy | 2.1.10 | https://www.sqlalchemy.org/ | MIT | ORM dan migrasi skema |
| httpx | 0.29.0 | https://www.python-httpx.org/ | BSD-3-Clause | Klien HTTP ke MAGMA dan Open-Meteo |
| pydantic | 2.14.4 | https://docs.pydantic.dev/ | MIT | Validasi payload |
| APScheduler | 3.11.3 | https://github.com/agronholm/apscheduler | MIT | Penjadwal polling server-side |
| python-dotenv | 1.2.4 | https://github.com/theskumar/python-dotenv | BSD-3-Clause | Pembacaan `.env` |
| PyYAML | 6.0.3 | https://pyyaml.org/ | MIT | Aturan ambang (`config/weather_rules.yaml`) |
| gunicorn | 27.0.1 | https://gunicorn.org/ | MIT | Server produksi |
| numpy | 2.5.2 | https://numpy.org/ | BSD-3-Clause | Matriks fitur model |
| pandas | 3.0.6 | https://pandas.pydata.org/ | BSD-3-Clause | Pembentukan dataset latih |
| scikit-learn | 1.9.1 | https://scikit-learn.org/ | BSD-3-Clause | `HistGradientBoostingClassifier` |
| joblib | 1.6.0 | https://joblib.readthedocs.io/ | BSD-3-Clause | Serialisasi artefak model |
| pytest | 9.2.0 | https://pytest.org/ | MIT | Pengujian (dev) |
| pywebpush | >=2.0 | https://github.com/web-push-libs/pywebpush | MPL-2.0 | Push VAPID (fitur opsional) |

Catatan `pywebpush`: paket ini tercantum di `requirements.txt` untuk fitur
notifikasi Web Push, tetapi tidak terpasang di lingkungan uji saat audit.
MPL-2.0 adalah lisensi file-level: memakai paket ini sebagai dependensi tidak
mewajibkan KALDERA membuka kode, cukup mempertahankan lisensi paket tersebut.

## 2. Frontend (Node/React)

| Komponen | Versi | Sumber | Lisensi |
|---|---:|---|---|
| react / react-dom | 19.3.1 | https://react.dev/ | MIT |
| react-router-dom | 7.18.7 | https://reactrouter.com/ | MIT |
| maplibre-gl | 6.22.0 | https://maplibre.org/ | BSD-3-Clause |
| dexie | 4.4.7 | https://dexie.org/ | Apache-2.0 |
| framer-motion | 15.0.2 | https://motion.dev/ | MIT |
| lucide-react | 1.90.0 | https://lucide.dev/ | ISC |
| radix-ui | 1.8.4 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-checkbox | 1.4.4 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-dialog | 1.3.4 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-label | 2.1.20 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-progress | 1.2.4 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-scroll-area | 1.4.3 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-select | 2.4.4 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-separator | 1.2.3 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-slot | 1.5.3 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-switch | 1.4.4 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-tabs | 1.2.4 | https://www.radix-ui.com/ | MIT |
| @radix-ui/react-tooltip | 1.4.4 | https://www.radix-ui.com/ | MIT |
| tailwindcss / @tailwindcss/vite | 4.3.5 | https://tailwindcss.com/ | MIT |
| clsx | 2.1.1 | https://github.com/lukeed/clsx | MIT |
| tailwind-merge | 3.7.3 | https://github.com/dcastil/tailwind-merge | MIT |
| class-variance-authority | 0.7.1 | https://cva.style/ | Apache-2.0 |
| tw-animate-css | 1.4.0 | https://github.com/Wombosvideo/tw-animate-css | MIT |
| cn | 0.5.2 | https://www.npmjs.com/package/cn | MIT |
| shadcn (CLI) | 4.24.1 | https://ui.shadcn.com/ | MIT |
| vite | 8.4.2 | https://vite.dev/ | MIT |
| @vitejs/plugin-react | 6.3.1 | https://github.com/vitejs/vite-plugin-react | MIT |
| typescript | 7.0.2 | https://www.typescriptlang.org/ | Apache-2.0 |
| vite-plugin-pwa | 2.0.0 | https://vite-pwa-org.netlify.app/ | MIT |
| workbox-* (transitif) | 7.x | https://developer.chrome.com/docs/workbox | MIT |
| vitest | 5.1.2 | https://vitest.dev/ | MIT |
| oxlint | 1.97.0 | https://oxc.rs/ | MIT |
| fake-indexeddb | 6.2.9 | https://github.com/dumbmatter/fakeIndexedDB | Apache-2.0 |
| @types/node | 26.6.12 | https://www.npmjs.com/package/@types/node | MIT |
| @types/react | 19.3.3 | https://www.npmjs.com/package/@types/react | MIT |
| @types/react-dom | 19.3.0 | https://www.npmjs.com/package/@types/react-dom | MIT |
| @fontsource-variable/geist | 5.3.1 | https://fontsource.org/fonts/geist | OFL-1.1 |
| @fontsource/prompt | 5.3.1 | https://fontsource.org/fonts/prompt | OFL-1.1 |
| @fontsource/ibm-plex-mono | 5.3.2 | https://fontsource.org/fonts/ibm-plex-mono | OFL-1.1 |

`shadcn` hanya dipakai sebagai CLI saat pengembangan; komponen hasil salin
berada di `frontend/src/components/ui/` dan berlisensi MIT.

## 3. Data, API Eksternal, dan Aset

| Komponen / Sumber | Versi/Bentuk | Sumber | Lisensi |
|---|---|---|---|
| Data MAGMA Indonesia | API v2 + feed CAP | https://magma.esdm.go.id | Data publik PVMBG - Badan Geologi, dipakai dengan atribusi |
| Open-Meteo Forecast API | `v1/forecast` | https://open-meteo.com/ | CC-BY 4.0 (atribusi "Weather data by Open-Meteo.com") |
| OpenStreetMap | Data peta | https://www.openstreetmap.org/ | ODbL 1.0 |
| OpenFreeMap | Tile vektor & gaya | https://openfreemap.org/ | Perangkat lunak open source; data OSM (ODbL) |
| DEMNAS | Raster elevasi | https://geoservices.big.go.id/ | Data publik BIG; diakses lewat layanan ArcGIS BIG |
| Terrarium elevation tiles | `elevation-tiles-prod` | https://registry.opendata.aws/terrain-tiles/ | Tile terbuka (Mapzen/AWS, turunan SRTM) |
| Foto gunung Wikimedia Commons | 65 berkas | https://commons.wikimedia.org/ | Public domain / CC BY / CC BY-SA (rincian per berkas di `frontend/public/volcanoes/credits.json`) |
| Font Prompt, Geist, IBM Plex Mono | 5.3.x | https://fontsource.org/ | SIL OFL 1.1 |

Semua atribusi yang diwajibkan tampil di UI (peta, cuaca, foto) dan/atau
tersimpan sebagai field `attribution` pada respons API.

## 4. Dataset dan Model

- Dataset latih hipotermia adalah data **sintetis physics-informed** yang
  dibangkitkan skrip KALDERA sendiri (`backend/app/ml/train_hypothermia.py`),
  bukan data pihak ketiga, sehingga tidak ada lisensi dataset eksternal.
- 8.000 sampel, `random_state=42`, elevasi 1.200-3.700 mdpl, delapan fitur.
- Label dari wind chill, penalti hujan, durasi paparan, dan jalur terbuka.
  Ambang suhu efektif: `>=14 C` kelas 0, `>=8 C` kelas 1, `>=2 C` kelas 2,
  `<2 C` kelas 3.
- Kelas: `Kewaspadaan Rendah`, `Kewaspadaan Sedang`, `Risiko Tinggi`,
  `Risiko Ekstrem`. Tidak ada kelas "Aman".
- Algoritma: `HistGradientBoostingClassifier(max_iter=150, max_depth=5,
  learning_rate=0.06, random_state=42)`.
- Artefak: `backend/app/ml/hypothermia_hgb.joblib` (model + urutan fitur +
  baseline median + metrik uji + metadata domain).
- Ambang penerimaan Macro F1 test > 0,90; nilai artefak saat ini 0,9255.

## 5. Komponen Proprietary

Tidak ada komponen, SDK, API cuaca, atau layanan ML proprietary berbayar di
jalur runtime KALDERA. Tidak ada peta berbayar (Google Maps, Mapbox), tidak ada
penyimpanan cloud proprietary, dan tidak ada layanan analitik pihak ketiga.
Notifikasi memakai standar Web Push (VAPID), bukan layanan push berbayar.
Dengan demikian tidak ada komponen yang melanggar ketentuan open source
bagian 10 Ketentuan Teknis.

## 6. Disclaimer Wajib

Setiap objek prediksi dan ringkasan analisis memuat teks persis:

> Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status resmi PVMBG.

## 7. Cara Memeriksa Ulang

```bash
# versi Python
python -c "import importlib.metadata as m; print(m.version('scikit-learn'))"

# versi Node
cd frontend && npm ls --depth=0

# audit keamanan (lihat docs/security_audit.txt)
cd frontend && npm audit
pip-audit -r requirements.txt
```
