# KALDERA — Backend (Flask)

Backend sesuai Plan §6, §9, dan §11. Semua panggilan MAGMA dilakukan dari
server; API membaca cache di basis data dan tidak pernah memegang kredensial di
klien.

## Menjalankan

```bash
cd backend
python -m venv ../.venv && ../.venv/bin/pip install -r ../requirements.txt
cp ../.env.example ../.env                # isi MAGMA_MODE=live + kredensial

export PYTHONPATH=.
../.venv/bin/python -m flask --app run.py init-db
../.venv/bin/python -m flask --app run.py seed-demo --email manager@kaldera.local --password 'ganti-saya-123'
../.venv/bin/python -m flask --app run.py poll-magma     # mock: fixture; live: API asli
../.venv/bin/python run.py                               # http://127.0.0.1:5000
```

`DATABASE_URL=sqlite:///kaldera.db` (path relatif) disimpan oleh
Flask-SQLAlchemy di `backend/instance/kaldera.db`; keduanya diabaikan git.

Produksi: jalankan `gunicorn -w 1 --threads 4 run:app` (satu proses pemegang
penjadwal), `TRUSTED_PROXY_HOPS=1` di belakang Caddy, dan `RATELIMIT_STORAGE_URI`
Redis bila proses lebih dari satu. `FLASK_DEBUG` harus tetap `false`.

Akun pengelola: `flask --app run.py create-manager --email ... --password ...`.

## Cek lingkungan model

Model hipotermia adalah artefak joblib dari scikit-learn. Versi pustaka yang
berbeda dari saat pelatihan membuat sklearn memperingatkan
`InconsistentVersionWarning`, dan prediksi bisa bergeser diam-diam. Periksa
sebelum deploy atau setelah `pip install`:

```bash
.venv/bin/python tools/check_model_env.py            # 0 siap, 1 gagal, 2 peringatan
.venv/bin/python tools/check_model_env.py --strict   # peringatan dihitung gagal (CI)
.venv/bin/python tools/check_model_env.py --json     # keluaran mesin
```

Yang diperiksa: versi Python (>=3.11), setiap paket `requirements.txt` beserta
batas versinya, impor numpy/joblib/sklearn, kontrak artefak (8 fitur, 4 kelas,
urutan fitur sama dengan `app.ml.features.FEATURES`), versi sklearn saat model
dilatih, dan uji prediksi dingin vs hangat.

## Mode MAGMA

- `MAGMA_MODE=mock` (default): respons contoh dari `backend/tests/fixtures/magma`.
- `MAGMA_MODE=live`: butuh `MAGMA_APP_ID` + `MAGMA_SECRET_KEY`.

Diagnosa kredensial tanpa menarik data:

```bash
PYTHONPATH=. RUN_SCHEDULER=false ../.venv/bin/python -m flask --app run.py magma-check
```

Kredensial MAGMA adalah JWT berumur pendek (sekitar 3 hari, `exp` di dalam
token). Bila sudah kedaluwarsa, WAF di depan MAGMA membalas **HTTP 403 berisi
HTML "Request Rejected"** — bukan 401 JSON, dan bukan gangguan jaringan.
`magma-check` dan `poll-magma` membedakan keduanya; minta secret baru di portal
MAGMA lalu perbarui `MAGMA_SECRET_KEY`.

### Aturan token

1. **Coba token dulu.** Setiap request memakai token tersimpan (memori/berkas
   `0600`). Login hanya bila token belum ada, sudah melewati `expired_at`, atau
   server membalas **401** — login dibatasi 1x sukses per jam.
2. Setelah 401: login **tepat satu kali**, lalu request diulang. 401 kedua =
   kredensial bermasalah (berhenti, tanpa loop).
3. Login tidak pernah paralel (satu lock); token hasil login dipakai bersama.
4. `429` tidak diulang: `MagmaRateLimited` + `Retry-After` + cooldown global,
   sehingga job berikutnya tidak menembak sebelum jendela pulih.
5. `5xx`/timeout: backoff eksponensial berbatas + jitter.
6. Kredensial tidak pernah masuk log, pesan error, atau respons.

## Endpoint

Data kebencanaan selalu memuat `source`, `source_url`, `source_time`,
`fetched_at`, `stale`, `disclaimer`.

