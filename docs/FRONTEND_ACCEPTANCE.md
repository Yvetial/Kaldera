# Verifikasi Kriteria Penerimaan Frontend (Frontplan §13)

Diperiksa terhadap kode di `frontend/src` dan aplikasi yang berjalan di `http://127.0.0.1:5173` + API `:5000`.

Legenda: ✅ terpenuhi · ⚠️ sebagian / ada batasan · ❌ belum

## Beranda dan detail gunung

| Kriteria | Status | Bukti / catatan |
| --- | --- | --- |
| Semua marker berasal dari data gunung backend | ✅ | `HomePage` memetakan `state.data.volcanoes` dari `GET /api/volcanoes`; tidak ada koordinat ilustratif. |
| Penanda gunung: segitiga berwarna level | ✅ | Penanda beranda berupa segitiga SVG (bukan lingkaran) dengan isi `var(--status-1..4)` sesuai level MAGMA terbaru (`levelColor()`), garis tepi putih 0,85 atau `--primary` saat dipilih, dan bayangan tipis agar terbaca di atas peta. Ukuran 22 px di desktop / 18 px di ponsel dengan area sentuh 44×44 px; badge hijau kecil tetap menandai gunung yang punya rencana aktif. Legenda kiri bawah ikut memakai bentuk segitiga. Terukur: 69 penanda, warna terpakai `--status-1/2/3` sesuai data; mode gelap dan mode tanpa tile tetap menampilkan segitiga berwarna. |
| Hover desktop dan ketuk ponsel membuka kartu ringkas | ✅ | `OverviewMap` memanggil `onHover`; `HomePage` membuka `VolcanoHoverCard` (sheet di <1024 px). Diuji headless 1440 & 390. |
| Kursor dapat berpindah marker → kartu tanpa flicker | ✅ | `onKeepOpen`/`scheduleClose` dengan jeda 200 ms; kartu memanggil `onMouseEnter`. |
| Animasi ringan, tetap di viewport, hormati reduced-motion | ✅ | `AnimatePresence` + `useReducedMotion`; posisi `left/top` dijepit ke ukuran peta. |
| Kartu hover menampilkan sumber/waktu; status resmi terpisah dari analisis | ✅ | Blok “Status resmi MAGMA” (`PVMBG · data …`) terpisah dari “Analisis KALDERA” (warna risiko). |
| Gunung tanpa jalur menampilkan “Belum ada data jalur” | ✅ | Subline kartu: “belum ada data jalur”; daftar memakai teks serupa. |
| Detail menampilkan status, tanggal berlaku, laporan, rekomendasi | ✅ | `/gunung/:code` memuat `latest_var/ven/vona/press` + `MountainStatusPanel`. |
| `SourceFooter` dan waktu data terlihat | ✅ | Dipakai di 9 halaman; `SourceFooter` menampilkan sumber, `source_time`, `fetched_at`, `stale`. |
| Mode demo punya banner permanen | ⚠️ | Beranda memakai chip “Mode demo” permanen; jalur “data contoh” (3 jalur Anak Krakatau, karena OSM tidak memuat way di pulau itu) menandainya pada judul. Banner lebar `DemoModeBanner` tidak dipakai agar tidak menutupi peta. |

## Kartu halaman Sumber & Paket offline

