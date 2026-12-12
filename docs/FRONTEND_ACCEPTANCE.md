# Verifikasi Kriteria Penerimaan Frontend (Frontplan §13)

Diperiksa terhadap kode di `frontend/src` dan aplikasi yang berjalan di `http://127.0.0.1:5173` + API `:5000`.

Legenda: ✅ terpenuhi · ⚠️ sebagian / ada batasan · ❌ belum

## Beranda dan detail gunung

| Kriteria | Status | Bukti / catatan |
| --- | --- | --- |
| Semua marker berasal dari data gunung backend | ✅ | `HomePage` memetakan `state.data.volcanoes` dari `GET /api/volcanoes`; tidak ada koordinat ilustratif. |
| Warna marker konsisten dengan level resmi | ⚠️ | Sesuai instruksi palet terbaru, warna status PVMBG hanya untuk badge. Marker netral; level resmi tertulis di label/kartu. |
| Hover desktop dan ketuk ponsel membuka kartu ringkas | ✅ | `OverviewMap` memanggil `onHover`; `HomePage` membuka `VolcanoHoverCard` (sheet di <1024 px). Diuji headless 1440 & 390. |
| Kursor dapat berpindah marker → kartu tanpa flicker | ✅ | `onKeepOpen`/`scheduleClose` dengan jeda 200 ms; kartu memanggil `onMouseEnter`. |
| Animasi ringan, tetap di viewport, hormati reduced-motion | ✅ | `AnimatePresence` + `useReducedMotion`; posisi `left/top` dijepit ke ukuran peta. |
| Kartu hover menampilkan sumber/waktu; status resmi terpisah dari analisis | ✅ | Blok “Status resmi MAGMA” (`PVMBG · data …`) terpisah dari “Analisis KALDERA” (warna risiko). |
| Gunung tanpa jalur menampilkan “Belum ada data jalur” | ✅ | Subline kartu: “belum ada data jalur”; daftar memakai teks serupa. |
| Detail menampilkan status, tanggal berlaku, laporan, rekomendasi | ✅ | `/gunung/:code` memuat `latest_var/ven/vona/press` + `MountainStatusPanel`. |
| `SourceFooter` dan waktu data terlihat | ✅ | Dipakai di 9 halaman; `SourceFooter` menampilkan sumber, `source_time`, `fetched_at`, `stale`. |
| Mode demo punya banner permanen | ⚠️ | Beranda memakai chip “Mode demo” permanen; jalur “data contoh” (3 jalur Anak Krakatau, karena OSM tidak memuat way di pulau itu) menandainya pada judul. Banner lebar `DemoModeBanner` tidak dipakai agar tidak menutupi peta. |

## Peta 3D

| Peta 2D & 3D jalur di halaman rencana | ✅ | `TrailPreview` dipakai di halaman penyusunan (`/rencana`) **dan** halaman rencana tersimpan (`/rencana/:token`): 2D memuat `trail-casing`/`trail-line` + toggle lapisan MAGMA, 3D memuat DEMNAS + garis jalur. Terukur pada rencana Rinjani (jalur 666): 2D `trail-line` aktif, 3D `window.__kaldera3D` termuat, teks "Visualisasi medan, bukan penilaian medan" tampil, tanpa overflow di 390 px. Backend menambahkan `trail.magma_code` pada payload rencana agar puncak 3D dan lapisan MAGMA bisa dimuat dari satu token. |

| Kriteria | Status | Bukti / catatan |
| --- | --- | --- |
| Hanya dimuat di detail/ringkasan gunung | ✅ | `MountainOverview3D` di-`lazy()` hanya oleh `volcano-detail-page.tsx`. |
| Relief warna + bayangan, eksagerasi 1,35 | ✅ | Layer `color-relief` hipometrik, hillshade 0,52, `setTerrain` 1,35; kanvas 620 px di desktop. |
| Label “Visualisasi medan, bukan penilaian medan” | ✅ | Overlay pada komponen 3D. |
| Tidak ada skor keselamatan/radius larangan interpretatif | ✅ | Tidak ada perhitungan radius; data KRB dari backend. |
| Tombol 2D/3D tersedia | ✅ | Toggle di halaman detail gunung. |
| Fallback 2D saat offline/WebGL kurang | ✅ (kode) | `onFail` mengembalikan mode 2D; belum disimulasikan tanpa WebGL. |
| Mode Pendakian tidak memuat modul 3D | ✅ | `hiking-mode-page.tsx` tidak mengimpor komponen 3D. |