| Endpoint | Isi |
|---|---|
| `GET /api/health` | status DB, penjadwal, job terakhir, status token MAGMA |
| `GET /api/volcanoes`, `GET /api/volcanoes/{code}` | status, label, VAR/VEN/VONA/press resmi apa adanya |
| `GET /api/volcanoes/{code}/visual` | frame CCTV/IRCAM/thermal terbaru (immutable) |
| `GET /api/volcanoes/{code}/helicorder` | seismometer + URL gambar helicorder |
| `GET /api/alerts`, `GET /api/alerts/{identifier}` | peringatan CAP + isi CAP terurai |
| `GET /api/hazards` | gerakan tanah, gempa, statistik aktivitas 1 hari (VAR/VEN/VONA), rekomendasi teknis terbaru — dipakai panel Aktivitas MAGMA |
| `GET /api/hazards/{ground|quake}/{id}` | detail item geohazard dari cache |
| `GET /api/press`, `GET /api/press/{id}` | siaran pers PVMBG (metadata) |
| `GET /api/trails`, `GET /api/trails/{id}` | jalur, fasilitas, paparan KRB |
| `GET /api/trails/{id}/conditions?start=&hours=` | kelas cuaca per jam + gerbang keputusan |
| `GET /api/volcanoes/{code}/analysis?hours=` | analisis realtime semua gunung: cuaca puncak, risiko hipotermia, gerbang, VAR/VEN/VONA, gempa ≤150 km |
| `GET /api/geo/hazards?layers=quake,ground,volcano` | FeatureCollection GeoJSON untuk lapisan peta MAGMA (dipakai semua peta: beranda, gunung, jalur, rencana, mode pendakian) |
| `GET /api/geo/near?lat=&lon=&radius_km=` | kejadian MAGMA di sekitar satu titik |
| `GET /api/compare?trails=a,b` | perbandingan faktor, tanpa skor tunggal |
| `GET /api/source?code=&limit=` | nilai mentah MAGMA untuk pencocokan panitia |
| `GET /api/offline`, `GET /api/offline/{mountain}/manifest` | paket offline |
| `GET /api/v1/mountains/{id}/offline-bundle?hours=` | paket `data`: MAGMA resmi, cuaca Open-Meteo, risiko hipotermia per pos |
| `POST /api/plans`, `/checkin`, `/close`, `POST /api/sos` | rencana, check-in, SOS idempoten |
| `POST /api/auth/login`, `GET /api/manager/*`, `POST /api/manager/sos/{id}/close` | dashboard pengelola (login) |

## Modul Risiko Hipotermia

- Latih ulang artefak dari `backend`: `python -m app.ml.train_hypothermia`.
  Skrip menolak menyimpan model bila Macro F1 test <= 0,90.
- Artefak: `backend/app/ml/hypothermia_hgb.joblib` (HGB, delapan fitur,
  baseline Explainable AI, metadata domain `cold_stress_only`).
- Endpoint memakai envelope `data`. `official_magma` tetap terpisah dan tidak
  diubah model; hasil analisis ada di `data.supporting_weather` dan
  `data.trails[].segment_hypothermia_risk`.
- Cuaca diambil dari Open-Meteo dengan cache SQLite
  (`HYPOTHERMIA_CACHE_DB`, bawaan 3 jam). Tidak ada API proprietary.

## Keamanan

- `ProxyFix` dengan `TRUSTED_PROXY_HOPS` eksplisit: rate limit per IP benar di
  belakang Caddy; tanpa ini semua klien berbagi IP proxy.
- Rate limit default 200/menit per IP + limit khusus (login 10/jam, buat
  rencana 10/jam, check-in 60/menit, SOS 10/menit, conditions 30/menit).
  Header `X-RateLimit-*` aktif; 429 menyertakan `Retry-After`.
- `SECRET_KEY` default ditolak saat `APP_ENV=production`; `MAGMA_MODE=live`
  tanpa kredensial juga ditolak di production.
- Header: `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy`, HSTS bila `FORCE_HTTPS`/HTTPS.
- Cache: publik `max-age=PUBLIC_CACHE_SECONDS`; endpoint berisi token/PII
  (`/api/plans`, `/api/manager`, `/api/sos`, `/api/auth`) selalu `no-store`.
- Input divalidasi pydantic (`extra=forbid`), termasuk penolakan karakter
  kontrol pada nama (mencegah header injection email). Token rencana
  divalidasi bentuknya sebelum query; payload dibatasi `MAX_CONTENT_LENGTH`.
- Pengelola dibatasi `volcano_codes`: rencana, SOS, dan penutupan jalur hanya
  untuk gunung yang dikelolanya (`admin`/daftar kosong = semua).
- Email: header dibersihkan dari CR/LF, alamat divalidasi, `SMTP_SSL` untuk port
  465, timeout pendek, alamat penerima tidak dicatat di log. SOS dikirim di
  latar belakang bila SMTP aktif sehingga request SOS tidak menunggu SMTP.

## Kecepatan, availability, reliability

- Satu `httpx.Client` bersama (keep-alive, batas koneksi) untuk MAGMA/cuaca.
- Prakiraan cuaca 3-4 titik diambil paralel (`WEATHER_FETCH_WORKERS`), bukan
  berurutan; hasil disimpan satu baris per titik (upsert), bukan menumpuk.
- Stale-if-error cuaca: bila BMKG/Open-Meteo gagal, cache lama disajikan dengan
  `stale=true` + `error`, bukan panel kosong.
- Waktu BMKG/Open-Meteo dinormalkan ke UTC sebelum dibandingkan dengan `start`.
- SQLite: WAL, `busy_timeout`, `foreign_keys`, `synchronous=NORMAL`; indeks
  komposit untuk query panas (VAR/VEN/VONA/cuaca/rencana/checkin).