| Kriteria | Status | Bukti / catatan |
| --- | --- | --- |
| Sumber: satu gunung satu kartu memanjang | ✅ | Kolom tunggal `space-y-[22px]`; 69 kartu; media 260 px dengan foto gunung + gradasi ke `var(--card)` pada 58% ke bawah. |
| Sumber: identitas di atas gambar | ✅ | Kiri atas titik status (warna `onPhoto` per level) + pill `KODE · Provinsi`; bawah: nama 26 px bold ber-*text-shadow* + badge `Level I · Normal`. |
| Sumber: data sebagai poin, tanpa nama variabel | ✅ | 8 poin dua kolom (≥640 px): status + berlaku sejak, elevasi, koordinat (koma desimal), kabupaten, sumber MAGMA (ESDM), snapshot + WIB, VONA, pemetaan level. Tidak ada `ga_*` yang tampil; nilai mentah VAR tetap tersedia di `<details>` tertutup. |
| Sumber: catatan penutup | ✅ | "Label visual KALDERA — nilai sumber (MAGMA) tetap yang otoritatif" + ikon info, sebaris dengan atribusi foto dan tautan detail. |
| Offline: foto sebagai latar penuh | ✅ | Kartu 280 px (282 px termasuk border) saat belum tersimpan, `object-cover`, gradasi `to top` ke `rgba(10,9,8,.96)`; isi disusun absolut (atas: titik + `Level N · Label`; bawah: nama 22 px, provinsi, tombol). |
| Offline: tombol unduh oranye | ✅ | `bg-primary` (#f97316) + ikon unduh, tinggi 44 px; tombol sekunder (cek kesiapan, hapus) bergaya kaca `bg-black/35` dengan target sentuh ≥44 px. |
| Offline: grid tetap 2 kolom | ✅ | `md:grid-cols-2` (terukur 486 px per kartu pada 1280 px), satu kolom di 390 px tanpa overflow. |
| Atribusi foto | ✅ | `PhotoCredit` per kartu (penulis · lisensi, tautan ke berkas Commons). 65 foto berlisensi bebas; 4 gunung tanpa foto memakai ilustrasi siluet berlabel "Ilustrasi KALDERA". Rincian di `docs/LICENSES_AND_DEPS.md`. |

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
| Tinggi kartu paket tidak ikut memanjang | ✅ | Grid memakai `items-start`, jadi kartu yang mendapat panel detail (baru diunduh / progres / hasil cek) tidak memaksa kartu lain sebaris ikut melar. Terukur di 1280 px: sebelum perbaikan semua kartu jadi 331 px; sesudahnya hanya kartu yang diunduh 331 px, kartu lain tetap 282 px (dan 404/282 di 390 px). |
| Tile peta ikut paket | ✅ | `downloadOfflinePackage` menyimpan tile vektor OpenFreeMap + DEMNAS z10–12 di sekitar puncak (radius 0,07°) ke cache browser; jumlah tile dilaporkan di pemeriksaan kesiapan. |
| Layer peta MAGMA di semua peta | ✅ | Lapisan MAGMA dipasang lewat modul bersama (`maps/magma-layers.ts` + `useMagmaLayer`) dan bisa dinyalakan di **semua** peta: beranda, detail gunung (2D & 3D), detail jalur (2D & 3D), pratinjau rencana, dan Mode Pendakian. Isi: gempa (warna per kedalaman, radius per magnitudo), laporan gerakan tanah, dan cincin status gunung pada peta jalur. Terukur di semua rute: 30 fitur, `magma-quake`/`magma-ground`/`magma-volcano` = `visible`. Data diambil sekali per sesi lalu dipakai bersama. Legenda penjelasan tidak lagi bertabrakan dengan panel "Peta cuaca & medan": di layar ≥640 px legenda masuk ke panel itu (terukur topmost di 1024/1440/1920 px), di ponsel legenda mengambang di peta (terukur 172×124 px, topmost di 390 px) — sebelumnya legenda peta tertutup panel di desktop. |
| Mode pendakian: progres & sisa | ✅ | `matchRoute` memotong geometri: progres %, sisa jarak, sisa tanjakan, estimasi Naismith, elevasi perkiraan, jarak dari garis jalur. Diuji dengan GPS -8.36/115.51: "34% · 2,18 km · 804 m · 1j 47m". |
| Mode pendakian: peringatan keluar jalur | ✅ | Ambang 120 m; muncul `role="alert"` "Perkiraan 641 m dari garis jalur tersimpan". |
| Mode pendakian: jejak & ikuti posisi | ✅ | Garis jejak GPS + garis "sudah ditempuh" di peta; tombol `Crosshair` mengikuti posisi; fallback sketsa SVG saat tile gagal. |
| Mode pendakian: buka tanpa sinyal | ✅ | Rencana di-cache di perangkat (`kaldera.plan-cache.v1`) dan jejak di `kaldera.track.v1`, jadi halaman tetap terbuka saat offline. |
| Mode pendakian: nomor darurat | ✅ | Dialog SOS memuat tautan telepon 112/115/119 dan pengingat bahwa KALDERA bukan kanal resmi. |

| Observasi MAGMA (CCTV & helicorder) | ✅ | `MagmaObservation` di `/gunung/:code` menampilkan frame CCTV terbaru + helicorder dari MAGMA (gambar diteruskan apa adanya, diberi label sumber & waktu; tidak ada kesimpulan status dari gambar). Terukur pada Anak Krakatau: 2 frame 640×360 & 860×480 dari `vsi.esdm.go.id`. |
| Analisis tidak pernah 5xx | ✅ | Analisis membatasi cuaca serentak (semaphore 4) dan antrean permintaan (12, tunggu maksimum 8 detik); saat kuota cuaca habis, respons tetap 200 dengan `weather.error` dan data MAGMA lengkap. Bila seluruh slot tetap terpakai, balasan 200 ringkas (`busy: true`) memuat status resmi + laporan terbaru tanpa geometri jalur atau panggilan cuaca. Diukur: 69 permintaan serentak → 69× 200, latensi maksimum 0,1 detik (cache + kooldown), 0 respons 5xx. Kontrak ini dijaga `backend/tests/test_analysis_busy.py`. Permintaan beruntun melebihi 90/menit dijawab 429 oleh rate limiter (bukan 500). |
| Detail peringatan di ponsel | ✅ | Sebelumnya panel detail berada di kolom kedua grid, sehingga di ponsel (satu kolom) jatuh **setelah** seluruh daftar VEN/VONA. Sekarang: layar ≥1024 px tetap panel samping yang menempel daftar; di bawah itu detail dibuka sebagai dialog saat peringatan diketuk (judul CAP, diterbitkan/berakhir, status/tingkat, instruksi, tautan sumber, footer sumber). Fokus kembali ke baris yang dibuka setelah ditutup; Escape menutup; mengganti filter menutup detail. Terukur di 390 px: dialog 436 px, muat layar tanpa menggulir, axe 0 violation, tanpa overflow. |
| Aktivitas MAGMA di UI | ✅ | Panel "Aktivitas MAGMA" di `/peringatan` memakai `GET /api/hazards`: hitungan VAR/VEN/VONA satu hari (26/14/12 saat verifikasi), rekomendasi teknis terbaru per kategori (lapsus, gerakan tanah, analisis geologi) dengan tautan sumber, plus banner kesegaran saat snapshot lama. Semua nilai ditampilkan apa adanya, tanpa kesimpulan status. |
| Rate limiter tidak lagi 500 | ✅ | `limits` 5.8.0 punya balapan `threading.Timer` (`RuntimeError: thread already started` → 500). Skema `kaldera-memory://` (kelas `LockedMemoryStorage`) menserialkan penjadwalan; regresi deterministik ada di `backend/tests/test_limiter_storage.py`. |

| Tab & kontrol peta seragam di ponsel | ✅ | Navigasi bawah: 5 item grid `minmax(0,1fr)`, terukur **78×56 px identik** di 390 px (64×56 di 320 px) dan posisi `y=787` sama di semua rute. Tombol 2D/3D kini satu komponen `MapViewToggle` (64×44 px, sama di `/rencana`, `/jalur/:id`, `/gunung/:code`, 390 & 1280 px); tombol MAGMA disamakan tinggi 44 px sehingga deretan kontrol tidak berubah saat status aktif berganti. |
| `/rencana` tidak lagi melebar | ✅ | Daftar "Rencana tersimpan" memakai kolom `minmax(0,1fr)` + `min-w-0`; sebelumnya item `auto` mengikuti teks `nowrap` sehingga `scrollWidth` 462 px pada layar 390 px (halaman bisa digeser menyamping dan navigasi tampak bergeser). Sekarang `scrollWidth = innerWidth` di 320/390 px untuk 9 rute yang diuji. |

| Logo KALDERA seragam | ✅ | Ukuran logo disimpan di satu konstanta (`BRAND_SLOT_SIZE`/`BRAND_SIZE_PX` = 36 px, `brand-slot.tsx`): rail Beranda, top bar, header beranda di ponsel, dan laci menu kini 36×36. Sebelumnya Beranda 40 px (rail) / 32 px (header ponsel), halaman lain 36 px, dan logo melayang 40 px sehingga tampak membesar lalu mengecil saat pindah tab. Terukur 36×36 di `/`, `/rencana`, `/peringatan`, `/paket-offline` (390 & 1280 px); transform animasi selalu `matrix(1,0,0,1,…)` — hanya bergeser, tidak berskala. |
| Navigasi pulau tanpa scrollbar | ✅ | Baris chip pulau di beranda memakai `overflow-x-auto` + `[scrollbar-width:none]`/`[&::-webkit-scrollbar]:hidden`: bisa digeser (508 px konten di 296 px layar) tanpa batang gulir terlihat. |

| Peringatan posisi (early warning) | ✅ | Sakelar lonceng (top bar, rail beranda, laci menu) menyalakan pemantauan posisi. Aturan: gempa MAGMA **M≥4,5 dalam 100 km / 24 jam** → toast warning (M≥6 danger) berisi jarak, kedalaman, potensi tsunami, sumber BMKG via MAGMA; gunung **level III–IV dalam 10 km** → warning (level IV danger), **level II dalam 5 km** → info. Setiap pesan menyebut sumber + waktu dan menegaskan "KALDERA tidak menetapkan radius aman". Diuji di 390 & 1280 px: posisi ±2,2 km dari Merapi memunculkan "Anda ±2,2 km dari Gunung Merapi · Level III (Siaga)". |
| Anti-banjir notifikasi | ✅ | Maksimum 3 toast tampil, auto-tutup 9–14 detik, hitung mundur berhenti saat kursor/fokus di atasnya, peristiwa yang sama tidak diulang 12 jam (peta `kaldera.hazard-seen.v1` di perangkat). Posisi diperiksa tiap 5 menit dan saat tab kembali terlihat; saat tab di latar belakang, peringatan juga dikirim sebagai notifikasi sistem bila izin diberikan. Nonaktif bawaan; pilihan disimpan di `kaldera.hazard-watch.v1`. |
| Toast, bukan banner menumpuk | ✅ | `Toaster` global (portal `role="region"` "Notifikasi", item `role="status"`; `role="alert"` hanya untuk danger), posisi kanan-bawah di desktop dan di atas navigasi bawah pada ponsel (terukur `bottom` 780 px vs nav 787 px), tombol tutup 44 px. axe 0 violation saat toast tampil. |
| Batas kejujuran peringatan | ✅ | Tidak memakai radius resmi PVMBG, tidak mengubah status, tidak menetapkan status aman, dan selalu menyebut sumber/waktu/disclaimer. Sejak Web Push, posisi kasar (±1 km) dikirim ke server **hanya** saat pengguna menyalakan peringatan posisi; teks di `/bantuan` diperbarui agar tidak lagi menyatakan “posisi tidak dikirim ke server”. |
| Tab Sumber: tombol Detail | ✅ | Tautan "Buka detail" diganti chip oranye berlabel **Detail** (`border-primary/45 bg-primary/12 text-primary-ink`), 58×44 px di ponsel dan 55×32 px di desktop. |
| Tab Offline: lebar penuh, 4 kolom | ✅ | Kontainer `max-w-[1680px]`, grid `sm:2 / lg:3 / xl:4` kolom. Terukur: 1024 px → 3 kolom, 1280 px → 4 kolom (300 px/kartu), 1440 px → 4 (340 px), 1920 px → 4 (400 px), 390 px → 1 kolom; tanpa overflow. |

| Transisi antar tab tanpa elemen berkedip | ✅ | Logo KALDERA hidup di bilah atas yang selalu terpasang pada ponsel, jadi perpindahan beranda ⇄ tab lain tidak melepasnya kembali. Diukur tiap 55 ms: `logo.y` tetap 14 px sepanjang transisi dua arah, dan isi `main` hanya memuat satu halaman pada satu waktu (tidak ada tumpang tindih). |
| Bilah cari + chip pulau menggeser mulus | ✅ | Bilah beranda hidup di shell dan tinggi/opasitasnya dianimasikan (`0 ⇄ auto`, 280 ms, `inert` saat tersembunyi): 61 ⇄ 0 px saat berpindah tab, logo tetap di `y` 14 px. Hanya satu elemen di DOM; dengan `prefers-reduced-motion` ia berpindah tanpa animasi. Chip pulau menggeser peta: 69 → 19 gunung untuk Jawa, 2 untuk "merapi". |
| Pencarian ringkas di ponsel | ✅ | Kolom cari ringkas jadi tombol kaca pembesar 44×44 px yang menempel di kiri (`x` 12 px) dan **tidak ikut bergeser** saat chip pulau digeser mendatar; chip lalu memakai sisa lebar (322 px, bisa digeser) dan barisnya tetap satu (tinggi 61 px). Menekan tombol membuka kolom cari pada baris yang sama dan langsung memfokuskan input; `Escape` atau tombol tutup menutup sekaligus mengosongkan kata kunci (peta kembali ke 69 gunung). Pintasan Ctrl/Cmd+K membuka + memfokuskan. Di desktop kolom cari tetap tampil penuh sejajar chip (tanpa tombol kaca pembesar) dan hanya ada satu input di DOM. |
| Akses daftar gunung di ponsel | ✅ | Tombol daftar yang menumpuk dengan laci menu dihapus; daftar gunung kini dibuka dari laci menu bilah atas ("Daftar gunung") yang berpindah ke beranda dan membuka panelnya. Panel menutup sendiri saat pengguna meninggalkan beranda. |

| Tab Rencana: bento tanpa gulir halaman | ✅ | Tinggi pasti `lg:h-[calc(100dvh-4rem)]` + grid `1.75fr 1fr`, `gap` 16 px, padding `18px 24px`; terukur di 1280×800 / 1440×900 / 1920×1080 → kolom 774/442, 876/500, 1181/675 px, `pageScroll` 0 px pada ketiganya, dan kartu peta mengisi penuh tinggi kolom (700/800/980 px). Kartu memakai radius 16 px, `bg-card`, `border-border`; kolom kanan berisi baris rencana tersimpan, area yang bisa digulir sendiri (konten 825 px di dalam 528–824 px), lalu tombol `Buat rencana` penuh lebar (bg `#f97316`, 44 px) yang selalu terlihat tanpa menggulir halaman. |
| Tab Rencana: keempat kartu tetap utuh | ✅ | Lokasi dan jalur, Waktu dan pendaki, Kontak tepercaya (termasuk telepon + email opsional), dan Checklist perlengkapan ("0 dari 8" → "1 dari 8" saat dicentang) semuanya ada di dalam area gulir. Kartu "Kondisi jalur" (gerbang, cuaca 6 jam, footer sumber) dipertahankan di antara kartu pertama dan kedua agar informasi tidak hilang dari halaman. |
| Tab Rencana: peta nyata + jatuh ke 2D | ✅ | Kartu kiri memakai `TrailPreview` (maplibre) dengan mode `fill`; header "Peta jalur" + tombol MAGMA dan 2D/3D. Terverifikasi: jalur Babadan membuat kanvas 1063×843, MAGMA menampilkan legenda gempa, dan 3D memasang tampilan medan DEMNAS (mundur otomatis ke 2D bila WebGL/terrain gagal). |
| Gulir maya pada pemotong gulir | ✅ | Area gulir pada kolom kanan diberi `relative`: tanpa itu kontrol `sr-only` di dalamnya lolos dari pemotongan dan menambah 122 px gulir halaman kosong (terukur `scrollHeight` 922 px vs 800 px; setelah perbaikan 800 px). |
| Tab Rencana: ponsel tetap mengalir | ✅ | Di bawah `lg` tata letak menumpuk satu kolom (358 px), kartu peta 420 px, halaman digulir normal (maks 1918 px), tanpa luapan mendatar, tombol penuh lebar 44 px; axe 0 violation di 390 px terang/gelap. |

| Navigasi kiri untuk semua tab (webapp) | ✅ | Di desktop rail 68 px dipakai di seluruh rute (Beranda, Peringatan, Rencana, Offline, Sumber, Bantuan, Pengelola, detail gunung): rail selalu terpasang (tinggi tetap 900 px, tanpa remount), `main` memakai `padding-left` 68 px dan `padding-top` 0, dan penanda tab aktif benar di tiap rute (`aria-current="page"`). Bilah atas kini khusus ponsel dan menampilkan judul halaman ("Pencocokan sumber", dst.); rail menyembunyikan diri di bawah 1024 px. |
| Logo konsisten & perpindahan mulus | ✅ | Logo 36×36 px di semua tempat — rail desktop pada (16,12), bilah atas ponsel, dan laci menu. Diukur tiap 45 ms saat berpindah tab: posisi logo tetap (16,12) dan hanya satu halaman terpasang pada satu waktu. Rail menambah tombol tema dan indikator offline karena bilah atas tidak lagi tampil di desktop. |
| Tab Rencana aktif: tombol kembali | ✅ | Halaman rencana aktif (`/rencana/<token>`) memakai tombol **Kembali ke Rencana** (161×44 px, ikon panah) yang selalu mengembalikan ke tab Rencana; remah roti teks lama diganti tombol ini agar tidak ada dua tautan ke tujuan yang sama. |
| Mode pendakian mengikuti tema | ✅ | Seluruh kerangka halaman memakai token tema: terang `bg #f8f9fa` + teks `#111827`, gelap `bg #111318` + teks `#f8fafc` (terukur pada `main`, header, panel, dan kartu status). Panel di atas peta memakai `bg-card/95` + `border-border`; tombol solid (check-in/SOS) tetap putih di atas warna status. Pil online/offline memakai teks `foreground` dengan ikon berwarna status karena `text-status-1/2` gagal kontras di tema terang; status muat/gagal kini juga punya `main` + `h1`. axe 0 violation di terang dan gelap untuk halaman normal maupun token palsu. |
| Penyesuaian setelah bilah atas hilang | ✅ | Tinggi halaman Rencana di desktop menjadi `lg:h-dvh` (tidak lagi `calc(100dvh-4rem)`) dan panel tempel di halaman Peringatan memakai `lg:top-4` (dulu `lg:top-16`), karena desktop tidak lagi punya bilah atas setinggi 64 px. |

| Tab Bantuan: FAQ bento | ✅ | Header (eyebrow oranye, judul, subjudul, tombol **Panduan lengkap** → `#faq` dan **Hubungi darurat** → `tel:112`), bilah cari + 4 chip topik, lalu grid `1fr 320px` dengan `gap` 18 px — terukur 782/320 px di 1440, 586/320 di 1024, dan satu kolom 366 px di 390. Tiga kartu cepat (hipotermia / offline / status resmi) di atas kartu "Pertanyaan umum" berisi akordeon 9 item (satu terbuka pada satu waktu, `aria-expanded` + `aria-controls`). |
| Isi panduan divalidasi ke perilaku aplikasi | ✅ | 12 panduan ditulis ulang setelah memeriksa kode: alur 7 langkah (beranda → halaman gunung → jalur → paket offline → rencana → Mode Pendakian → tutup rencana) sesuai tombol yang benar-benar ada ("Susun rencana", "Unduh paket offline", "Mode Pendakian", "Tutup rencana"); ambang peringatan posisi (M≥4,5 · 100 km · 24 jam; level III–IV 10 km; level II 5 km; periksa tiap 5 menit; dedupe 12 jam; posisi kasar ±1 km dikirim hanya bila peringatan posisi dinyalakan); isi paket offline dan 7 item Cek kesiapan (umur snapshot ≤48 jam, tile koridor, penyimpanan persisten, izin lokasi, snapshot cuaca); batas rencana = target turun + toleransi (30–180 menit) dan email keterlambatan hanya bila email kontak diisi + SMTP aktif; status SOS jujur ("Terkirim ke server" vs "Diteruskan ke kontak", telepon kontak tidak dipakai otomatis); teks spanduk dikutip apa adanya ("Data ini bukan data terkini"). |
| Pencarian & filter bekerja | ✅ | Default tanpa filter sehingga alur langsung terbaca, dengan item alur terbuka sejak awal. Chip: Hipotermia → 1, Offline → 5, MAGMA → 5, Rencana → 6 dari 12; kata kunci "offline" → 3 (tag ikut dicari), "zzz" menampilkan keadaan kosong, "Lihat semua" mengembalikan 12. Hitungan "N dari 12 panduan" memakai `aria-live="polite"`, dan 7 panduan punya tautan langkah berikutnya yang benar (mis. "Buka rencana saya" → `/rencana`, "Buat rencana" → `/rencana`, "Buka paket offline" → `/paket-offline`). |
| Sidebar bantuan | ✅ | Kontak darurat (Basarnas 115, BNPB 117, kesehatan 119, darurat nasional 112 — semuanya `tel:` dari `src/lib/emergency.ts`, bukan teks lepas) + baris pos pendakian dinamis dari rencana tersimpan; panduan 4 langkah hipotermia + peringatan "jangan pijat/alkohol"; 4 istilah; dan kartu "Tentang data ini" berisi disclaimer afiliasi plus versi & build nyata (`__KALDERA_VERSION__` dari package.json, `__KALDERA_BUILD__` dari waktu build). |
| Satu sumber nomor darurat | ✅ | Nomor darurat tidak lagi ditulis terpisah: dialog SOS mode pendakian merender daftar dari `EMERGENCY_CONTACTS` (terverifikasi `tel:115/117/119/112`) dan teks rencana memakai `PRIMARY_EMERGENCY_NUMBER`. |
| Kontras tombol destruktif | ✅ | Varian `destructive` (tombol + badge + alert) sebelumnya gagal kontras: `#dc2626` di atas tint 10% (terang) ≈ 4,3:1 dan `#ef4444` di atas tint 20% (gelap) ≈ 4,2:1. Ditambah token `--destructive-ink` (`#b91c1c` terang, `#fca5a5` gelap); dialog SOS dan alert login pengelola kini 0 violation di kedua tema. |

| Tipografi: Prompt | ✅ | Font aplikasi diganti ke **Prompt** (self-hosted lewat `@fontsource/prompt`, bobot 400/500/600/700, ikut ter-precache offline — build memuat 8 woff2 latin). Token `--font-sans` → `Prompt`; `--font-mono` tetap IBM Plex Mono untuk label kecil dan angka tabular. Nama **KALDERA** memakai kelas `brand-wordmark` (Prompt Bobot 700) di bilah atas dan laci menu — terukur `font-family: Prompt`, `font-weight: 700`. Tidak ada luapan mendatar maupun pelanggaran axe setelah pertukaran font di 7 rute × (1440, 390) px; kartu Rencana 300 px dan navigasi bawah 5 tab tetap muat. |

| Rencana (ponsel): bar aksi tetap | ✅ | Tombol pindah dari ujung bawah formulir ke **bar oranye** yang menempel tepat di atas navigasi bawah (bar 724–788 px, nav mulai 787 px, tombol 48 px, `z-index` 30 di bawah nav 50 dan toast 70). Label adaptif: “Pilih jalur untuk melanjutkan” saat jalur belum dipilih, “Buat rencana” saat siap, “Menyimpan rencana…” saat mengirim; tombol memakai `form="plan-form"` sehingga tetap men-submit form yang berada di halaman. Terverifikasi: ketuk bar → validasi fokus ke pesan galat (dengan `scroll-mb-32` agar tidak tertutup bar), isi lengkap → tekan sungguhan/Enter menghasilkan `/rencana/<token>`. Ponsel memakai gulir dokumen (2114 px vs 844 px) sementara bar tetap di 724 px. |
| Bar aksi muncul mulus | ✅ | Dirender lewat portal ke `body` (supaya `fixed` tidak ikut pembungkus halaman yang dianimasikan) dan dianimasikan `y: 120% → 0` + opasitas 0 → 100 dalam 260 ms (`[0.22, 1, 0.36, 1]`); terukur 801 → 751 → 729 → 724 px dengan opasitas 0 → 64 → 94 → 100. Saat rute berubah, `animate` diarahkan ke `y: 120%` dan tombol jadi `tabIndex -1` sebelum portal dilepas bersama halaman. Dengan `prefers-reduced-motion` bar langsung di posisi akhir (724 px, 100%). |
| Bilah atas ponsel tanpa judul | ✅ | Teks judul halaman (“Paket offline”, “Pencocokan sumber”, dst.) dihapus dari bilah atas; tinggal logo KALDERA dan tombol aksi (h=64 px, tanpa elemen `<p>`). Peta `TITLES` yang jadi tak terpakai juga dihapus. |

## Notifikasi Web Push & pusat notifikasi (12 Desember 2026)

| Perubahan | Status | Bukti / catatan |
| --- | --- | --- |
| Push sungguhan ke perangkat | ✅ | `pywebpush` + VAPID (kunci dev dibuat otomatis di `backend/instance/vapid.json`, mode 0600; production wajib dari env). `POST /api/push/subscribe` menyimpan `endpoint`/`p256dh`/`auth` tanpa akun, `flask push-dispatch` mengirim satu notifikasi per langganan per siklus. Terukur: `GET /api/push/config` → `enabled:true`, `dispatch_once` → `{'sent': 1, 'tags': ['volcano:MER:3']}` dengan `last_push_at` terisi. |
| Notifikasi tetap datang saat app tertutup | ✅ | Evaluasi dilakukan **server**: gempa M≥4,5 dalam 100 km/24 jam, status gunung berubah, level III–IV dalam 10 km, level II dalam 5 km. Posisi kasar (±1 km, dibulatkan klien) dikirim hanya bila pengguna menyalakan peringatan posisi. Uji: push dikirim lewat `ServiceWorker.deliverPushMessage` → `showNotification` membuat notifikasi tag `volcano-status`; tab terbuka menerima pesan `kaldera:push` dan mengisi lonceng + toast. |
| Status jangkauan, bukan "aman" | ✅ | `evaluate_position` mengembalikan `zone.state` (`inside`/`outside`), `source`, `source_time`, `fetched_at`, `stale`, `disclaimer`. Contoh respons: "Di dalam jangkauan pemberitahuan KALDERA: 1 peringatan aktif." dengan disclaimer "KALDERA tidak menetapkan radius aman". Tidak ada kata "aman"/"siap berangkat" dan tidak ada skor gabungan. |
| Lonceng membuka dropdown | ✅ | `NotificationBell` (top bar, rail, laci menu, header beranda) membuka `role="dialog"` berisi maksimal 6 notifikasi terbaru, status zona, sakelar peringatan posisi, "Tandai dibaca", "Lihat semua peringatan", "Bersihkan"; menutup saat klik luar/Escape. Terukur 390 px: panel 374×330 px di `top:67`; rail desktop: 336×276 px di dalam viewport (`left:14`, `bottom:695`); badge "Notifikasi, 1 belum dibaca" hilang setelah "Tandai dibaca". |
| Toast bertumpuk ke bawah & ringkas | ✅ | Ponsel: `fixed inset-x-2 top-[4.25rem]`, maksimal 2 kartu, teks 12/11 px, padding `p-2`, tombol tutup 36 px; desktop: kanan bawah 26 rem. Urutan render dibalik sehingga kartu terbaru di atas dan tumpukan tumbuh ke bawah. Terukur: kartu di `top:65` dan `top:161` (tidak menutupi tombol aksi bawah); toast memakai `z-40` sehingga dropdown (`z-75`) dan bilah atas (`z-50`) tetap di atas. |
| Read/unread & dedupe | ✅ | `kaldera.notifications.v1` (maks 40, dedupe per kunci, `at`/`read` dipertahankan saat peristiwa yang sama dipungut ulang). Push dengan tag sama tidak memunculkan toast kedua dan tidak mengembalikan status "belum dibaca". 5 unit test di `src/lib/notification-center.test.ts`. |
| Perbaikan bug saat uji hidup | ✅ | (1) Aturan gempa mencampur datetime naive (SQLite) dengan aware (`utcnow()`) → `TypeError`; kini dinormalkan lewat `_aware()` dan dijaga 2 test regresi. (2) `pywebpush` tidak menerima PEM mentah sebagai string → `TypeError`; kunci kini diubah ke `py_vapid.Vapid` sebelum dikirim. |
| Teks bantuan jujur | ✅ | `/bantuan` tidak lagi menyatakan "posisi tidak dikirim ke server" atau "tidak berjalan saat aplikasi ditutup"; dijelaskan bahwa titik kasar dikirim hanya saat peringatan posisi dinyalakan dan bisa dihapus dengan mematikannya. |

## Iterasi 13 Desember 2026 (bento Akun, carousel Sumber)

| Perubahan | Status | Bukti / catatan |
| --- | --- | --- |
| Akun (desktop): bento 2 kolom | ✅ | Header kartu `rounded-2xl` berisi avatar 64 px, nama, email, "Anggota sejak", rutinitas minggu ini (titik Sen–Min), dan tombol Bagikan/Keluar; grid `lg:grid-cols-[minmax(0,1fr)_360px]`. Terukur 1440 px: kolom kiri 910 px (promo peta jejak, Aktivitas, Notifikasi HP), kanan 360 px (Statistik saya, Gunung yang sudah di-summit, Jalur pernah didaki); `scrollWidth = innerWidth`. |
| Akun (desktop): tabel statistik nyata | ✅ | Tiga seksi: **4 minggu terakhir** (jendela 28 hari), **tahun berjalan**, **sepanjang waktu**, masing-masing Pendakian/Waktu/Jarak/Elevasi. Terukur pada akun uji berisi 4 riwayat: 4 minggu → 4 pendakian, 20j 15m, 2.756 m; sepanjang waktu → 21,5 km. |
| Akun (mobile): bento "You" | ✅ | Tab Ringkasan/Riwayat/Lainnya. Kartu Minggu ini (jarak, waktu, elevasi gain + garis 12 minggu), baris Runtutan ("2 minggu berturut-turut ada pendakian"), kartu Notifikasi HP, grid 2 kolom (cincin Gunung disummit 3/69 dan Total elevasi 2.756 m), lalu Riwayat pendakian bergaya training log dengan titik Sen–Min. Terukur 390 px: 7 seksi, tanpa luapan mendatar, jarak bawah 104 px di atas navigasi. |
| Akun: konten Notifikasi HP dipertahankan | ✅ | Komponen `PushSettings` yang sudah ada dipakai ulang apa adanya (peringatan posisi, izin notifikasi perangkat, notifikasi latar belakang server, tombol Perbarui posisi & Nyalakan/Matikan peringatan, status jangkauan + sumber); hanya pembungkusnya disamakan ke `rounded-2xl` dan tombol dinaikkan ke 44 px. |
| Akun: state kosong tetap | ✅ | Akun tanpa riwayat: "Belum ada gunung yang di-summit. Simpan riwayat pendakian dari mode offline…", "Belum ada jejak tersimpan. Simpan pendakian dari mode offline agar peta ini terisi.", dan ringkasan riwayat "Belum ada riwayat tersinkron. Selesai mendaki di mode offline, lalu tekan “Simpan ke akun”…" — semuanya masih teks yang sama. |
| Akun: kejujuran data statistik | ✅ | Elevasi **tidak** direkam GPS; nilai dijumlahkan dari `ascent_m` profil jalur katalog yang dicocokkan lewat `trail_id`. Bila tidak ada jalur yang cocok, tile menampilkan "—" dan catatan cakupan ("N dari M pendakian punya data elevasi jalur"), bukan nol. Tab sosial/lencana/favorit tidak dibuat karena backend tidak menyimpannya; dijelaskan di tab Lainnya. |
| Sumber (mobile): carousel bertumpuk | ✅ | `SourceCardStack` menampilkan tiga lapisan (0 px/`scale 1`, −34 px/`0.965`/`1.5°`/`opacity .8`, −64 px/`0.93`/`3°`/`opacity .6`); kartu belakang hanya badge kode+provinsi. Transisi 280 ms `cubic-bezier(0.22,1,0.36,1)`, berhenti total saat `prefers-reduced-motion`. Terukur 390 px: lapisan di `top` 564/538/516 px, lebar 366 px, tanpa luapan. |
| Sumber (mobile): swipe + navigasi alternatif | ✅ | Drag Framer Motion (ambang 60 px atau kecepatan 420 px/s) terbukti mengubah kartu Agung → Ambang → Anak Krakatau; tersedia tombol panah 44 px (sebelumnya/berikutnya, membungkus daftar), tombol panah kiri/kanan di keyboard, dan penanda pagination berjendela (6 titik, masing-masing area sentuh 44×44 px) dengan penghitung "3 / 69". `aria-roledescription="carousel"`, `aria-live` mengumumkan "Ambang, kartu 2 dari 69". |
| Sumber: kartu depan identik dengan sebelumnya | ✅ | Isi kartu diekstrak ke `SourceVolcanoCard` dan dipakai apa adanya oleh daftar desktop maupun kartu depan carousel: badge status + kode + provinsi, foto dengan gradasi, nama + badge level, delapan bullet data, catatan VAR, "Label visual KALDERA", kredit foto, dan tombol Detail. Di ≥1024 px halaman tetap berupa daftar vertikal (69 kartu, terukur 1280 px tanpa carousel). |

## Iterasi 13 Desember 2026 (perbaikan pengelola, toast, riwayat)

| Perubahan | Status | Bukti / catatan |
| --- | --- | --- |
| Pengelola: Back tidak lagi meminta login ulang | ✅ | Halaman masuk memakai `navigate("/pengelola", { replace: true })`, jadi halaman formulir keluar dari riwayat. Bila token tab masih ada, `/pengelola/masuk` dialihkan ke dashboard (`<Navigate replace>`). Terukur: login → Back tetap di `/pengelola`, formulir tidak muncul, token sesi tidak dihapus. Token hanya dibuang saat server menjawab 401 (sesi memang kedaluwarsa). |
| Pengelola: ukuran kartu stabil di ponsel | ✅ | Penyebab luapan 33 px saat SOS masuk: `<li>` berisi `min-w-0` tapi kolom grid belum bisa menyusut (`grid` tanpa `minmax(0,1fr)`). Semua panel kini `min-w-0 overflow-hidden`, teks koordinat `break-words`, tombol "Tandai selesai" 44 px dan tidak lagi memaksa lebar. Terukur 390 px dengan 1 SOS: `scrollWidth = innerWidth`, empat seksi semuanya 366 px, tile 179×88 px. |
| Pengelola: dashboard bento | ✅ | `rounded-2xl` untuk kepala (email + cakupan + Muat ulang/Keluar), enam tile angka (2 kolom ponsel, 3 kolom ≥sm) dengan angka mono 2xl dan warna status hanya saat ada masalah, panel SOS di kolom 340 px, sesi aktif + status jalur di kolom utama. Terukur 1280 px: tile 368×88 px, SOS 340 px di `x=894`, tanpa luapan; 390 px: tile 179×88 px. |
| Toast: bertumpuk ke belakang | ✅ | Hanya kartu terbaru yang tampil penuh; sisanya diletakkan absolut di belakangnya (offset 12 px per lapis, `scale 0.97`, diredupkan, `aria-hidden` + `inert`) sehingga tingginya tetap satu kartu. Tombol `+N notifikasi lain` (44 px) membuka tumpukan menjadi daftar penuh dan berubah jadi `Rapikan tumpukan` untuk menutupnya. Urutan selalu berdasarkan kemunculan terakhir: notifikasi yang diperbarui (isi sama) dipindah ke depan tumpukan, bukan tetap di posisi lamanya. Terukur 390 px: kartu depan 68–155 px, kartu belakang 80–164 px (9 px mengintip), total 147 px termasuk tombol; 1280 px: 16–119 px dan 28–128 px, lebar 416 px, tanpa luapan. |
| Toast: notifikasi kembar digabung | ✅ | `pushToast` memakai kunci identitas (tone+judul+deskripsi atau `key` eksplisit); notifikasi yang sama memperbarui kartu dan mengulang hitung mundur. Peringatan posisi memakai `key` tetap, sehingga menekan sakelar dua kali tetap menghasilkan satu kartu. |
| Rencana ditutup: riwayat tidak hilang, tersinkron otomatis | ✅ | `close()` menyimpan riwayat lebih dulu (`archiveCachedHike`) baru menutup rencana; entri daftar perangkat ditandai `closed_at` lewat `markSavedPlanClosed`, bukan dihapus, dan jejak `kaldera.track.v1.<token>` tetap ada. Terukur: menutup rencana dengan 12 titik mengunggah riwayat 0,78 km / 11 menit ke akun dan pesan "Rencana ditutup; riwayat pendakian sudah tersimpan ke akun." Halaman rencana tertutup lalu menampilkan panel **Riwayat di akun** berisi waktu unggah dan tombol **Sinkronkan ulang** (44 px). Bila saat ditutup sedang luring, panel menampilkan "Jejak N titik masih tersimpan di perangkat dan belum masuk akun" dengan tombol **Sinkronkan ke akun**; terukur menekannya mengunggah 16 titik (1,53 km) dan status berubah menjadi "Tersimpan ke akun pada …". Daftar rencana di `/rencana` juga menampilkan tombol sinkron untuk entri tertutup yang belum terunggah. |
| Sinkronisasi otomatis bawaan | ✅ | `AppShell` mengirim antrean riwayat setiap kali online + sudah masuk (tanpa membuka halaman Akun), dan mode pendakian mengunggah jejak tiap menit bila bertambah ≥20 titik dengan kunci `client_record_id` yang sama (tidak menduplikasi). Teks state kosong diperbarui agar tidak menyuruh pengguna menekan tombol. |
| Bagikan riwayat: latar peta + jejak GPS | ✅ | Tombol bagikan 44 px di setiap baris riwayat. Kartu merender **peta sungguhan**: MapLibre di luar layar dengan gaya `overviewStyle` (OpenFreeMap, jalan/label/pantai), relief DEMNAS yang dihitung sendiri (tile terrarium didekode → hillshade + warna hipsometrik, dipasang sebagai image source di bawah air/jalan/label), lalu jejak GPS sebagai garis oranye 7 px dengan penanda mulai/selesai. Kanvas 1080×1920; peta menempati ±66% atas. Terukur pada jejak Rinjani: 139 bucket warna, simpangan baku luminansi 29 (medan berelief, bukan bidang rata), 0,84% piksel jejak; jejak Krakatau menghasilkan 13,5% piksel air. Bila WebGL/tile gagal (luring), kartu kembali ke pola kontur lama. Dialog 358 px di ponsel tanpa luapan. |

## Perintah verifikasi

```bash
cd frontend
npx tsc -b          # bersih
npm run lint        # hanya warning fast-refresh/ref yang sudah ada
npm test            # 77 test, 15 berkas
npm run build       # sukses, PWA 55 entri (termasuk /push-sw.js)

cd ../backend
PYTHONPATH=. ../.venv/bin/python -m pytest -q   # 94 lulus (termasuk regresi rate limiter & push)
PYTHONPATH=. ../.venv/bin/python -m flask seed-mountains
PYTHONPATH=. ../.venv/bin/python -m flask seed-trails   # katalog OSM + elevasi DEMNAS

# audit aksesibilitas: axe-core lewat Chrome headless pada rute utama, terang + gelap, desktop + 390 px.
```

## Audit teks antarmuka

| Kriteria | Status | Bukti |
|---|---|---|
| Tanpa jargon internal di teks tampil | ✅ | Istilah token, snapshot, cache, payload, endpoint, schema, JSON, API, backend, worker, WebGL, tile, geometri, Naismith, CAP, service worker, dan "real-time" dihapus dari seluruh teks yang tampil (halaman, komponen, toast, email, dan label kesiapan paket). Padanan: "data terakhir", "data tersimpan", "garis jalur", "peta area jalur", "estimasi waktu berjalan". Istilah resmi MAGMA/PVMBG, VONA, VEN, KRB, DEMNAS, BMKG, dan OSM dipertahankan. |
| Em dash dihapus dari teks tampil | ✅ | Tidak ada `—` pada teks yang dirender; prosa memakai titik, koma, titik dua, atau `·`. Nilai kosong memakai `-` (format angka, tanggal, kartu bagikan). Em dash pada judul CAP resmi dinormalkan menjadi `·` saat ditampilkan. |
| Teks yang mengulang dihapus | ✅ | Catatan seperti "token adalah kunci akses, jangan dibagikan", "Statusnya jujur", "ditampilkan apa adanya", "Alur ini tidak perlu dihafal", "Biarkan tab ini terbuka", dan pengulangan disklaimer di tiap panel dihapus. Disklaimer resmi tersisa satu per halaman/panel. |
| Teks kartu bagikan | ✅ | Kalimat "Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status resmi PVMBG." dihapus dari dialog bagikan, kartu hover beranda, dan footer PNG. Keterangan kartu kini hanya menjelaskan peta relief dan garis jejak. |
| Label dan status konsisten | ✅ | Status rencana memakai kata Indonesia ("aktif", "terlambat"), tombol riwayat memakai "Kirim ke akun"/"Kirim ulang", status paket memakai "Data per …", dan tanggal footer sumber diformat (bukan ISO mentah). |
| Kredensial demo tidak tampil di produksi | ✅ | Catatan akun demo di halaman masuk pengelola hanya dirender saat `import.meta.env.DEV`. |
| Verifikasi | ✅ | 14 rute diperiksa di 1440 px dan 390 px (`/`, `/gunung/AGU`, `/jalur/116`, `/bantuan`, `/sumber`, `/paket-offline`, `/peringatan`, `/rencana`, `/rencana/:token`, `/rencana/:token/pendakian`, `/bandingkan`, `/masuk`, `/pengelola/masuk`, `/pengelola`): 0 kata terlarang, 0 em dash, `scrollWidth - innerWidth = 0`. tsc bersih, vitest 77/77, oxlint 0 error, build sukses, pytest 94/94. |

## Audit kesiapan produksi (13 Desember 2026)

| Area | Status | Bukti / catatan |
| --- | --- | --- |
| Worker MapLibre di build produksi | ✅ | MapLibre v6 menghitung URL worker dari `import.meta.url`; Vite tidak memancarkannya sehingga peta jatuh ke mode tanpa tile. `src/maps/maplibre.ts` mengekspor `loadMapLibre()` yang mendaftarkan `maplibre-gl-worker.mjs?url` lewat `setWorkerUrl`; keempat pemakai (peta beranda, 3D, jalur, share map) memakai jalur ini. Terverifikasi di `vite preview`: canvas ada, 0 console error, 3D dan `/jalur/116` bersih. |
| Code splitting rute | ✅ | 15 halaman non-beranda memakai `lazy()` + `Suspense`; chunk awal 961 → 686 KB (290 → ~207 KB gzip), chunk halaman 18–45 KB. Beranda tetap eager agar LCP cepat. |
| Font subset | ✅ | Hanya latin 400/500/600/700 (Prompt) dan 400/500 (IBM Plex Mono): woff2 28 → 6 berkas, precache font 339 → 101 KB. |
| Foto gunung | ✅ | 65 JPEG (11,8 MB) diganti WebP 640 px (2,1 MB) lewat `tools/fetch_volcano_photos.py --resize 640` (ffmpeg). Foto tidak diprecache; cache runtime `kaldera-photos` maks 90 entri. `dist` 16 → 5,9 MB. |
| Manifest & head PWA | ✅ | `id`, `dir`, `display_override`, `shortcuts` (`/paket-offline`, `/peringatan`), `screenshots` narrow/wide, `prefer_related_applications:false`; head memuat meta Apple (`capable`, `title`, status bar), OG image 1200×630, `twitter:card`, dan `theme-color` yang mengikuti tema terang/gelap. Screenshot & OG dikecualikan dari precache. |
| Cache terrain | ✅ | Dua aturan Workbox tidak lagi berbagi `cacheName` (`kaldera-terrain-demnas` vs `kaldera-terrain-s3`); `/api/terrain/*` punya aturan CacheFirst sendiri, bukan cache API. |
| Langganan push tahan gagal | ✅ | `Notification.requestPermission()` di-`await` sebelum subscribe; `navigator.serviceWorker.ready` dibatasi timeout 4 s; kunci VAPID dibandingkan dan langganan diganti saat berubah; handler `pushsubscriptionchange` mendaftar ulang endpoint ke server. |
| Privasi perangkat | ✅ | Menghapus rencana tersimpan kini ikut menghapus salinan rencana + jejak GPS di `localStorage`; posisi yang dikirim ke server dibulatkan ±1 km di klien. |
| Paket offline | ✅ | Hapus paket membersihkan tile terkait dari Cache Storage (bukan menghapus antrean event yang tidak berkaitan); "Cek kesiapan" memverifikasi tile lewat `caches.match` sehingga laporan sesuai isi perangkat. |
| Rute gagal / chunk usang | ✅ | `vite:preloadError` memuat ulang sekali; `errorElement` berbahasa Indonesia untuk rute root dan mode pendakian. |
| Target sentuh | ✅ | Kontrol peta MapLibre 29 → 44 px, tombol bilah atas/lonceng 40 → 44 px, tombol "Muat ulang" spanduk data basi 36 → 44 px. |
| Detail rencana tanpa sinyal | ✅ | `/rencana/<token>` kini menyimpan salinan saat berhasil dibuka dan memakainya bila jaringan mati: halaman tetap menampilkan nama pendaki, jalur, kontak, dan riwayat check-in (terverifikasi dengan mode offline). Menutup rencana tanpa sinyal mengantrekan penutupan, bukan gagal. |
| Antrean offline terbatas | ✅ | Percobaan dibatasi 10 kali; galat 4xx (selain 429) dibuang agar antrean tetap maju, sementara kegagalan jaringan tetap dicoba ulang. Batas ini sebelumnya tak ada sehingga antrean bisa berputar selamanya. |
| Kuota penyimpanan | ✅ | Unduhan meminta `storage.persist()` lebih dulu dan bila `QuotaExceededError` muncul, paket tertua dibuang lalu disimpan ulang; pesan galat menyebut ruang penuh, bukan "gagal" generik. |
| Precache PWA | ✅ | Instalasi bersih (profil baru) menyimpan 74 entri unik: chunk rute, worker MapLibre, 6 berkas font, dan 4 ikon; foto gunung, screenshot manifest, dan OG image tidak diprecache. `includeAssets` dihapus karena menduplikasi `globPatterns`. |
| Cache API peramban | ✅ | Aturan NetworkFirst `/api/*` mengecualikan `/api/geo` (koordinat pengguna), `/api/health`, dan `/api/terrain/*`; respons `no-store` dari server juga tidak ditimpa. |
| Kontak tanpa email | ✅ | Rencana dengan kontak telepon saja menampilkan peringatan eksplisit bahwa peringatan keterlambatan/SOS tidak dikirim otomatis (email satu-satunya kanal otomatis). |
| Verifikasi akhir | ✅ | 13 rute di 1440 px dan 13 rute di 390 px: `scrollWidth - innerWidth = 0`, 0 console error; navigasi offline (`/peringatan`, `/gunung/MER`, `/bantuan`) tetap ter-render dari precache; unduh paket offline (cache `kaldera-terrain-demnas` terisi), hapus paket membersihkan tile (15 → 0 entri), dan Cek kesiapan melaporkan jumlah tile yang benar-benar ada di Cache Storage. tsc bersih, vitest 77/77, oxlint 0 error, build sukses, pytest 101/101. |

## Catatan deviasi sadar

1. **Penanda peta memakai warna level** — penanda beranda berupa segitiga dengan warna `--status-1..4` sesuai level MAGMA terbaru, sama seperti badge status resmi. Sebelumnya penanda netral.
2. **Rute estimasi untuk gunung tanpa jalur OSM** — 25 rute memakai garis lurus dari akses jalan/puncak terdekat. Namanya menyebut "estimasi" dan `data_source` menyatakan "bukan jalur pendakian resmi"; tidak ada klaim jalur resmi.
3. **Elevasi per titik hanya bila tile DEMNAS tersedia** — 92 dari 121 jalur punya profil DEM; sisanya memakai interpolasi dan chart menyebut estimasi.
4. **Analisis hipotermia memakai model HGB internal** — hasil "risiko ekstrem" pada wind chill 7,6 °C adalah keluaran model yang ada, ditampilkan bersama disclaimer "indikator internal, bukan status resmi".
5. **Tile offline sebatas koridor puncak** — radius 0,07° (~8 km) z10–12; di luar area itu peta butuh jaringan, dan Mode Pendakian punya sketsa SVG sebagai fallback.
6. **Tiga gunung tanpa jalur OSM** — Anak Krakatau, Sangeangapi, dan Batutara adalah pulau vulkanik terpencil; Overpass tidak memuat way kaki di sana (0 elemen). Ketiganya memakai rute pendekatan estimasi atau data contoh yang dilabeli eksplisit, bukan jalur resmi.
7. **Sinkronisasi latar tanpa Background Sync** — antrean check-in/SOS/penutupan dikirim saat aplikasi terbuka (event `online`, buka halaman, atau tombol sinkron). Belum memakai Background Sync API, jadi perangkat yang benar-benar tertutup baru mengirim saat pendaki membuka aplikasi lagi; pesan antrean menyatakan "belum terkirim" agar tidak menyesatkan.
8. **Layer MAGMA memakai cache** — peta menampilkan gempa/gerakan tanah yang sudah tersinkron poller, bukan panggilan langsung ke MAGMA saat pan/zoom (kuota + tidak boleh mengubah status).