## Rencana dan jalur

| Kriteria | Status | Bukti / catatan |
| --- | --- | --- |
| Profil jalur per pos tampil | ✅ | `TrailProfileChart` memakai elevasi per titik dari katalog OSM+DEMNAS: 92 dari 121 jalur punya profil DEM penuh (mis. Rinjani 12,92 km +2.243 m, Agung 6,47 km +2.104 m). Jalur yang titiknya tidak tercakup tile DEM memakai interpolasi dan chart menandainya sebagai estimasi. |
| Cuaca dan paparan KRB sebagai informasi terpisah | ✅ | `WeatherHourStrip` dan blok “Paparan KRB per segmen” terpisah; tidak ada skor gabungan. |
| Tidak ada skor gabungan | ✅ | Tidak ada komposit di service/komponen; gate hanya meneruskan `combined_class` sebagai status terpisah. |
| Gerbang keputusan sesuai respons backend | ✅ | `gateLabel()` memetakan `Gate.status` apa adanya. |
| Tidak ada label “aman”/“siap berangkat” | ✅ | Diuji `src/lib/status.test.ts`; teks hanya di halaman bantuan sebagai larangan. |

## Offline dan Mode Pendakian

| Kriteria | Status | Bukti / catatan |
| --- | --- | --- |
| Progres unduhan paket terlihat | ✅ | `downloadOfflinePackage` + `onProgress` di `/paket-offline`. |
| Kesiapan menampilkan item berhasil/gagal | ✅ | `readiness` per item; sengaja `ok:false` bila tile koridor belum ada. |
| Peta jalur tampil saat pesawat setelah paket | ❌ | Tile koridor belum dibundel; hanya geometri jalur + kondisi yang tersimpan. |
| Posisi GPS dan waktu pembaruan terlihat | ✅ | `useGeolocation` + label waktu di Mode Pendakian. |
| Celah jejak GPS tidak disambung | ✅ | Jejak memakai segmen terpisah saat `gap` terdeteksi. |
| Check-in/SOS masuk antrean lokal saat offline | ✅ | Dexie `events`; diuji idempotensi `client_event_id` (`src/offline/sync.test.ts`). |
| Status SOS tidak melebih-lebihkan | ✅ | “Terkirim ke server” hanya setelah respons; selain itu “Belum terkirim”. |

## Responsif dan aksesibilitas

| Kriteria | Status | Bukti / catatan |
| --- | --- | --- |
| Navigasi bawah di ponsel | ✅ | `BottomNav` (`lg:hidden`), 5 item. |
| Hover punya alternatif ketuk | ✅ | Hit-test terdekat di level peta (radius 30 px) memilih gunung; kartu bottom-sheet di ponsel; diuji tap Agung. |
| Target sentuh minimal 44 px | ✅ | Pill 44 px, kontrol peta 44 px, tutup kartu 44 px; peta memakai radius ketuk 30 px (area efektif 60 px). |
| Status tidak dibedakan warna saja | ✅ | Badge selalu berisi teks level + label; legenda menyertakan nama. |
| Layout diuji lebar ponsel & desktop | ✅ | Headless 390/768/1024/1280/1440; tidak ada overflow horizontal. |
| Loading/error/empty/stale/offline/demo diuji | ⚠️ | Loading/empty/stale/demo terlihat di beranda; error jaringan dan offline penuh belum disimulasikan di browser. |
| Audit axe (WCAG 2 A/AA) | ✅ | 0 violation pada beranda, peringatan, tab utama, dan kartu hover terbuka (390 px + 1440 px); kontras “Belum dinilai” diperbaiki dengan `--stale-ink`. |

