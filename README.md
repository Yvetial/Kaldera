# KALDERA

Aplikasi pemantauan status gunung api Indonesia dan perencanaan pendakian.
Status resmi diambil dari **MAGMA / PVMBG (Badan Geologi)**, cuaca dari
**Open-Meteo**, dan risiko hipotermia dihitung model lokal. KALDERA **tidak**
membuat skor gabungan dan tidak pernah menyebut sebuah gunung "aman" — status
resmi selalu ditampilkan terpisah dari analisis internal.

| Bagian | Teknologi |
|---|---|
| Backend | Python 3.11+ · Flask 3 · SQLAlchemy 2 · APScheduler · gunicorn |
| Basis data | SQLite (WAL) — `backend/instance/kaldera.db` |
| Frontend | React 19 · Vite 8 · TypeScript · Tailwind v4 · MapLibre GL |
| PWA | Service worker (Workbox) · paket offline · Web Push (VAPID) |
| Model | scikit-learn HistGradientBoosting (`backend/app/ml/`) |

## Ringkasan produk (untuk juri)

**KALDERA** (Kaldera Alam Nusantara: Data, Edukasi, Rencana, Aksi) adalah
aplikasi web/PWA pemantauan gunung api Indonesia yang menggabungkan tiga hal
dalam satu alur kerja: **status resmi MAGMA/PVMBG**, **perencanaan pendakian
dengan jalur dan cuaca per jam**, serta **analisis internal risiko hipotermia
berbasis cuaca dan medan**. KALDERA tidak membuat skor gabungan, tidak
menyebut gunung mana pun "aman", dan tidak pernah mengubah status resmi.

### Permasalahan yang diselesaikan

1. Informasi status gunung api tersebar di banyak kanal dan sulit dibaca cepat
   oleh pendaki awam; pendaki butuh satu tempat yang jelas membedakan **status
   resmi** dari **analisis internal**.
2. Pendaki sering berangkat tanpa gambaran kondisi jalur: elevasi tiap pos,
   estimasi durasi, dan cuaca di ketinggian yang berbeda jauh dari kota.
3. Di atas 2.600 mdpl dengan angin kencang, hujan, dan pakaian basah, risiko
   hipotermia naik drastis tetapi tidak pernah dihitung secara kuantitatif.
4. Sinyal seluler hilang di jalur pendakian, sedangkan data yang dibutuhkan
   harus sudah tersedia **sebelum** berangkat.

### Fitur utama dan cara kerja

| Fitur | Cara kerja |
|---|---|
| Beranda peta | Peta MapLibre dengan penanda gunung, ringkasan nasional, dan kejadian terdekat; hover menampilkan kartu ringkas dan pratinjau 3D |
| Detail gunung | Status resmi MAGMA (level, rekomendasi, waktu ambil, penanda `stale`) ditampilkan terpisah dari aktivitas dan analisis internal |
| Jalur & profil elevasi | Katalog jalur OSM berlabel "bukan jalur resmi", profil elevasi, estimasi durasi per pos, dan kondisi cuaca per jam |
| Rencana pendakian | Rencana dengan tautan token, check-in, mode pendakian (GPS, SOS), dan kartu bagikan |
| Peringatan | Umpan CAP, VONA, VEN, gempa, gerakan tanah, dan siaran pers dengan waktu perbarui |
| Paket offline | Bundel status, jalur, cuaca, dan risiko hipotermia per segmen disimpan ke IndexedDB agar terbaca tanpa sinyal |
| Akun | Sinkronisasi rencana dan riwayat pendakian ke server; tetap bisa dipakai tanpa akun |

**Alur offline.** Pengguna membuka detail gunung/jalur saat masih ada sinyal,
lalu menekan *Unduh paket offline*. Backend merakit satu JSON
(`GET /api/v1/mountains/{id}/offline-bundle`) berisi status resmi terakhir,
geometri jalur, prakiraan cuaca per jam, dan `segment_hypothermia_risk` per pos.
Frontend menyimpannya di IndexedDB (Dexie) beserta waktu unduh. Saat offline,
semua halaman membaca paket lokal, menampilkan label "data per <waktu>", dan
memberi tanda kedaluwarsa bila paket lebih tua dari ambang. Check-in dan SOS
diantrekan lokal lalu dikirim saat jaringan kembali.

**Disclaimer keselamatan.** Setiap objek risiko memuat teks tetap:
*"Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status
resmi PVMBG."* KALDERA bukan kanal peringatan resmi; keputusan beraktivitas
tetap mengikuti PVMBG, pengelola gunung, dan pemandu.

### Pemanfaatan API MAGMA Indonesia

Autentikasi dilakukan **hanya di server**: `POST /api/login/stakeholder` dengan
App ID dan Secret Key dari variabel lingkungan, lalu bearer token disimpan di
berkas terlindungi (`MAGMA_TOKEN_FILE`) dan dipakai ulang. Tidak ada kredensial
maupun token di kode klien.