- Job pemeliharaan: purge rencana (retensi PII) tiap 6 jam, prune
  `remote_record` (200/kind) tiap 6 jam, prune cache cuaca harian.
- Overdue: email dicoba ulang maksimal 6 kali; `overdue_notified_at` hanya
  diisi setelah email benar-benar terkirim.
- Health check tidak menembak jaringan dan tidak terkena rate limit.

## Katalog jalur pendakian

Jalur OSM dibundel sebagai berkas, bukan diambil saat runtime:

```bash
# sekali saat menyiapkan rilis (butuh jaringan ke Overpass)
python tools/fetch_osm.py --out /tmp/osm                    # way OSM + jalan akses per gunung
python tools/build_trail_catalog.py --osm /tmp/osm --out backend/data/trails/catalog.json

# di mesin/CI tanpa jaringan
cd backend && PYTHONPATH=. ../.venv/bin/python -m flask seed-mountains
cd backend && PYTHONPATH=. ../.venv/bin/python -m flask seed-trails
```

`seed-trails` menulis `mountain` + `trail` + `poi`. Setiap baris menyimpan
`data_source` eksplisit: "OpenStreetMap (ODbL 1.0) — belum diverifikasi
KALDERA". Rute `derived` adalah garis lurus dari akses jalan terdekat ke puncak
dan diberi label "bukan jalur pendakian resmi". Tidak ada jalur OSM yang
ditampilkan sebagai jalur resmi PVMBG/pengelola.

Katalog memuat 66 gunung; tiga sisanya (Anak Krakatau, Sangeangapi, Batutara)
tidak punya way kaki di OSM karena merupakan pulau vulkanik terpencil, sehingga
memakai rute pendekatan berlabel "estimasi" atau data contoh yang ditandai
eksplisit. Semua 69 gunung MAGMA tetap punya minimal satu jalur bergemetri.

Way OSM yang ujungnya bersambung disatukan otomatis (`stitch_ways`, toleransi
60 m, batas 30 km) supaya satu jalur pendakian tidak muncul sebagai beberapa
potongan. `seed-trails` juga mengisi elevasi per titik dari tile DEMNAS dan
memperbarui jalur yang sudah dipakai `hike_plan` di tempat (FK aman, tanpa
salinan duplikat).

`GET /api/volcanoes/{code}/analysis` selalu mengembalikan data MAGMA; bila
sumber cuaca sedang dibatasi (kuota/jaringan) atau analisis lain sedang padat,
`weather.error` diisi dan sisa payload tetap disajikan (tidak ada 5xx).

## Pemanfaatan API MAGMA

Endpoint yang dipanggil poller (jadwal di `POLL_INTERVALS`): `volcano/list`,
`list/status-date`, `var/{code}`, `ven/latest`, `vona/latest`, `cap/feed` +
`cap/ven|vona/{id}` untuk notis baru, `press-release`, `ground-movement`,
`earthquake-tsunami`, `geohazard-dashboard/statistics|rektek`,
`volcano/visual`, `volcano/helicorder`. `my-location` dipakai CLI
`compute-exposure` (pra-hitung paparan jalur).

Sengaja **tidak** diproksikan (bukan data cache; akan memakan kuota/berisiko
melanggar batas): semua endpoint `filter` (butuh rentang tanggal live),
`area/*` (dataset statis besar), `map-layer/wms` (izin layer masih
[KONFIRMASI]), dan isi lengkap `press-release/{route}` (HTML besar; backend
hanya menyimpan metadata). Semua endpoint tersebut sudah diverifikasi bentuk
responsnya dan pemetaannya ke data cache didokumentasikan di `APIdocs.md`.

## Pengujian

```bash
cd backend
PYTHONPATH=. ../.venv/bin/python -m pytest -q
```

Mencakup: aturan token, parser respons MAGMA, tabel gerbang keputusan, ambang
cuaca (termasuk suhu puncak hanya di puncak), alur rencana/check-in/SOS,
scoping pengelola, endpoint hazards/press/visual/helicorder, kebijakan cache,
dan penolakan header injection.

## Batas yang masih terbuka

- Nama field BMKG mengikuti respons publik; verifikasi ulang bila BMKG berubah.
- Pra-hitung paparan jalur (`tools/compute_exposure.py`) dan pembuat paket
  offline belum termasuk; CLI `compute-exposure` mengisi `trail_exposure` bila
  `MAGMA_MODE=live`.
- Saran jam mulai (F6, P1) dan WMS proxy belum diimplementasi.
- Web Push sudah ada: `app/push/` (langganan tanpa akun, VAPID, dispatcher) dan
  handler `frontend/public/push-sw.js`.
- Paket offline sudah ada: `app/api/bundles.py` + `app/api/offline.py`
  (manifest) dan pengunduh di `frontend/src/offline/`.
- Model hipotermia sudah ada di `app/ml/`; cache cuacanya diatur
  `HYPOTHERMIA_CACHE_DB`.