## Iterasi 12 Desember 2026

| Perubahan | Status | Bukti / catatan |
| --- | --- | --- |
| Animasi rail kiri ↔ top bar | ✅ | Rail/top bar slide pendek (10–14 px) + fade; logo KALDERA satu elemen persisten diukur lewat `BrandSlot`, lalu dianimasikan dengan Web Animations API 380 ms `cubic-bezier(0.22,1,0.36,1)`. Terukur: 14→20 px, 40→36 px, tanpa lompatan; arah balik identik. |
| Transisi antar-tab | ✅ | `AnimatePresence mode="wait"`, fade + geser 10 px, 200 ms; tidak ada layar kosong pada 6 rute utama. |
| Latar gunung untuk tab non-beranda | ✅ | `public/art/ridges-{light,dark}.svg` + `.page-ridges`; tidak menurunkan kontras kartu. |
| Marker responsif saat pan/zoom | ✅ | Posisi ditulis langsung ke `transform` tiap rAF; tidak ada `setState` 69 marker per frame. |
| Kartu hover bergambar gunung | ✅ | `TerrainThumb` membangun hillshade hipometrik dari tile DEMNAS gunung yang sama, cache per koordinat; fallback siluet saat gagal. |
| 3D lebih besar/colorful/ringan | ✅ | Kanvas 440/540/620 px, `color-relief` + hillshade, eksagerasi 1,35, DPR ≤1,6, antialias mati, cache tile dibatasi, tanpa world copies. |
| Tap marker di ponsel | ✅ | Marker `pointer-events:none`; peta memilih gunung terdekat (30 px). Tap Agung membuka kartu, bukan marker tetangga. |
| Kartu tetap di samping titik | ✅ | `reportAnchor` dipanggil sebelum `onSelect` (klik peta, klik marker, dan keyboard). Tanpa anchor kartu tidak dirender di desktop, jadi tidak ada kilasan di `left:12,top:12`. Kursor menjauh: kartu tetap di (735,420); peta digeser: kartu ikut ke (364,337). |

## Iterasi lanjutan 12 Desember 2026 (jalur, analisis, MAGMA, mode pendakian)