| Endpoint MAGMA | Dipakai untuk | Interval tarik |
|---|---|---|
| `/api/v2/volcano/list` | Katalog dan koordinat gunung api | 24 jam |
| `/api/v2/volcano/list/status-date` | Status resmi per gunung + waktu | 10 menit |
| `/api/v2/volcano/var/{code}` | Aktivitas vulkanik terkini | 30 menit |
| `/api/v2/volcano/ven/latest`, `/vona/latest` | Notifikasi abu vulkanik | 5 menit |
| `/api/v2/press-release` | Siaran pers resmi | 30 menit |
| `/api/v2/ground-movement`, `/latest` | Gerakan tanah | 10 menit |
| `/api/v2/earthquake-tsunami` | Gempa dan tsunami | 10 menit |
| `/api/v2/geohazard-dashboard/statistics`, `/rektek` | Statistik dan rekap tektonik | 1 jam |
| `/api/v2/volcano/visual`, `/helicorder` | Citra visual dan seismik | 15 menit |
| `/api/public/cap/feed` | Umpan CAP | 60 detik |
| `/api/public/geohazard/my-location` | Bahaya di sekitar titik pengguna | sesuai permintaan |

**Caching server-side.** Setiap hasil tarikan disimpan di SQLite beserta
`fetched_at`. Permintaan pengguna dilayani dari basis data, bukan langsung ke
MAGMA, sehingga satu tarikan melayani banyak pengguna. Interval tercepat adalah
60 detik (CAP) — jauh di atas larangan polling < 3 detik — dan login dibatasi
maksimum sekali per jam.

**Penanganan data kedaluwarsa.** Ambang `STALE_THRESHOLDS` per jenis data
(contoh: status gunung 30 menit, CAP 5 menit, VEN/VONA 2 jam). Bila data
melewati ambang, respons diberi `stale: true` dan UI menampilkan waktu ambil
serta peringatan; `/api/health` berubah menjadi `degraded` (HTTP 503). Bila
MAGMA gagal, data terakhir tetap disajikan dengan penanda kedaluwarsa, bukan
dikosongkan atau dikarang.

### Tautan repository

- Kode sumber: <https://github.com/Yvetial/Kaldera>
- Branch pengembangan utama: `main` (riwayat pengembangan lengkap, termasuk
  branch `kaldera-v1.0` dan `account-sistem`)

### Penggunaan asisten AI

Sesuai ketentuan kompetisi, seluruh penggunaan asisten AI diungkapkan berikut.
Setiap keluaran AI ditinjau, diuji, dan dipertanggungjawabkan oleh tim.

| Asisten | Kegunaan spesifik |
|---|---|
| Codex CLI (OpenAI) | Scaffolding modul backend dan komponen frontend, refactor, penulisan dokumentasi, dan debugging terarah |
| DeepSeek 4.1 Flash 1017 (DeepSeek) via Keybit | Penyusunan awal modul ML hipotermia, skrip audit dependensi, dan pemeriksaan konsistensi kontrak JSON |
| ChatGPT (OpenAI) | Diskusi desain antarmuka, penyuntingan teks, dan tinjauan alur pengguna |

Asisten AI tidak dipakai untuk mengambil keputusan keselamatan, tidak menghasilkan
data MAGMA, dan tidak menggantikan verifikasi terhadap sumber resmi.

---

---

## Daftar isi

