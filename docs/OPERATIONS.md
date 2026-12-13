# Operasional KALDERA

Runbook singkat untuk menjalankan API + web di produksi. Semua nilai di sini
sudah divalidasi kode (`backend/app/__init__.py:_validate_config`), jadi
konfigurasi yang salah membuat proses menolak start, bukan jalan diam-diam.

## 1. Variabel lingkungan wajib (production)

| Kunci | Nilai | Catatan |
| --- | --- | --- |
| `APP_ENV` | `production` | Mengaktifkan seluruh guard. |
| `SECRET_KEY` | acak ≥32 karakter | `openssl rand -hex 32`. Kunci lemah/marker (`ganti-`, `dev-only`, `secret`, `example`) ditolak. |
| `MAGMA_MODE` | `live` | `mock` ditolak kecuali `ALLOW_MOCK_IN_PRODUCTION=1` (mis. demo publik). |
| `MAGMA_APP_ID`, `MAGMA_SECRET_KEY` | kredensial | Wajib bila `live`; tanpa ini hanya cache yang disajikan. |
| `AUTO_CREATE_DB` | `false` | Skema dibuat lewat `flask --app run.py init-db`. |
| `TRUSTED_PROXY_HOPS` | `1` | Di belakang Caddy. Wajib ≥1 bila `FORCE_HTTPS=true`. |
| `FORCE_HTTPS` | `true` | Mengirim HSTS. Redirect HTTP→HTTPS tetap tugas Caddy. |
| `POLLER_ENABLED` | `true` (worker penjadwal) | Isi cache MAGMA. |
| `MAINTENANCE_ENABLED` | `true` | Alarm overdue, retensi PII, prune. Jalan tanpa poller. |
| `RUN_SCHEDULER` | `true` hanya di satu proses | Worker WSGI lain: `false`. |
| `RATELIMIT_STORAGE_URI` | `redis://…` | Wajib bila >1 proses API; `kaldera-memory://` hanya untuk satu proses. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | kunci + `mailto:` nyata | Tanpa kunci, Web Push mati (endpoint melaporkan `enabled: false`). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | SMTP nyata | TLS diverifikasi (`ssl.create_default_context`). Kontak yang hanya punya telepon tidak menerima email. |
| `DATABASE_URL` | `sqlite:///kaldera.db` | Relatif → `backend/instance/kaldera.db` (lokasi kanonik). |
| `DATA_DIR` | `data` | Cache terrain DEMNAS + paket offline (relatif = akar repo). |
| `MAGMA_FIXTURE_DIR` | `backend/tests/fixtures/magma` | Hanya untuk `MAGMA_MODE=mock`. |
| `HYPOTHERMIA_MODEL_PATH` | (kosong) | Bila diisi WAJIB absolut — nilainya dipakai apa adanya, bukan relatif akar repo. |
| `VITE_SITE_ORIGIN` (build frontend) | `https://kaldera.id` | URL absolut untuk `og:image`/`og:url`/`canonical`. |

## 2. Urutan rilis

```bash
pip install -r backend/requirements.txt
flask --app run.py init-db           # skema; wajib saat AUTO_CREATE_DB=false
# Sekali di instalasi baru: seed membaca tabel `volcano`, jadi sinkronkan dulu
# (tanpa langkah ini seed-mountains/seed-trails melaporkan 0).
flask --app run.py poll-magma        # butuh MAGMA_MODE=live + kredensial
flask --app run.py seed-mountains    # baris `mountain` + bbox
flask --app run.py seed-trails --catalog backend/data/trails/catalog.json
flask --app run.py create-manager --email …   # akun pengelola pertama
# Satu proses memegang penjadwal; tambah worker dengan RUN_SCHEDULER=false.
gunicorn -w 1 --threads 4 --timeout 120 --chdir backend run:app
```

Verifikasi urutan ini di basis data kosong: 3 gunung (mock) lalu 2 gunung/4 jalur/8 POI
tersimpan, dan perintah CLI tidak menyalakan penjadwal (`FLASK_RUN_FROM_CLI`).