| Perubahan | Status | Bukti / catatan |
| --- | --- | --- |
| Jalur pendakian semua gunung | ✅ | `GET /api/trails` = 121 jalur pada 69 gunung (94 jalur OSM: 56 bernama + 38 tanpa nama, 25 rute pendekatan estimasi, 2 data contoh). Way OSM disambung ujung-ke-ujung (`stitch_ways`, 60 m) sehingga potongan 0,6 km berkurang dari 27 menjadi 14. Katalog ODbL dibundel di `backend/data/trails/catalog.json`; `flask seed-trails` idempoten, mengisi elevasi DEMNAS (92 jalur ber-elevasi), dan memperbarui jalur yang dipakai rencana di tempat (tanpa duplikat). |
| Jalur OSM berlabel sumber | ✅ | `data_source` tiap baris: "OpenStreetMap (ODbL 1.0) — jalur hiking, belum diverifikasi KALDERA"; rute estimasi: "Estimasi garis lurus dari akses OSM ke puncak — bukan jalur pendakian resmi". Tidak ada klaim jalur resmi. |
| Peta 2D + 3D saat menyusun rencana | ✅ | `TrailPreview` di `/rencana`: toggle 2D (peta vektor + garis jalur) / 3D (DEMNAS, eksagerasi 1,35, garis jalur bergaris tepi gelap, `fitBounds` ke seluruh jalur). Diuji: tombol `3D` → `aria-pressed=true`, label "Eksagerasi vertikal" muncul, tanpa error konsol. |
| Peta 3D di halaman jalur | ✅ | `/jalur/:id` kini punya toggle 2D/3D; 3D memakai geometri jalur yang sama dan jatuh ke 2D bila WebGL gagal. |
| Analisis realtime di semua gunung | ✅ | `GET /api/volcanoes/{code}/analysis` untuk seluruh 69 gunung: cuaca puncak Open-Meteo, model hipotermia HGB, gerbang keputusan, VAR/VEN/VONA terakhir, jumlah gempa & gerakan tanah ≤150 km. Cache 5 menit. |
| Kartu hover memuat analisis realtime | ✅ | Kartu beranda menampilkan risiko hipotermia + wind chill + checkpoint, suhu/angin puncak, kelas cuaca, jumlah gempa 120 hari, dan chip VONA. Terukur pada Agung: "KODE 3 · risiko ekstrem · wind chill 7,6°C · 11,2°C · MAGMA 120 hari: 0 gempa". |
| Panel analisis di detail gunung | ✅ | `VolcanoAnalysisCard` di `/gunung/:code`: risiko, faktor, cuaca, gempa/gerakan tanah, VAR/VONA, disclaimer model. |
| Paket offline semua gunung | ✅ | Endpoint bundle menerima kode MAGMA (`AGU`), slug, atau id; gunung tanpa jalur tetap dapat paket berisi status resmi + `summit_analysis`. Diuji `AGU`: 3 jalur, `schema_version 1.1`. |
| Unduh massal paket | ✅ | `/paket-offline` punya pencarian + tombol "Unduh N paket" (dua jalur paralel, progres per gunung selesai) dan deep link `?gunung=AGU` mengisi pencarian. |
| Tile peta ikut paket | ✅ | `downloadOfflinePackage` menyimpan tile vektor OpenFreeMap + DEMNAS z10–12 di sekitar puncak (radius 0,07°) ke cache browser; jumlah tile dilaporkan di pemeriksaan kesiapan. |
| Layer peta MAGMA di semua peta | ✅ | Lapisan MAGMA dipasang lewat modul bersama (`maps/magma-layers.ts` + `useMagmaLayer`) dan bisa dinyalakan di **semua** peta: beranda, detail gunung (2D & 3D), detail jalur (2D & 3D), pratinjau rencana, dan Mode Pendakian. Isi: gempa (warna per kedalaman, radius per magnitudo), laporan gerakan tanah, dan cincin status gunung pada peta jalur. Terukur di semua rute: 30 fitur, `magma-quake`/`magma-ground`/`magma-volcano` = `visible`. Data diambil sekali per sesi lalu dipakai bersama. Legenda penjelasan tidak lagi bertabrakan dengan panel "Peta cuaca & medan": di layar ≥640 px legenda masuk ke panel itu (terukur topmost di 1024/1440/1920 px), di ponsel legenda mengambang di peta (terukur 172×124 px, topmost di 390 px) — sebelumnya legenda peta tertutup panel di desktop. |
| Mode pendakian: progres & sisa | ✅ | `matchRoute` memotong geometri: progres %, sisa jarak, sisa tanjakan, estimasi Naismith, elevasi perkiraan, jarak dari garis jalur. Diuji dengan GPS -8.36/115.51: "34% · 2,18 km · 804 m · 1j 47m". |
| Mode pendakian: peringatan keluar jalur | ✅ | Ambang 120 m; muncul `role="alert"` "Perkiraan 641 m dari garis jalur tersimpan". |
| Mode pendakian: jejak & ikuti posisi | ✅ | Garis jejak GPS + garis "sudah ditempuh" di peta; tombol `Crosshair` mengikuti posisi; fallback sketsa SVG saat tile gagal. |
| Mode pendakian: buka tanpa sinyal | ✅ | Rencana di-cache di perangkat (`kaldera.plan-cache.v1`) dan jejak di `kaldera.track.v1`, jadi halaman tetap terbuka saat offline. |
| Mode pendakian: nomor darurat | ✅ | Dialog SOS memuat tautan telepon 112/115/119 dan pengingat bahwa KALDERA bukan kanal resmi. |