Ringkasan produk, pemanfaatan API MAGMA, dan penggunaan asisten AI ada di
bagian [Ringkasan produk](#ringkasan-produk-untuk-juri) di atas; nomor di bawah
hanya panduan teknis.

1. [Prasyarat](#1-prasyarat)
2. [Menjalankan cepat (5 menit)](#2-menjalankan-cepat-5-menit)
3. [Konfigurasi `.env`](#3-konfigurasi-env)
4. [Kredensial MAGMA](#4-kredensial-magma)
5. [Perintah CLI](#5-perintah-cli)
6. [Menjalankan pengujian](#6-menjalankan-pengujian)
7. [Menjalankan di produksi](#7-menjalankan-di-produksi)
8. [Memecahkan masalah](#8-memecahkan-masalah)
9. [Struktur proyek](#9-struktur-proyek)
10. [Batas yang disengaja](#10-batas-yang-disengaja)

---

## 1. Prasyarat

### Wajib

| Perangkat | Versi | Catatan |
|---|---|---|
| Python | **≥ 3.11** | Kode memakai `datetime.UTC`. Proyek dikembangkan di 3.13. |
| Node.js | **^20.19 atau ≥ 22.12** | Batas dari Vite 8. Diuji dengan Node 24. |
| npm | ≥ 10 | Ikut Node. |
| SQLite | ≥ 3.35 | Untuk `sqlite3` CLI saat backup; Python sudah membawa modulnya. |

### Opsional

- `build-essential`, `gfortran`, `python3-dev` — hanya bila pip harus
  mengompilasi numpy/scikit-learn dari sumber (lihat
  [numpy SIGILL](#numpy-sigill-illegal-instruction)).
- `nginx` — menyajikan `frontend/dist` dan mem-proxy `/api` di produksi.
- `redis` — hanya bila API dijalankan lebih dari satu proses (rate limit bersama).

### Jaringan keluar yang dipakai

| Tujuan | Untuk apa | Boleh gagal? |
|---|---|---|
| `https://vsi.esdm.go.id/data` | API MAGMA (status resmi) | Ya — API menyajikan cache |
| `https://api.open-meteo.com` | prakiraan cuaca | Ya — ada stale-if-error |
| `https://tiles.openfreemap.org` | tile peta (dipanggil **browser**) | Tidak — peta kosong |
| SMTP Anda | email SOS/overdue | Ya — fitur email mati |
| `https://fcm.googleapis.com` dll. | Web Push | Ya — push mati |

---

## 2. Menjalankan cepat (5 menit)

Semua perintah di bawah dijalankan **dari akar repo** kecuali disebut lain.
Mode `mock` memakai fixture di `backend/tests/fixtures/magma`, jadi **tidak butuh
kredensial MAGMA** dan tidak memanggil internet.

### 2.1 Siapkan Python

```bash
cd kaldera
python3 -m venv .venv
.venv/bin/pip install -U pip wheel
.venv/bin/pip install -r requirements.txt
```

`requirements.txt` ada di **akar repo** (bukan di `backend/`).

### 2.2 Buat `.env`

```bash
cp .env.example .env

# isi SECRET_KEY dengan nilai acak, dan set mode tanpa kredensial
sed -i "s|^SECRET_KEY=.*|SECRET_KEY=$(openssl rand -hex 32)|" .env
sed -i "s|^MAGMA_MODE=.*|MAGMA_MODE=mock|" .env
```

Hasil yang diharapkan di dua baris itu:

```ini
SECRET_KEY=<64 karakter heksadesimal>
MAGMA_MODE=mock
```

> `.env.example` saat ini masih menulis `MAGMA_MODE=demo`. Nilai itu **ditolak**
> (`MAGMA_MODE harus 'mock' atau 'live'`). Yang diterima hanya `mock` dan `live`.

`SECRET_KEY` menandatangani token rencana pendakian. Kalau diganti, semua tautan
`/rencana/<token>` yang sudah dibagikan menjadi tidak valid.

### 2.3 Isi basis data

```bash
cd backend

# 1. skema
PYTHONPATH=. ../.venv/bin/python -m flask --app run.py init-db

# 2. data contoh berlabel (gunung Anak Krakatau + akun pengelola demo)
PYTHONPATH=. ../.venv/bin/python -m flask --app run.py seed-demo \
  --email manager@kaldera.local --password 'ganti-saya-123'

# 3. tarik status MAGMA (mock: dari fixture, tanpa jaringan)
PYTHONPATH=. ../.venv/bin/python -m flask --app run.py poll-magma

# 4. katalog gunung + jalur (dibaca dari tabel `volcano`, jadi setelah langkah 3)
PYTHONPATH=. ../.venv/bin/python -m flask --app run.py seed-mountains
PYTHONPATH=. ../.venv/bin/python -m flask --app run.py seed-trails
```

Keluaran yang diharapkan: `Tabel dibuat.`, `Data demo siap.`, ringkasan
`volcanoes/statuses/ven/...`, `2 gunung ditambahkan. Total: 3.`, dan
`Gunung: 2 · jalur baru: 4 · POI: 8`.

### 2.4 Jalankan API

```bash
cd backend
PYTHONPATH=. ../.venv/bin/python run.py
```

Berjalan di `http://127.0.0.1:5000` (`HOST`/`PORT` bisa diubah di `.env`).
Reloader sengaja dimatikan agar penjadwal tidak berjalan dua kali.

Uji:

```bash
curl -s http://127.0.0.1:5000/api/health | python3 -m json.tool | head -8
# harapan: "status": "ok", "database": "ok"
```

### 2.5 Jalankan frontend

Terminal kedua:

```bash
cd frontend
npm ci
npm run dev
```

Buka `http://127.0.0.1:5173`. Vite mem-proxy `/api` ke `http://127.0.0.1:5000`
(ubah dengan `VITE_API_TARGET`). Frontend tidak pernah memegang kredensial MAGMA.

### 2.6 Akun yang bisa dipakai

| Peran | URL | Kredensial |
|---|---|---|
| Pengelola (dashboard) | `/pengelola/masuk` | `manager@kaldera.local` / `ganti-saya-123` |
| Pendaki (akun opsional) | `/masuk` → tab **Daftar** | daftar sendiri |

Buat pengelola tambahan:

```bash
cd backend
PYTHONPATH=. ../.venv/bin/python -m flask --app run.py create-manager \
  --email kamu@contoh.id --volcano-codes KRA,MER
```

Kosongkan `--password` agar sandi acak dibuat (tidak dicetak). `--volcano-codes`
kosong = akses semua gunung.

---

## 3. Konfigurasi `.env`

`.env` **selalu** dibaca dari akar repo (`PROJECT_ROOT/.env`), bukan dari
direktori kerja. Berkas ini di-`.gitignore`; jangan pernah di-commit.

### Inti

| Kunci | Bawaan | Arti |
|---|---|---|
| `APP_ENV` | `development` | `production` mengaktifkan semua guard (lihat §7.1). |
| `SECRET_KEY` | — | Acak ≥ 32 karakter. Di produksi, nilai lemah/marker (`ganti-`, `secret`, `example`, …) ditolak. |
| `DATABASE_URL` | `sqlite:///kaldera.db` | Path relatif diselesaikan ke `backend/instance/`. |
| `AUTO_CREATE_DB` | `false` | `true` hanya untuk pengembangan; produksi wajib `false` + `init-db`. |
| `DATA_DIR` | `data` | Cache terrain DEMNAS & paket offline (relatif = akar repo). |
| `HOST` / `PORT` | `127.0.0.1` / `5000` | Hanya dipakai `python run.py`. |

### MAGMA

| Kunci | Bawaan | Arti |
|---|---|---|
| `MAGMA_MODE` | `mock` | **Hanya** `mock` atau `live`. |
| `MAGMA_BASE_URL` | `https://vsi.esdm.go.id/data` | Endpoint resmi. |
| `MAGMA_APP_ID`, `MAGMA_SECRET_KEY` | kosong | Wajib untuk `live`. |
| `MAGMA_FIXTURE_DIR` | `backend/tests/fixtures/magma` | Sumber data `mock`. |
| `MAGMA_TOKEN_FILE` | `backend/.cache/magma_token.json` | Token dipakai ulang antar-restart (0600). |
| `WATCHED_VOLCANO_CODES` | `KRA,SMR,MER` | Gunung yang dipantau lebih rapat. |
| `ALLOW_MOCK_IN_PRODUCTION` | `false` | `true` hanya untuk demo publik yang memang memakai data contoh. |

### Penjadwal

| Kunci | Bawaan | Arti |
|---|---|---|
| `POLLER_ENABLED` | `true` | Menarik data MAGMA ke cache. |
| `MAINTENANCE_ENABLED` | `true` | Alarm overdue, retensi PII, prune. Jalan tanpa poller. |
| `RUN_SCHEDULER` | `true` | **Hanya satu** proses boleh `true`. Worker tambahan: `false`. |

API hanya **membaca cache**; worker yang mengisi. Karena itu API tetap melayani
permintaan meski MAGMA sedang tidak bisa dihubungi.

### Cuaca & model

| Kunci | Bawaan | Arti |
|---|---|---|
| `WEATHER_ENABLED` | `false` | Ambil prakiraan cuaca. |
| `WEATHER_FETCH_WORKERS` | `4` | Titik cuaca diambil paralel. |
| `HYPOTHERMIA_CACHE_DB` | `backend/.cache/hypothermia_weather.sqlite3` | Cache prakiraan. |
| `HYPOTHERMIA_CACHE_SECONDS` | `10800` | Umur cache (3 jam). |
| `HYPOTHERMIA_MODEL_PATH` | kosong | Kosong = artefak bawaan. **Kalau diisi wajib path absolut.** |
| `WEATHER_RULES_PATH` | `config/weather_rules.yaml` | Ambang gerbang keputusan. |

### Proxy, keamanan, batas laju

| Kunci | Bawaan | Arti |
|---|---|---|
| `TRUSTED_PROXY_HOPS` | `1` | Jumlah reverse proxy tepercaya. `0` = akses langsung. |
| `FORCE_HTTPS` | `true` | Kirim HSTS. Wajib `TRUSTED_PROXY_HOPS ≥ 1`. |
| `RATELIMIT_ENABLED` | `true` | Batas laju per IP. |
| `RATELIMIT_STORAGE_URI` | `kaldera-memory://` | `memory` hanya aman untuk **satu** proses. Multi-proses: `redis://…`. |
| `PUBLIC_CACHE_SECONDS` | `60` | `max-age` respons publik. |

### Email & push (opsional)

| Kunci | Arti |
|---|---|
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Email SOS & alarm overdue. Kosong = email mati, fitur lain tetap jalan. |
| `SMTP_STARTTLS`, `EMAIL_ASYNC` | TLS & kirim di latar belakang. |
| `PUSH_ENABLED`, `VAPID_SUBJECT` | Web Push. `VAPID_SUBJECT` harus `mailto:` yang benar-benar dibaca. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Kunci eksplisit (pilih salah satu jalur). |
| `VAPID_KEY_FILE` | `backend/instance/vapid.json` — dibuat `push-keygen`, mode 0600. |

Membuat kunci push (sekali saja):

```bash
cd backend
PYTHONPATH=. ../.venv/bin/python -m flask --app run.py push-keygen
```

**Jangan biarkan `vapid.json` hilang saat redeploy** — kunci baru membuat semua
langganan lama tidak valid.

---

## 4. Kredensial MAGMA

Minta `app_id` + `secret_key` di portal MAGMA (PVMBG). Bentuknya:

- `MAGMA_APP_ID` — UUID, sama dengan klaim `sub` di dalam token.
- `MAGMA_SECRET_KEY` — **JWT** yang berlaku ± 3 hari (`iat` → `exp`).

### Cek kredensial tanpa menarik data

```bash
cd backend
PYTHONPATH=. RUN_SCHEDULER=false ../.venv/bin/python -m flask --app run.py magma-check
```

Keluaran sehat berakhir dengan `hasil : login OK`. `RUN_SCHEDULER=false` mencegah
perintah sekali-jalan ini menyalakan penjadwal; `.env` Anda tidak berubah.

### Membedakan jenis kegagalan

| Respons MAGMA | Arti | Tindakan |
|---|---|---|
| `401` JSON `Invalid app_id or secret_key` | kredensial salah | periksa `app_id`/`secret_key` |
| `403` **HTML** `Request Rejected` | diblokir WAF | token kemungkinan **kedaluwarsa/dicabut** → minta baru |
| `403` JSON | `app_id` dinonaktifkan | hubungi pengelola portal |
| `429` | batas login | tunggu `Retry-After` |

WAF membalas HTML, bukan JSON — ini **bukan** masalah jaringan. Koneksi yang
sehat tetap membalas `400` JSON normal bila parameter tidak lengkap. `magma-check`
dan `poll-magma` sudah membedakan ketiganya.

Bila token kedaluwarsa, API tetap menyajikan cache lama dengan penanda `stale`
dan `/api/health` menjadi `503 degraded`. Tidak ada data yang hilang.

---

## 5. Perintah CLI

Semua dijalankan dari `backend/` dengan `PYTHONPATH=.` dan
`../.venv/bin/python -m flask --app run.py <perintah>`.

| Perintah | Fungsi |
|---|---|
| `init-db` | Buat semua tabel. Jalankan sekali di instalasi baru. |
| `create-manager --email … [--password …] [--volcano-codes KRA,MER]` | Buat akun pengelola. |
| `seed-demo [--email …] [--password …]` | Data contoh berlabel (Anak Krakatau). Bukan jalur resmi. |
| `seed-mountains` | Isi tabel `mountain` + bbox dari tabel `volcano`. |
| `seed-trails [--catalog PATH] [--keep/--replace] [--enrich/--no-enrich]` | Isi jalur + POI + elevasi dari katalog OSM. |
| `enrich-trails [--zoom 12] [--limit 0]` | Isi elevasi titik jalur dari tile DEMNAS. |
| `poll-magma [--full/--no-var]` | Satu siklus polling manual. |
| `magma-check` | Diagnosa kredensial tanpa menarik data (exit 1 gagal, 3 dibatasi). |
| `check-overdue` | Kirim alarm rencana yang lewat waktu turun. |
| `purge-plans` | Hapus rencana melewati `PLAN_RETENTION_DAYS`. |
| `compute-exposure [--trail ID …]` | Pra-hitung paparan jalur (butuh `MAGMA_MODE=live`). |
| `prune-weather [--days 14]` | Bersihkan cache cuaca. |
| `push-dispatch` | Kirim notifikasi push yang tertunda. |
| `push-keygen` | Buat pasangan kunci VAPID. |

### Urutan yang benar di basis data kosong

```
init-db → (seed-demo) → poll-magma → seed-mountains → seed-trails → create-manager
```

`seed-mountains` membaca tabel `volcano`; kalau `poll-magma` belum jalan, hasilnya
`0 gunung`. `poll-magma` dengan `MAGMA_MODE=mock` tidak butuh jaringan.

---

## 6. Menjalankan pengujian

### Backend

```bash
cd backend
PYTHONPATH=. ../.venv/bin/python -m pytest -q          # 117 tes
```

Atau dari akar repo: `PYTHONPATH=. .venv/bin/python -m pytest backend/tests -q`.

### Frontend

```bash
cd frontend
npx tsc -b            # typecheck
npx vitest run        # 77 tes di 15 berkas
npm run lint          # oxlint
npm run build         # tsc -b + vite build
```

### Lint backend (opsional)

```bash
.venv/bin/python -m ruff check backend/app
```

### Kesiapan lingkungan model

```bash
.venv/bin/python tools/check_model_env.py            # 0 siap, 1 gagal, 2 peringatan
.venv/bin/python tools/check_model_env.py --strict   # peringatan dihitung gagal (CI)
.venv/bin/python tools/check_model_env.py --json
```

Yang diperiksa: versi Python, setiap paket `requirements.txt` beserta batas
versinya, impor numpy/joblib/sklearn, kontrak artefak (8 fitur, 4 kelas), versi
sklearn saat model dilatih, dan uji prediksi dingin vs hangat.

> Peringatan yang normal muncul: artefak dibuat dengan scikit-learn **1.9.1**
> sedangkan yang terpasang lebih baru. Prediksi masih berjalan, tetapi bisa
> bergeser. Hilangkan dengan memasang `scikit-learn==1.9.1` **atau** melatih ulang
> model di mesin Anda.

### Melatih ulang model

```bash
cd backend
PYTHONPATH=. ../.venv/bin/python -m app.ml.train_hypothermia
```

Skrip menolak menyimpan bila Macro F1 test ≤ 0,90.

---

## 7. Menjalankan di produksi

Ringkasan di bawah cukup untuk satu server. Detail operasional (backup, rotasi
rahasia, retensi data) ada di [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

### 7.1 Nilai `.env` yang wajib

```ini
APP_ENV=production
SECRET_KEY=<acak ≥32 karakter — JANGAN diganti setelah ada token beredar>
DATABASE_URL=sqlite:///kaldera.db
AUTO_CREATE_DB=false
TRUSTED_PROXY_HOPS=1
FORCE_HTTPS=true
MAGMA_MODE=live
MAGMA_APP_ID=<dari portal>
MAGMA_SECRET_KEY=<dari portal>
POLLER_ENABLED=true
MAINTENANCE_ENABLED=true
RUN_SCHEDULER=true
RATELIMIT_STORAGE_URI=redis://127.0.0.1:6379/0   # wajib bila >1 proses
```

Guard menolak start bila: `SECRET_KEY` lemah, `MAGMA_MODE=mock` tanpa
`ALLOW_MOCK_IN_PRODUCTION`, `AUTO_CREATE_DB=true`, `FORCE_HTTPS=true` dengan
`TRUSTED_PROXY_HOPS=0`, atau `MAGMA_MODE=live` tanpa kredensial.

### 7.2 Bangun frontend

```bash
cd frontend
npm ci
VITE_SITE_ORIGIN=https://domain-anda.id npm run build
```

`VITE_SITE_ORIGIN` mengisi `og:image`, `og:url`, dan `canonical` dengan URL
absolut. Tanpa itu ketiganya dihilangkan.

### 7.3 Jalankan API (gunicorn, satu worker penjadwal)

```bash
cd /opt/kaldera
.venv/bin/gunicorn -w 1 --threads 4 --timeout 120 --chdir backend -b 127.0.0.1:5000 run:app
```

- `-w 1` karena penjadwal hidup di proses itu. Worker tambahan **wajib**
  `RUN_SCHEDULER=false`.
- `--timeout 120` penting: endpoint paket offline bisa butuh 30–50 detik
  (inferensi model), jadi jangan pakai timeout 30 detik.

### 7.4 nginx: sajikan `dist/` + proxy `/api/`

```nginx
server {
    listen 8080;
    server_name _;
    root /opt/kaldera/frontend/dist;
    index index.html;

    # Tambahkan ini agar .mjs dikirim sebagai JavaScript.
    # Aplikasi sudah tahan MIME salah (worker dimuat via Blob), tetapi
    # header yang benar tetap lebih rapi.
    types { application/javascript mjs; }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    location ~* ^/(sw\.js|push-sw\.js|manifest\.webmanifest|index\.html)$ {
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }

    location / {
        try_files $uri /index.html;
    }
}
```

`sw.js`, `push-sw.js`, `manifest.webmanifest`, dan `index.html` **harus**
`no-cache`. Kalau di belakang CDN, bypass cache untuk keempat berkas itu dan
`/api/`, lalu purge setelah setiap deploy — kalau tidak, service worker lama
terus jalan.

### 7.5 systemd

`/etc/systemd/system/kaldera-api.service`:

```ini
[Unit]
Description=KALDERA API
After=network.target

[Service]
User=kaldera
WorkingDirectory=/opt/kaldera
Environment=PYTHONUNBUFFERED=1
ExecStart=/opt/kaldera/.venv/bin/gunicorn -w 1 --threads 4 --timeout 120 \
  --chdir backend -b 127.0.0.1:5000 run:app
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now kaldera-api
curl -fsS http://127.0.0.1:5000/api/health >/dev/null && echo "API ok"
```

### 7.6 Verifikasi setelah deploy

```bash
curl -fsS https://domain-anda.id/api/health | python3 -m json.tool | head -12
# status "ok" bila data belum stale; "degraded" (HTTP 503) bila MAGMA gagal
curl -sI https://domain-anda.id/sw.js | grep -i cache-control   # no-cache
curl -s  https://domain-anda.id/manifest.webmanifest | head -c 120
```

Di browser: peta harus tampil (bukan tulisan "Peta tidak dapat dimuat"),
DevTools → Application → Service Workers berstatus *activated*.

### 7.7 Update berikutnya

```bash
cd /opt/kaldera
git pull
.venv/bin/pip install -r requirements.txt
(cd frontend && npm ci && VITE_SITE_ORIGIN=https://domain-anda.id npm run build)
sudo systemctl restart kaldera-api
```

`dist/`, `.env`, `.venv`, dan `backend/instance/` di-`.gitignore` — tidak
bentrok. Perubahan skema butuh `init-db` (karena `create_all` hanya menambah
tabel, tidak mengubah kolom).

---

## 8. Memecahkan masalah

### `RuntimeError: MAGMA_MODE harus 'mock' atau 'live'`

`.env.example` masih berisi `MAGMA_MODE=demo`. Ganti menjadi `mock` (tanpa
kredensial) atau `live` (dengan kredensial).

### `Peta tidak dapat dimuat. Penanda memakai posisi perkiraan.`

Penyebab yang pernah terjadi di produksi: nginx mengirim `.mjs` sebagai
`application/octet-stream`, sedangkan MapLibre membuat **module worker** — dan
browser menolak module worker dengan MIME bukan JavaScript.

Aplikasi sekarang memuat worker lewat `Blob` bertipe `text/javascript`, jadi
seharusnya tahan. Kalau masih muncul:

1. Cek header worker (nama berkas ber-hash, jadi dicari dulu dari bundle):
   ```bash
   JS=$(curl -s https://domain-anda.id/ | grep -o 'assets/index-[^"]*\.js' | head -1)
   W=$(curl -s "https://domain-anda.id/$JS" | grep -o 'maplibre-gl-worker-[^"]*\.mjs' | head -1)
   curl -sI "https://domain-anda.id/assets/$W" | grep -i content-type
   # harapan: application/javascript atau text/javascript
   ```
2. Pastikan build terbaru ter-deploy (hash berkas di `index.html` berubah).
3. Hapus service worker lama: DevTools → Application → Unregister + Clear storage.
4. Tambahkan `types { application/javascript mjs; }` di nginx.

### `Worker failed to load. Check that the worker URL is correct.`

Sama seperti di atas — MIME worker atau build lama masih di-cache.

### `/api/health` = 503 `degraded`

| Field | Arti |
|---|---|
| `data_freshness.stale: true` | Data status lebih tua dari `STALE_VOLCANO_SECONDS` (30 menit). |
| `jobs.*.ok: false` | Job terakhir gagal; `error` berisi sebabnya. |
| `magma.last_error: waf_rejected` | Kredensial MAGMA kedaluwarsa/diblokir WAF → §4. |
| `scheduler_missing: true` | Tidak ada proses dengan `RUN_SCHEDULER=true`. |

API tetap melayani cache; 503 hanya menandai datanya tidak segar.

### `403 Request Rejected` saat login MAGMA

Bukan gangguan jaringan. Token MAGMA adalah JWT berumur ± 3 hari dan sudah
kedaluwarsa. Minta `secret_key` baru, perbarui `.env`, lalu `systemctl restart`.

### numpy SIGILL (`Illegal instruction`)

CPU lama tanpa SSE4.2/AVX2 tidak bisa menjalankan wheel numpy dari PyPI (baseline
x86-64-v2). Gejala: proses mati tepat saat `import numpy`, sering di
`_multiarray_umath…so`.

Pilihan, urut dari paling praktis:

```bash
# 1) pakai numpy dari distro
sudo apt install python3-numpy python3-sklearn
rm -rf .venv && python3 -m venv --system-site-packages .venv
.venv/bin/pip install --no-deps -r requirements.txt

# 2) kompilasi numpy dari sumber (mengikuti instruksi CPU mesin ini)
sudo apt install build-essential gfortran python3-dev
.venv/bin/pip install --no-cache-dir --no-binary numpy "numpy==2.0.2"
```

Setelah itu **jangan** `pip install -r requirements.txt` tanpa `--no-deps`, karena
pip akan mengganti numpy dengan wheel yang SIGILL lagi.

### `InconsistentVersionWarning` / model gagal dimuat

Artefak dibuat dengan scikit-learn 1.9.1. Pilih satu:

```bash
.venv/bin/pip install --no-deps "scikit-learn==1.9.1"
# atau latih ulang di mesin ini
cd backend && PYTHONPATH=. ../.venv/bin/python -m app.ml.train_hypothermia
```

### Paket offline lambat / timeout 504

Satu paket memanggil model berkali-kali: setiap pos × setiap jam memicu satu
prediksi, lalu tiap prediksi menjalankan 9 `predict_proba` untuk penjelasan
faktor. Terukur untuk Merapi (3 jalur, 24 jam): **156 prediksi → 1.404
`predict_proba`**, total **30–50 detik**. Naikkan `proxy_read_timeout` (nginx)
dan `--timeout` (gunicorn) ke ≥ 120 detik. Ini bukan kegagalan; progres unduhan
tetap berjalan.

### Rate limit mengenai semua pengguna

`TRUSTED_PROXY_HOPS` salah. Di belakang satu reverse proxy nilainya `1`; tanpa
ini semua klien terlihat memakai satu IP proxy.

### Semua tautan `/rencana/<token>` jadi 404

`SECRET_KEY` berubah. Token ditandatangani kunci itu; tidak bisa dipulihkan.

### Push berhenti setelah redeploy

`backend/instance/vapid.json` hilang sehingga kunci baru dibuat. Kembalikan berkas
lama, atau terima bahwa pengguna harus membuka aplikasi untuk berlangganan ulang.

### Data "hilang" setelah deploy

`DATABASE_URL` berubah. Path relatif `sqlite:///kaldera.db` selalu menunjuk
`backend/instance/kaldera.db`; jangan diganti ke path lain tanpa memindahkan DB.

### Tes gagal karena DB/lokasi

Tes memakai SQLite in-memory (`TestConfig`), jadi tidak menyentuh DB asli. Jalankan
dari `backend/` atau sertakan `PYTHONPATH=.` supaya `import app` ditemukan.

---

## 9. Struktur proyek

```
kaldera/
├── .env.example              # template konfigurasi (salin ke .env)
├── requirements.txt          # dependensi Python (akar repo)
├── backend/
│   ├── run.py                # entrypoint pengembangan (python run.py)
│   ├── app/
│   │   ├── __init__.py       # create_app + validasi config
│   │   ├── config.py         # pembacaan .env & path
│   │   ├── cli.py            # semua perintah flask
│   │   ├── api/              # blueprint HTTP (volcanoes, trails, plans, …)
│   │   ├── magma/            # klien MAGMA, poller, aturan token
│   │   ├── orchestrator/     # perakitan analisis & paket offline
│   │   ├── ml/               # artefak + prediksi hipotermia
│   │   ├── push/             # langganan, VAPID, dispatcher
│   │   └── security/         # auth pengelola, validasi
│   ├── data/trails/          # katalog jalur OSM (ikut repo)
│   ├── instance/             # DB + vapid.json (gitignored, WAJIB persisten)
│   └── tests/                # pytest (117 tes)
├── frontend/
│   ├── src/pages/            # beranda, gunung, jalur, rencana, pengelola, …
│   ├── src/components/map/   # MapLibre: 2D, jalur, terrain 3D (lazy)
│   ├── src/offline/          # Dexie: paket tersimpan, antrean check-in/SOS
│   ├── src/maps/maplibre.ts  # pemuat worker (tahan MIME server)
│   ├── public/               # ikon, foto gunung, push-sw.js
│   └── dist/                 # hasil build (gitignored, yang disajikan nginx)
├── config/weather_rules.yaml # ambang gerbang keputusan
├── data/terrain/             # cache tile DEMNAS (gitignored)
├── tools/                    # fetch_osm, build_trail_catalog, check_model_env, …
└── docs/                     # OPERATIONS, ACCOUNT_SYNC, FRONTEND_ACCEPTANCE
```

### Rute frontend

| Rute | Isi |
|---|---|
| `/` | Beranda: peta, pencarian, filter wilayah, hover kartu |
| `/gunung/:code` | Detail gunung: status resmi, 2D/3D, aktivitas MAGMA |
| `/jalur/:id` | Detail jalur: geometri, profil elevasi, kondisi per jam |
| `/bandingkan` | Bandingkan beberapa jalur berdampingan |
| `/peringatan` | Peringatan letusan/abu (CAP, VONA, VEN) |
| `/rencana` | Buat rencana pendakian |
| `/rencana/:token` | Detail rencana + check-in |
| `/rencana/:token/pendakian` | Mode pendakian (GPS, SOS, kartu bagikan) |
| `/paket-offline` | Unduh & cek kesiapan paket offline |
| `/akun`, `/masuk` | Akun pendaki (opsional) |
| `/sumber`, `/bantuan` | Sumber data, FAQ, nomor darurat |
| `/pengelola`, `/pengelola/masuk` | Dashboard pengelola |

---

## 10. Batas yang disengaja

- **Status selalu dari MAGMA/PVMBG** beserta `source`, waktu ambil, dan penanda
  `stale`. Tidak ada skor gabungan dan tidak ada kata "aman".
- **Analisis hipotermia** hanya tampil bila model tersedia untuk gunung itu;
  selainnya "Belum dinilai" — bukan angka contoh.
- **Jalur OSM bukan jalur resmi.** Setiap baris menyimpan `data_source` dan rute
  estimasi diberi label "bukan jalur pendakian resmi".
- **Terrain 3D** adalah visualisasi medan, bukan penilaian medan, dan bukan
  pengganti peta topografi resmi.
- **Paket offline** membundel status, jalur, cuaca, dan tile koridor — bukan
  seluruh peta Indonesia.
- **Tanpa akun pun bisa**: rencana, check-in, dan langganan peringatan posisi
  tidak mewajibkan login.

---

## Lisensi aset pihak ketiga

MapLibre GL JS (BSD-3) · OpenFreeMap & OpenStreetMap (ODbL) · DEMNAS/BIG ·
terrarium Mapzen · Open-Meteo (CC-BY 4.0) · data MAGMA/PVMBG (Badan Geologi) ·
Prompt, Geist, IBM Plex Mono (SIL OFL). Rincian di
[`docs/LICENSES_AND_DEPS.md`](docs/LICENSES_AND_DEPS.md).

## Hasil pemindaian kerentanan dependensi

`pip-audit -r requirements.txt` (13 Desember 2026) memeriksa 62 paket Python dan
menemukan **0 kerentanan diketahui**. `npm audit` hanya menyisakan 4 temuan
*moderate* pada rantai tool build (`glob`, `minimatch`, `workbox-build`,
`vite-plugin-pwa`) yang perbaikannya butuh downgrade breaking. Tabel lengkap,
cap waktu, dan log mentah ada di
[`docs/OPERATIONS.md`](docs/OPERATIONS.md#6-hasil-pemindaian-kerentanan-dependensi-security-audit)
dan [`docs/security_audit.txt`](docs/security_audit.txt).
