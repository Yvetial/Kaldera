# KALDERA — Backend (Flask)

Kerangka backend sesuai Plan §6, §9, dan §11. Semua panggilan MAGMA dilakukan
dari server; API ini hanya membaca cache di basis data dan tidak pernah
memegang kredensial di klien.

## Menjalankan

```bash
cd backend
python -m venv ../.venv && ../.venv/bin/pip install -r ../requirements.txt
cp ../.env.example ../.env                # isi bila memakai MAGMA_MODE=live

export PYTHONPATH=.
../.venv/bin/python -m flask --app run.py init-db
../.venv/bin/python -m flask --app run.py seed-demo --email manager@kaldera.local --password 'ganti-saya-123'
../.venv/bin/python -m flask --app run.py poll-magma     # mode mock: baca fixture
../.venv/bin/python run.py                               # http://127.0.0.1:5000
```

Akun pengelola lain: `flask --app run.py create-manager --email ... --password ...`.

## Mode MAGMA

- `MAGMA_MODE=mock` (default): respons contoh dari `backend/tests/fixtures/magma`.
  Berguna sebelum kredensial tersedia.
- `MAGMA_MODE=live`: butuh `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY` di `.env`.

### Aturan token

1. Token tersimpan (memori dan berkas `MAGMA_TOKEN_FILE`, izin `0600`) dipakai
   lebih dulu pada setiap request.
2. Login hanya terjadi bila token belum ada, atau server membalas **401**.
   Setelah 401, klien login ulang **tepat satu kali** lalu mengulang request itu.
3. Login tidak pernah paralel (satu lock); thread lain memakai token hasil login
   yang sama.
4. `429` tidak diulang: klien melempar `MagmaRateLimited` dengan `Retry-After`
   dan worker melewati siklus tersebut. `403` berarti kredensial dicabut.
5. Kredensial tidak pernah masuk log atau pesan error.

## Endpoint

| Endpoint | Isi |
|---|---|
| `GET /api/health` | status layanan, mode MAGMA, flag cuaca |
| `GET /api/volcanoes`, `GET /api/volcanoes/{code}` | status, label, laporan resmi apa adanya |
| `GET /api/alerts` | peringatan CAP dari cache |
| `GET /api/trails`, `GET /api/trails/{id}` | jalur, fasilitas, paparan KRB |
| `GET /api/trails/{id}/conditions?start=` | kelas cuaca per jam + hasil gerbang keputusan |
| `GET /api/compare?trails=a,b` | perbandingan faktor, tanpa skor tunggal |
| `GET /api/source` | nilai mentah MAGMA untuk pencocokan panitia |
| `GET /api/offline/{mountain}/manifest` | daftar berkas paket offline |
| `POST /api/plans`, `/checkin`, `/close`, `POST /api/sos` | rencana, check-in, SOS idempoten |
| `POST /api/auth/login`, `GET /api/manager/*` | dashboard pengelola (wajib login) |

Setiap respons data kebencanaan memuat `source`, `source_time`, `fetched_at`,
`stale`, dan `disclaimer`.

## Pengujian

```bash
cd backend
PYTHONPATH=. ../.venv/bin/python -m pytest -q
```

## Batas yang masih terbuka

- Klien BMKG/Open-Meteo sudah ada tetapi nama field BMKG wajib diverifikasi ke
  dokumentasi sebelum `WEATHER_ENABLED=true` dipakai di demo.
- Pra-hitung `my-location` per jalur (`tools/compute_exposure.py`) dan pembuat
  paket offline belum termasuk; endpoint membaca tabel/berkas hasilnya.
- Model cuaca (`ml/`), WMS proxy, dan notifikasi Web Push belum diimplementasi.