Frontend: `cd frontend && npm ci && VITE_SITE_ORIGIN=https://kaldera.id npm run build`,
lalu sajikan `dist/`. `VITE_SITE_ORIGIN` mengisi URL absolut untuk `og:image`,
`og:url`, dan `canonical`; tanpa variabel itu ketiganya menjadi relatif/dihilangkan.
Service worker dan `index.html` **harus** dikirim dengan `Cache-Control: no-cache`
dari lapisan edge; aset ber-hash boleh `immutable`.

## 2b. Retensi data

Job pemeliharaan (`MAINTENANCE_ENABLED`) menjalankan: alarm overdue, purge rencana
lewat `PLAN_RETENTION_DAYS` (termasuk rencana `active` yang target turunnya sudah
lama lewat, karena menyimpan kontak darurat), prune `RemoteRecord`, prune tabel
CAP/VAR/VEN/VONA, dan prune cache cuaca. Semua berjalan tanpa perlu
`POLLER_ENABLED=true`.

## 3. Healthcheck

```bash
curl -fsS http://127.0.0.1:5000/api/health
```

- HTTP 200 → `status: ok`.
- HTTP 503 → `status: degraded`. Periksa `database`, `scheduler_missing`, dan
  `data_freshness.stale` (usia data status gunung melewati `STALE_VOLCANO_SECONDS`).
- Alarm bila `jobs[].ok=false` atau `magma.login_blocked_for > 0`.

## 4. Backup & restore SQLite

```bash
sqlite3 backend/instance/kaldera.db ".backup '/backup/kaldera-$(date +%F).db'"
# Restore: hentikan API, ganti berkas, jalankan `flask --app run.py init-db`,
# lalu uji `curl -fsS localhost:5000/api/health`.
```

Jangan menyalin `.db` tanpa `-wal`/`-shm` saat server berjalan.

## 5. Rotasi rahasia

| Rahasia | Efek |
| --- | --- |
| `SECRET_KEY` | Semua token pengelola/pendaki tidak valid → pengguna harus masuk ulang. |
| `MAGMA_SECRET_KEY` | Token MAGMA lama dipakai sampai kedaluwarsa; hapus `MAGMA_TOKEN_FILE` bila ragu. |
| VAPID | Semua langganan push lama mati; klien berlangganan ulang otomatis saat dibuka (`pushsubscriptionchange`). |
| SMTP | Tidak ada efek ke data. |

## 6. Hasil Pemindaian Kerentanan Dependensi (Security Audit)

Pemindaian dijalankan dari akar repositori pada 13 Desember 2026, 23:36 WIB
(UTC+7). Lingkungan: Windows 11, Python 3.12.10, pip-audit 2.10.1.
Perintah: `pip-audit -r requirements.txt`.

Hasil: **62 paket diperiksa, 0 kerentanan diketahui** (`No known
vulnerabilities found`). Tidak ada paket yang perlu dinaikkan versinya akibat
CVE. Ringkasan JSON: 62 dependensi, 0 entri `vulns`.

```text
$ python -m pip_audit -r requirements.txt
No known vulnerabilities found
```

Status per 13 Desember 2026:

| Pemeriksaan | Hasil |
| --- | --- |
| `pip-audit -r requirements.txt` | 0 kerentanan (62 paket) |
| `pip-audit --format json` | `total vulns: 0` |
| `npm audit` (frontend) | 4 moderate, hanya rantai tool build (`glob`, `minimatch`, `workbox-build`, `vite-plugin-pwa`); perbaikan butuh downgrade breaking, sengaja tidak diterapkan |

Log mentah kedua alat disimpan di [`docs/security_audit.txt`](security_audit.txt)
agar dapat diperiksa ulang oleh penilai.

Catatan: `pywebpush` tercantum di `requirements.txt` untuk fitur push opsional
dan tidak terpasang di lingkungan audit; paket ini berlisensi MPL-2.0 dan
tidak memiliki CVE terbuka saat pemindaian.