| Observasi MAGMA (CCTV & helicorder) | ✅ | `MagmaObservation` di `/gunung/:code` menampilkan frame CCTV terbaru + helicorder dari MAGMA (gambar diteruskan apa adanya, diberi label sumber & waktu; tidak ada kesimpulan status dari gambar). Terukur pada Anak Krakatau: 2 frame 640×360 & 860×480 dari `vsi.esdm.go.id`. |
| Analisis tidak pernah 5xx | ✅ | Analisis membatasi cuaca serentak (semaphore 4) dan antrean permintaan (12, tunggu maksimum 8 detik); saat kuota cuaca habis, respons tetap 200 dengan `weather.error` dan data MAGMA lengkap. Bila seluruh slot tetap terpakai, balasan 200 ringkas (`busy: true`) memuat status resmi + laporan terbaru tanpa geometri jalur atau panggilan cuaca. Diukur: 69 permintaan serentak → 69× 200, latensi maksimum 0,1 detik (cache + kooldown), 0 respons 5xx. Kontrak ini dijaga `backend/tests/test_analysis_busy.py`. Permintaan beruntun melebihi 90/menit dijawab 429 oleh rate limiter (bukan 500). |
| Aktivitas MAGMA di UI | ✅ | Panel "Aktivitas MAGMA" di `/peringatan` memakai `GET /api/hazards`: hitungan VAR/VEN/VONA satu hari (26/14/12 saat verifikasi), rekomendasi teknis terbaru per kategori (lapsus, gerakan tanah, analisis geologi) dengan tautan sumber, plus banner kesegaran saat snapshot lama. Semua nilai ditampilkan apa adanya, tanpa kesimpulan status. |
| Rate limiter tidak lagi 500 | ✅ | `limits` 5.8.0 punya balapan `threading.Timer` (`RuntimeError: thread already started` → 500). Skema `kaldera-memory://` (kelas `LockedMemoryStorage`) menserialkan penjadwalan; regresi deterministik ada di `backend/tests/test_limiter_storage.py`. |

## Perintah verifikasi

```bash
cd frontend
npx tsc -b          # bersih
npm run lint        # hanya warning fast-refresh/ref yang sudah ada
npm test            # 36 test, 7 berkas
npm run build       # sukses, PWA 41 entri

cd ../backend
PYTHONPATH=. ../.venv/bin/python -m pytest -q   # 76 lulus (termasuk regresi rate limiter)
PYTHONPATH=. ../.venv/bin/python -m flask seed-mountains
PYTHONPATH=. ../.venv/bin/python -m flask seed-trails   # katalog OSM + elevasi DEMNAS

# audit aksesibilitas: axe-core lewat Chrome headless pada rute utama, terang + gelap, desktop + 390 px.
```

## Catatan deviasi sadar

1. **Marker netral, bukan warna level** — mengikuti aturan palet terbaru: warna status PVMBG hanya untuk badge status resmi, bukan elemen dekoratif.
2. **Rute estimasi untuk gunung tanpa jalur OSM** — 25 rute memakai garis lurus dari akses jalan/puncak terdekat. Namanya menyebut "estimasi" dan `data_source` menyatakan "bukan jalur pendakian resmi"; tidak ada klaim jalur resmi.
3. **Elevasi per titik hanya bila tile DEMNAS tersedia** — 92 dari 121 jalur punya profil DEM; sisanya memakai interpolasi dan chart menyebut estimasi.
4. **Analisis hipotermia memakai model HGB internal** — hasil "risiko ekstrem" pada wind chill 7,6 °C adalah keluaran model yang ada, ditampilkan bersama disclaimer "indikator internal, bukan status resmi".
5. **Tile offline sebatas koridor puncak** — radius 0,07° (~8 km) z10–12; di luar area itu peta butuh jaringan, dan Mode Pendakian punya sketsa SVG sebagai fallback.
6. **Tiga gunung tanpa jalur OSM** — Anak Krakatau, Sangeangapi, dan Batutara adalah pulau vulkanik terpencil; Overpass tidak memuat way kaki di sana (0 elemen). Ketiganya memakai rute pendekatan estimasi atau data contoh yang dilabeli eksplisit, bukan jalur resmi.
7. **Layer MAGMA memakai cache** — peta menampilkan gempa/gerakan tanah yang sudah tersinkron poller, bukan panggilan langsung ke MAGMA saat pan/zoom (kuota + tidak boleh mengubah status).
