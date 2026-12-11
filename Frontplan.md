# KALDERA — Frontend Plan

> Dokumen implementasi frontend KALDERA berdasarkan `Plan.md`, dengan fokus utama pada **Bagian 10.8 — Alur layar dan desain antarmuka**. Dokumen ini menerjemahkan rancangan produk menjadi struktur halaman, komponen, perilaku UI, state, dan urutan implementasi frontend.

## 1. Tujuan dan batasan

Frontend KALDERA adalah PWA untuk pendaki dan dashboard web untuk pengelola. Antarmuka harus membantu pengguna memahami status resmi gunung, membandingkan jalur, menyiapkan pendakian, dan menggunakan peta saat koneksi terbatas.

### Prinsip wajib

1. **Status resmi MAGMA tidak diubah.** Level, tanggal berlaku, laporan, dan rekomendasi ditampilkan sesuai data sumber.
2. **Jangan menyatakan gunung atau jalur “aman”.** Hindari istilah yang dapat dibaca sebagai izin berangkat.
3. **Pisahkan informasi resmi dan analisis KALDERA.** Status resmi memiliki panel sendiri; cuaca dan paparan jalur diberi label analisis/sumber masing-masing.
4. **Atribusi selalu terlihat.** Informasi kebencanaan harus menyertakan sumber, waktu data, dan keterangan bahwa KALDERA bukan kanal peringatan resmi PVMBG.
5. **Data kedaluwarsa harus jujur.** Tampilkan banner/stempel waktu dan jangan menyebut snapshot sebagai data terkini.
6. **Ponsel adalah target utama untuk alur pendakian.** Desktop tetap didukung untuk eksplorasi dan dashboard pengelola.
7. **Mode Pendakian selalu menggunakan peta 2D.** Jangan memuat modul 3D pada mode ini.
8. **Offline-first.** Peta dan data paket gunung harus tetap dapat digunakan tanpa koneksi setelah diunduh.

## 2. Teknologi frontend

| Bagian | Teknologi |
|---|---|
| Framework | React |
| Build tool | Vite |
| Bahasa | TypeScript |
| Styling | Tailwind CSS |
| Komponen UI | shadcn/ui (komponen lokal di `src/components/ui`) |
| Animasi UI | Framer Motion |
| Ikon | lucide-react |
| Utilitas class | `cn` dari `src/lib/utils.ts` (clsx + tailwind-merge) |
| Peta 2D dan terrain 3D | MapLibre GL JS |
| Format paket tile | PMTiles |
| PWA dan service worker | Workbox |
| Penyimpanan offline/event queue | IndexedDB melalui Dexie |
| Grafik profil jalur | Komponen grafik berbasis data elevasi |
| Validasi form | Validasi skema di sisi klien; backend tetap menjadi otoritas validasi |

Versi paket dan lisensinya harus diverifikasi sebelum rilis dan dicatat pada dokumentasi komponen.

### 2.2 Stack sistem KALDERA (konteks integrasi frontend)

| Lapisan | Teknologi/komponen | Tanggung jawab |
|---|---|---|
| Frontend | React, Vite, TypeScript, Tailwind CSS, shadcn/ui | PWA pendaki dan dashboard pengelola |
| UI motion/icon | Framer Motion, lucide-react | Animasi interaksi dan ikon |
| Peta | MapLibre GL JS, PMTiles, SRTM terrain-RGB | Peta ringkasan 2D/3D dan peta jalur 2D |
| Offline/PWA | Workbox, service worker, Dexie, IndexedDB | Cache aset/peta, penyimpanan paket, antrean event |
| Backend API | Python, FastAPI, httpx, Pydantic, SQLAlchemy | API KALDERA, integrasi sumber, validasi dan model data |
| Penjadwalan | APScheduler | Pekerjaan sinkronisasi/pembaruan terjadwal |
| Database | PostgreSQL; PostGIS opsional | Penyimpanan data aplikasi dan query spasial bila diperlukan |
| Data cuaca | BMKG dan Open-Meteo | Prakiraan cuaca dengan atribusi masing-masing |
| Data gunung | MAGMA Indonesia; OSM untuk konteks peta | Status resmi, laporan, VONA/VEN, dan konteks geografis |
| Pemrosesan/ML | Python, Shapely, pandas, scikit-learn | Geometri jalur, pemrosesan data dan model pendukung sesuai Plan.md |
| Serving/deployment | Caddy, Docker Compose, VPS | HTTPS dan penyajian aplikasi/tile |

Frontend hanya mengakses API KALDERA. Kredensial MAGMA dan proses pengambilan data eksternal tetap berada di backend. Detail versi, lisensi, dan ketersediaan setiap paket harus diverifikasi dari lockfile serta hasil audit proyek.

### 2.1 Fondasi proyek dan dependensi UI

Gunakan struktur Vite + React + TypeScript + Tailwind CSS. Inisialisasi awal (jika proyek frontend belum tersedia):

```bash
npm create vite@latest frontend -- --template react-ts
cd frontend
npm install
npm install tailwindcss @tailwindcss/vite
npm install framer-motion lucide-react
npx shadcn@latest init
npx shadcn@latest add button
```

Konfigurasi Tailwind mengikuti versi yang dipilih saat inisialisasi; jangan mencampur konfigurasi Tailwind v3 dan v4.

Dependensi tambahan yang diperlukan oleh implementasi `Button` shadcn/ui yang diberikan: `@radix-ui/react-slot` dan `class-variance-authority`. Utilitas `cn` umumnya memerlukan `clsx` dan `tailwind-merge`; pastikan tersedia melalui setup shadcn atau pasang eksplisit.

```bash
npm install @radix-ui/react-slot class-variance-authority clsx tailwind-merge
```

**Path komponen:** pada konfigurasi shadcn standar, alias `@/components` menunjuk ke `src/components`, sehingga komponen UI berada di `src/components/ui/` (bukan folder root `components/ui` kecuali alias proyek memang diatur demikian). Pastikan alias `@/*` pada `tsconfig` dan konfigurasi Vite mengarah ke `src/*`. Folder `components/ui` penting agar komponen shadcn konsisten, mudah ditemukan, dapat digunakan ulang, dan impor seperti `@/components/ui/button` tidak menyebar ke path berbeda.

Contoh struktur: `src/components/ui/button.tsx`, `src/components/ui/trail-card.tsx`, `src/components/volcano/volcano-hover-card.tsx`, dan `src/lib/utils.ts`. Jangan menyalin ulang `Button` jika komponen hasil `shadcn add button` sudah tersedia; gunakan komponen tersebut.

## 3. Arsitektur informasi dan navigasi

### 3.1 Area pendaki

Navigasi utama:

- **Beranda** — peta Indonesia dan daftar gunung.
- **Peringatan** — daftar peringatan CAP yang relevan.
- **Rencana** — membuat dan melihat rencana pendakian.
- **Paket Offline** — paket gunung yang tersedia dan status unduh.
- **Akun / Bantuan** — panduan, disclaimer, dan informasi aplikasi.

Pada desktop, navigasi dapat berupa sidebar atau header. Pada ponsel, gunakan navigasi bawah dengan jumlah item ringkas. Halaman detail gunung dan rencana dapat dibuka sebagai halaman penuh; panel ringkas di peta dapat menggunakan bottom sheet.

### 3.2 Area pengelola

Area pengelola terpisah dari navigasi pendaki dan wajib login:

- Ringkasan dashboard.
- Peta gunung dan sesi pendakian aktif.
- Daftar overdue dan SOS.
- Pengelolaan jalur.
- Pengelolaan titik/POI dan status validasinya.

Tidak ada halaman atau aksi admin yang dapat diakses tanpa autentikasi.

### 3.3 Peta alur utama

```text
Beranda (peta Indonesia)
  └─ pilih/ketuk penanda gunung
      └─ kartu ringkas gunung
          └─ Detail gunung (peta ringkasan 3D)
              ├─ Status resmi, VAR, VEN, VONA, rekomendasi
              ├─ Ringkasan cuaca dan kondisi
              └─ Rencana Pendakian
                  ├─ pilih jalur, tanggal, jumlah pendaki
                  ├─ kondisi cuaca per jam
                  ├─ profil jalur per pos
                  ├─ checklist perlengkapan
                  └─ paket offline
                      └─ Mulai Pendakian
                          └─ Mode Pendakian (peta 2D offline)
                              ├─ GPS dan jejak
                              ├─ geofence dan checkpoint
                              ├─ check-in
                              └─ SOS
```

Gunung yang belum memiliki data jalur tetap tampil di beranda. Kartu dan detailnya menampilkan status resmi, lalu keterangan **“Belum ada data jalur”**; jangan membuat jalur atau angka perkiraan yang tidak tersedia.

## 4. Spesifikasi halaman

### 4.1 Beranda — peta Indonesia

**Tujuan:** menjadi titik awal untuk menemukan gunung dan melihat status resminya secara ringkas.

Elemen UI:

- Peta Indonesia memenuhi area utama.
- Satu penanda untuk setiap gunung dari endpoint daftar gunung.
- Warna penanda mengikuti level resmi MAGMA; jangan membuat kategori level baru.
- Kontrol zoom, orientasi, pencarian nama gunung, dan tombol lokasi bila izin diberikan.
- Legenda level yang menggunakan istilah dan warna yang konsisten dengan data resmi.
- Indikator waktu pembaruan dan status koneksi.
- `SourceFooter` atau atribusi ringkas yang tetap terbaca.

Interaksi:

- Desktop: hover pada penanda membuka `VolcanoHoverCard`.
- Ponsel: ketuk satu kali pada penanda membuka kartu ringkas/bottom sheet.
- Ketuk tombol detail atau pilih penanda kembali untuk membuka detail gunung.
- Jika tidak ada data jalur, tampilkan “Belum ada data jalur”.

Isi kartu ringkas:

- Nama gunung.
- Level resmi dan tanggal berlaku.
- Jumlah jalur yang tersedia; bila tidak ada, tampilkan “Belum ada data jalur”.
- Ketinggian dari API/DEM yang tersedia.
- Ringkasan cuaca yang diberi label dan sumber terpisah dari status.
- Tombol “Lihat detail”.
- Sumber dan waktu data serta disclaimer yang diperlukan.

### 4.1.1 Kartu preview hover pada marker gunung (adaptasi TrailCard)

Gunakan komponen contoh `TrailCard` sebagai **referensi visual dan pola animasi**, bukan salin-tempel tanpa perubahan. Props contoh tersebut (`distance`, `elevation`, `duration`, `creators`) adalah data jalur, sedangkan kartu di beranda harus mewakili gunung. Implementasikan komponen khusus `VolcanoHoverCard` dengan gaya visual serupa: kartu mengambang, sudut membulat, foto/visual gunung di bagian atas, overlay gradasi agar teks terbaca, informasi ringkas di bagian bawah, serta animasi lift/scale yang halus.

**Perilaku desktop:**

1. Kursor masuk ke marker gunung: marker menjadi aktif dan `VolcanoHoverCard` muncul dekat marker, tanpa menutupi titik yang sedang ditunjuk.
2. Kartu tetap terbuka ketika kursor berpindah dari marker ke kartu (gunakan satu hover-region atau delay penutupan singkat agar tidak flicker).
3. Kartu menutup saat kursor keluar dari marker dan kartu, atau saat pengguna menekan Escape / memilih marker lain.
4. Posisi kartu dijaga di dalam viewport; jika ruang di kanan/kiri/atas terbatas, flip ke sisi yang tersedia.
5. Tombol “Lihat detail” membuka halaman detail gunung. Tombol arah/directions dari contoh TrailCard tidak digunakan pada kartu gunung.

**Isi `VolcanoHoverCard`:**

- Foto gunung atau thumbnail yang hak penggunaannya jelas; jika tidak tersedia gunakan ilustrasi/placeholder lokal, jangan mengarang foto dari data API.
- Nama gunung dan lokasi administratif jika tersedia.
- Level resmi MAGMA, label dan tanggal berlaku, ditampilkan sebagai blok/status tersendiri.
- Jumlah jalur; bila nol tampilkan “Belum ada data jalur”.
- Ketinggian yang bersumber dari `volcano/list` atau DEM.
- Ringkasan cuaca opsional, diberi label **Analisis KALDERA** serta titik acuan dan sumber. Cuaca tidak boleh digabungkan dengan level resmi.
- Satu baris atribusi “Sumber: MAGMA Indonesia, PVMBG · [waktu]” dan disclaimer tetap aplikasi bukan kanal peringatan resmi PVMBG.

**Adaptasi teknis komponen:**

- Buat `src/components/volcano/volcano-hover-card.tsx`; komponen UI dasar dan `Button` berada di `src/components/ui/`.
- Gunakan `motion` dari `framer-motion` untuk transisi masuk/keluar dan hover lift yang ringan; hormati `prefers-reduced-motion`.
- Gunakan ikon dari `lucide-react` (misalnya `ArrowUpRight`, `Mountain`, `MapPin`, `Route`) dan jangan membuat SVG ikon manual jika ikon tersedia.
- Gunakan `cn` dari `@/lib/utils` untuk menggabungkan class Tailwind.
- Props minimum: `volcano`, `open`, `onOpenDetail`, `onPointerEnter`, `onPointerLeave`; data harus berasal dari model/API, bukan konstanta demo.
- Pada ponsel tidak ada hover: ketuk marker membuka kartu yang sama sebagai bottom sheet; tombol dan area sentuh minimal 44 px.
- Kartu tidak boleh menampilkan label “Risiko Tinggi” tanpa konteks, skor keselamatan, atau status “Siap”.

Contoh pemetaan desain TrailCard ke kartu gunung: hero image + gradient + title/location dipertahankan; blok difficulty diganti status resmi MAGMA; creators diganti metadata lokasi/sumber; map preview diganti mini-lokasi/thumbnail kontur jika datanya ada; distance/elevation/duration diganti jumlah jalur/ketinggian/ringkasan cuaca dengan label sumber. Jangan menampilkan field yang tidak tersedia.

### 4.2 Detail gunung — peta ringkasan 3D

**Tujuan:** memberi konteks visual medan dan menyajikan informasi resmi gunung yang dipilih.

Tata letak desktop:

- Area peta 3D sebagai panel visual utama.
- Panel status/detail di sisi peta.
- Panel dapat digeser atau ditumpuk pada layar sempit.

Tata letak ponsel:

- Peta 3D di bagian atas dengan tinggi terukur.
- Panel informasi berupa bottom sheet yang dapat diperluas.
- Tombol 2D/3D mudah dijangkau.
- Bila WebGL/perangkat tidak memadai, otomatis tampilkan peta 2D.

Isi peta 3D:

- Terrain dari SRTM/terrain-RGB.
- Hillshade dan kontur bila tersedia.
- Penanda kawah atau puncak.
- Titik awal jalur dan garis jalur kurasi.
- Lapisan KRB hanya bila datanya tersedia; grid sampel harus berlabel **perkiraan**, atau WMS bila telah diizinkan.
- Tidak menggambar radius larangan hasil penguraian teks rekomendasi.
- Cincin jarak netral hanya opsional, mati secara default, dan berlabel “cincin jarak, bukan zona resmi”.

Isi panel:

1. Status resmi MAGMA: level, label, tanggal berlaku.
2. Laporan aktivitas terbaru (VAR).
3. Letusan terakhir (VEN).
4. VONA terbaru.
5. Teks rekomendasi resmi secara utuh.
6. Ringkasan cuaca pada panel terpisah, dengan label analisis dan sumber.
7. `SourceFooter` lengkap pada layar yang sama.

Label tetap pada visualisasi: **“Visualisasi medan, bukan penilaian medan”.**

Eksagerasi vertikal harus 1,0. Tidak boleh ada skor atau label keselamatan di peta 3D.

### 4.3 Rencana Pendakian

**Tujuan:** membantu pendaki memeriksa informasi jalur dan menyiapkan rencana, bukan memberi izin keselamatan.

Input utama:

- Gunung (terisi dari detail gunung).
- Jalur.
- Tanggal dan waktu rencana.
- Jumlah pendaki.
- Waktu target turun.
- Kontak tepercaya bila diperlukan oleh alur rencana.

Konten setelah jalur dipilih:

- Peta jalur 2D.
- Jarak dan elevasi.
- Profil jalur per pos.
- Cuaca per jam pada basecamp, titik tengah, dan puncak.
- Kelas kondisi cuaca dengan sumber dan waktu pembaruan.
- Paparan KRB dan zona lain per segmen/pos, ditampilkan terpisah dari cuaca.
- Checklist perlengkapan.
- Kartu paket offline dengan ukuran, versi, dan waktu snapshot.
- Ringkasan gerbang keputusan sesuai aturan backend.

Aturan tampilan:

- Status resmi dan rekomendasi tetap terlihat sebagai blok tersendiri.
- Jangan menggabungkan cuaca dan paparan KRB menjadi satu skor.
- Bila gerbang tertutup atau data resmi kedaluwarsa, tampilkan alasan dan instruksi yang sesuai dari backend.
- Saran jam mulai hanya ditampilkan bila gerbang mengizinkan.
- Jangan memakai tombol atau label “Aman”, “Siap berangkat”, atau istilah sejenis.

### 4.4 Perbandingan jalur

Tampilkan dua atau lebih jalur berdampingan dengan metrik yang dapat dibandingkan:

- Jarak.
- Total tanjakan/elevasi.
- Estimasi waktu.
- Paparan KRB per tingkat.
- Paparan zona gerakan tanah bila tersedia.
- Fasilitas/POI.
- Jarak ke titik evakuasi bila data tersedia dan tervalidasi.

Tidak ada skor tunggal, ranking keselamatan, atau label “jalur terbaik/teraman”. Sumber, tanggal verifikasi, dan status validasi jalur harus terlihat.

### 4.5 Peringatan

- Daftar notifikasi dari CAP (VEN dan VONA).
- Filter gunung yang diikuti.
- Penanda jenis peringatan dan waktu terbit/kedaluwarsa.
- Detail notifikasi menampilkan isi sumber dan tautan/identitas notis bila tersedia.
- Informasi MAGMA dilengkapi `SourceFooter`.
- Status notifikasi tidak boleh disamakan dengan status keseluruhan gunung.

### 4.6 Paket Offline

Komponen `OfflinePackageCard` menampilkan:

- Nama gunung.
- Versi paket.
- Ukuran unduhan.
- Waktu pembuatan paket.
- Isi paket secara ringkas.
- Tombol unduh, jeda/batal bila didukung, dan hapus paket.
- Progres unduhan.
- Status penyimpanan perangkat.

Sebelum mulai, tampilkan ukuran paket dan minta tindakan pengguna. Setelah unduh, sediakan tombol **“Cek kesiapan offline”**.

Pemeriksaan kesiapan menampilkan hasil per item:

- Tile tersedia untuk koridor jalur.
- Paket data lengkap dan versinya sesuai.
- Umur snapshot status resmi.
- Izin lokasi.
- Penyimpanan persisten.

Hasil harus jujur: item yang gagal tetap ditampilkan sebagai gagal, bukan disembunyikan di balik status sukses keseluruhan.

### 4.7 Mode Pendakian

**Prioritas desain: ponsel lebih dulu, layar gelap minimalis, hemat daya.**

Elemen:

- Peta jalur 2D topografi yang dapat digunakan offline.
- Posisi GPS dan akurasi/lokasi terakhir.
- Jejak pendakian.
- Penanda checkpoint, pos, dan POI.
- Peringatan geofence.
- Tombol check-in.
- Tombol SOS yang jelas dan mudah dijangkau.
- Indikator online/offline, baterai, dan status antrean sinkronisasi.
- Wake Lock saat pelacakan aktif bila didukung browser.

Perilaku:

- Jangan memuat kode atau layer 3D pada mode ini.
- Jejak hanya direkam saat aplikasi terbuka. Jika GPS terhenti, tampilkan celah; jangan menghubungkan dua titik dengan garis lurus.
- Peringatan geofence dilabeli sebagai perkiraan.
- Event check-in dan SOS disimpan ke antrean lokal dengan ID unik, kemudian dikirim saat koneksi tersedia.
- Banner offline harus menyebut waktu pembaruan snapshot dan bahwa kondisi dapat berubah.
- Jangan menjanjikan pelacakan latar belakang yang tidak didukung browser.

Status SOS yang boleh ditampilkan:

- “Belum terkirim”.
- “Terkirim ke server”.
- “Diteruskan ke [kontak]” hanya setelah ada konfirmasi yang sesuai.

Sediakan aksi berbagi pesan koordinat melalui SMS/WhatsApp. Layar SOS juga menampilkan nomor darurat dan kontak pengelola dari paket offline.

### 4.8 Dashboard Pengelola

Halaman dilindungi autentikasi.

Widget/area:

- Peta gunung yang dikelola dan status resmi.
- Sesi pendakian aktif.
- Posisi terakhir pendaki beserta waktu penerimaan/rekam.
- Daftar rencana overdue.
- Daftar SOS beserta status pengiriman.
- Pengelolaan jalur dan POI.
- Status validasi jalur/titik.

Jangan menampilkan posisi terakhir seolah-olah posisi real-time. Cantumkan waktu posisi diketahui. Aksi perubahan data harus memiliki validasi dan konfirmasi.

### 4.9 Halaman Sumber dan Bantuan

Halaman sumber menampilkan nilai mentah MAGMA yang relevan berdampingan dengan representasi KALDERA, termasuk level, tanggal berlaku, dan noticenumber bila tersedia. Halaman bantuan menjelaskan:

- KALDERA bukan kanal peringatan resmi PVMBG.
- Status resmi berasal dari MAGMA Indonesia, PVMBG.
- Arti data kedaluwarsa dan snapshot.
- Perbedaan status resmi dengan analisis KALDERA.
- Keterbatasan GPS, offline, dan notifikasi.

## 5. Sistem desain dan aturan istilah

### 5.1 Komponen visual wajib

| Komponen | Tanggung jawab |
|---|---|
| `SourceFooter` | Sumber, waktu terbit/pembaruan, dan disclaimer |
| `StaleBanner` | Memberi tahu data telah melewati ambang kesegaran |
| `OfflineBadge` | Menunjukkan kondisi offline |
| `DemoModeBanner` | Banner permanen “Mode demo, data bukan terkini” |
| `VolcanoMarker` | Penanda gunung dengan warna sesuai level resmi |
| `VolcanoHoverCard` | Ringkasan gunung pada hover/ketuk |
| `MountainStatusPanel` | Status resmi dan laporan gunung |
| `WeatherHourStrip` | Kondisi cuaca per jam |
| `TrailProfileChart` | Profil elevasi jalur dan pos |
| `GearChecklist` | Checklist perlengkapan |
| `OfflinePackageCard` | Informasi dan kontrol paket offline |
| `MountainOverview3D` | Visualisasi terrain 3D pada detail gunung |
| `TrailMap2D` | Peta jalur 2D untuk rencana dan mode pendakian |

### 5.2 Istilah yang harus dihindari/diganti

| Jangan gunakan | Gunakan |
|---|---|
| “Risiko Tinggi” tanpa konteks | “Cuaca: kurang mendukung” atau “Risiko hipotermia: tinggi”, dengan label “Analisis KALDERA” |
| “Siap” sebagai status pendaki/jalur | “Paket offline siap” atau “Checklist 3 dari 5” |
| “Aman” / “jalur aman” | “Tidak ada pembatasan pada data terakhir” hanya jika sesuai sumber; atau tampilkan kondisi spesifik tanpa klaim aman |
| Skor risiko gabungan | Dua informasi terpisah: kondisi cuaca dan paparan KRB |
| “Real-time” untuk posisi lama | “Posisi terakhir diketahui [waktu]” |
| “Bantuan sedang menuju” tanpa konfirmasi | Status pengiriman SOS yang benar-benar diketahui |

### 5.3 Aturan atribusi dan status

- Setiap kartu yang memuat data MAGMA menyertakan sumber dan waktu.
- Footer informasi kebencanaan memuat keterangan bahwa aplikasi bukan kanal peringatan resmi PVMBG.
- Data BMKG diberi atribusi “Sumber: BMKG”.
- Data Open-Meteo diberi atribusi “Weather data by Open-Meteo.com” beserta tautan.
- Peta OSM memuat “© OpenStreetMap contributors”.
- Data contoh/snapshot selalu memiliki penanda mode demo dan waktu snapshot.
- Jangan menggunakan logo PVMBG, Badan Geologi, atau ESDM yang dapat memberi kesan aplikasi resmi.

## 6. State dan kontrak data frontend

Frontend membaca data dari API KALDERA, bukan langsung dari MAGMA.

Setiap respons kebencanaan perlu diperlakukan dengan metadata berikut (sesuai kontrak backend):

```ts
type SourceMetadata = {
  source: string;
  source_time: string | null;
  fetched_at: string;
  stale: boolean;
};
```

Contoh model tampilan ringkas:

```ts
type VolcanoSummary = {
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  elevation_m?: number | null;
  ga_status: string;
  status_label: string;
  level_since: string | null;
  trail_count: number;
} & SourceMetadata;

type TrailSummary = {
  id: string;
  name: string;
  distance_km: number | null;
  elevation_gain_m: number | null;
  estimated_duration_min: number | null;
  validation_status: "verified" | "curated_unverified" | "unknown";
};

type WeatherHour = {
  time: string;
  point_label: "basecamp" | "midpoint" | "summit";
  condition_class: "mendukung" | "perlu_waspada" | "kurang_mendukung";
  source: "BMKG" | "Open-Meteo";
  fetched_at: string;
};
```

Catatan:

- Tipe di atas adalah model UI awal, bukan klaim bahwa seluruh nama field telah cocok dengan respons aktual. Sesuaikan adapter setelah contoh respons backend tersedia.
- Simpan nilai status MAGMA asli. Jangan melakukan mapping level ke status buatan.
- Backend menjadi otoritas untuk hasil gerbang keputusan. Frontend hanya menampilkan hasil dan alasan.
- Jangan menanam kredensial MAGMA, token, atau secret apa pun di bundle frontend.

### 6.1 Endpoint KALDERA yang digunakan

| Endpoint | Penggunaan UI |
|---|---|
| `GET /api/volcanoes` | Beranda dan marker |
| `GET /api/volcanoes/{code}` | Detail gunung |
| `GET /api/alerts` | Peringatan |
| `GET /api/trails?mountain=` | Daftar jalur |
| `GET /api/trails/{id}` | Detail jalur dan paparan |
| `GET /api/trails/{id}/conditions?start=` | Cuaca dan hasil gerbang |
| `GET /api/compare?trails=a,b` | Perbandingan jalur |
| `GET /api/source` | Halaman pencocokan data sumber |
| `GET /api/offline/{mountain}/manifest` | Daftar aset paket offline |
| `POST /api/plans` | Membuat rencana pendakian |
| `POST /api/plans/{token}/checkin` | Check-in |
| `POST /api/plans/{token}/close` | Menutup rencana |
| `POST /api/sos` | Mengirim SOS |
| `/api/auth/login`, `/api/manager/...` | Dashboard pengelola |

## 7. Struktur direktori frontend

```text
frontend/
├── public/
│   ├── manifest.webmanifest
│   ├── icons/
│   └── offline.html
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── router.tsx
│   │   └── providers/
│   ├── pages/
│   │   ├── HomePage.tsx
│   │   ├── VolcanoDetailPage.tsx
│   │   ├── AlertsPage.tsx
│   │   ├── PlanPage.tsx
│   │   ├── CompareTrailsPage.tsx
│   │   ├── OfflinePackagesPage.tsx
│   │   ├── HikingModePage.tsx
│   │   ├── SourcePage.tsx
│   │   ├── HelpPage.tsx
│   │   └── manager/
│   │       ├── LoginPage.tsx
│   │       └── DashboardPage.tsx
│   ├── components/
│   │   ├── ui/                 # komponen shadcn/ui: button, trail-card, dll.
│   │   ├── layout/
│   │   ├── map/
│   │   ├── volcano/            # VolcanoMarker, VolcanoHoverCard, MountainStatusPanel
│   │   ├── weather/
│   │   ├── trails/
│   │   ├── offline/
│   │   ├── hiking/
│   │   ├── alerts/
│   │   └── shared/
│   ├── features/
│   │   ├── volcanoes/
│   │   ├── plans/
│   │   ├── alerts/
│   │   ├── manager/
│   │   └── sos/
│   ├── services/
│   │   ├── api.ts
│   │   ├── volcanoes.ts
│   │   ├── trails.ts
│   │   ├── weather.ts
│   │   └── plans.ts
│   ├── maps/
│   │   ├── overview-map.ts
│   │   ├── trail-map.ts
│   │   ├── terrain-3d.ts
│   │   └── styles/
│   ├── offline/
│   │   ├── service-worker.ts
│   │   ├── package-manager.ts
│   │   ├── storage.ts
│   │   └── event-queue.ts
│   ├── hooks/
│   ├── types/
│   ├── utils/
│   └── styles/
└── tests/
    ├── components/
    ├── pages/
    └── e2e/
```

## 8. Perilaku responsif

### Desktop

- Peta beranda menjadi area utama dengan kartu ringkas saat hover.
- Detail gunung menggunakan peta dan panel status berdampingan.
- Tabel perbandingan jalur menggunakan kolom berdampingan.
- Dashboard pengelola mengutamakan peta dan tabel operasional.

### Ponsel

- Navigasi bawah untuk area pendaki.
- Hover diganti dengan ketuk.
- Kartu ringkas peta tampil sebagai bottom sheet.
- Panel detail dapat digeser/diperluas.
- Tombol interaktif minimal 44 × 44 px.
- Form dibuat satu kolom dan mudah digunakan dengan satu tangan.
- Mode Pendakian menggunakan layar gelap, tombol besar, dan informasi penting yang tidak tersembunyi.

## 9. State UI yang harus dirancang

Setiap halaman utama minimal menangani state berikut:

- Loading/skeleton.
- Data berhasil dimuat.
- Data kosong.
- Gagal memuat dan aksi coba lagi.
- Offline dengan cache tersedia.
- Offline tanpa cache.
- Data stale/kedaluwarsa.
- Mode demo/snapshot.
- Izin lokasi belum diberikan/ditolak/tidak tersedia.
- Perangkat tidak mendukung WebGL atau fitur browser tertentu.

Jangan hanya mengandalkan warna untuk menyampaikan status; gunakan teks dan ikon pendamping.

## 10. Strategi peta dan performa

1. Peta beranda menggunakan MapLibre 2D dengan marker gunung.
2. Detail gunung memuat modul terrain 3D secara lazy-load setelah gunung dipilih.
3. Peta 3D menggunakan terrain-RGB hasil olahan SRTM yang di-host sendiri.
4. Tombol 2D/3D selalu tersedia pada detail gunung.
5. Jika offline atau WebGL tidak memadai, fallback otomatis ke peta 2D.
6. Peta jalur menggunakan gaya topografi terang, kontur, hillshade, jalur, POI, legenda, skala, penunjuk utara, dan atribusi.
7. Mode Pendakian tidak mengimpor modul 3D.
8. Ukuran tile dan aset dipantau; hindari memuat seluruh data gunung sekaligus.
9. Glyph, sprite, style, dan tile yang diperlukan harus tersedia dari server sendiri dan masuk paket offline sesuai kebutuhan.

## 11. Keamanan dan privasi sisi frontend

- Tidak menyimpan Secret Key atau token MAGMA.
- Jangan memasukkan secret ke source map atau variabel `VITE_*`.
- Rute pengelola harus memeriksa sesi autentikasi; backend tetap memvalidasi otorisasi.
- Data kontak tepercaya hanya ditampilkan pada bagian yang diperlukan.
- Token rencana diperlakukan sebagai rahasia: jangan dicetak ke log, analytics, atau URL publik yang tidak diperlukan.
- Batasi ukuran dan tipe berkas jika kelak ada fitur unggah.
- Jangan menganggap validasi frontend menggantikan validasi backend.

## 12. Prioritas implementasi frontend

Urutan ini diselaraskan dengan prioritas fitur dan jadwal empat hari pada `Plan.md`. Fitur P1 3D tidak boleh menghambat penyelesaian alur P0.

### P0 — wajib

1. Fondasi React/Vite/TypeScript, routing, layout responsif.
2. Beranda peta Indonesia dan marker gunung.
3. Kartu ringkas gunung untuk hover/ketuk.
4. Detail gunung versi 2D terlebih dahulu, panel status resmi, VAR/VEN/VONA, rekomendasi, dan atribusi.
5. Daftar jalur, detail jalur, peta 2D, paparan dan perbandingan jalur.
6. Tampilan cuaca per jam dan hasil gerbang keputusan.
7. Halaman peringatan dan halaman sumber.
8. Form rencana pendakian, checklist, dan kartu paket offline.
9. PWA shell, unduh paket, cek kesiapan offline.
10. Mode Pendakian 2D, GPS saat aplikasi terbuka, antrean check-in/SOS.
11. Dashboard pengelola minimum.
12. Seluruh state loading, error, stale, offline, dan demo.

### P1 — setelah P0 stabil

1. Tampilan terrain 3D di detail gunung.
2. Lapisan tambahan gempa/gerakan tanah dan visual bila API tersedia.
3. Penyempurnaan animasi kamera dan transisi 2D/3D.
4. Penyempurnaan grafik dan visualisasi tambahan.

Jika waktu tidak cukup, pertahankan fallback detail gunung 2D dan dokumentasikan 3D sebagai belum selesai. Jangan mengorbankan atribusi, status stale, atau alur offline demi efek visual.

## 13. Kriteria penerimaan frontend

### Beranda dan detail gunung

- [ ] Semua marker berasal dari data gunung backend.
- [ ] Warna marker konsisten dengan level resmi.
- [ ] Hover desktop dan ketuk ponsel membuka kartu ringkas.
- [ ] Kursor dapat berpindah dari marker ke kartu tanpa kartu menghilang/flicker.
- [ ] Kartu preview menggunakan animasi ringan, tetap berada di viewport, dan menghormati reduced-motion.
- [ ] Isi kartu hover menampilkan sumber/waktu; status resmi terpisah dari analisis cuaca.
- [ ] Gunung tanpa jalur menampilkan “Belum ada data jalur”.
- [ ] Detail menampilkan status, tanggal berlaku, laporan, dan rekomendasi sesuai sumber.
- [ ] `SourceFooter` dan waktu data terlihat.
- [ ] Mode snapshot/demo memiliki banner permanen.

### Peta 3D

- [ ] Hanya dimuat di detail/ringkasan gunung.
- [ ] Eksagerasi vertikal 1,0.
- [ ] Ada label “Visualisasi medan, bukan penilaian medan”.
- [ ] Tidak ada skor keselamatan atau radius larangan hasil interpretasi teks.
- [ ] Tombol 2D/3D tersedia.
- [ ] Fallback 2D berjalan saat offline/WebGL tidak memadai.
- [ ] Mode Pendakian tidak memuat modul 3D.

### Rencana dan jalur

- [ ] Profil jalur per pos tampil.
- [ ] Cuaca dan paparan KRB ditampilkan sebagai informasi terpisah.
- [ ] Tidak ada skor gabungan.
- [ ] Gerbang keputusan ditampilkan sesuai respons backend.
- [ ] Tidak ada label “aman” atau “siap berangkat”.

### Offline dan Mode Pendakian

- [ ] Progres unduhan paket terlihat.
- [ ] Pemeriksaan kesiapan menampilkan setiap item yang berhasil/gagal.
- [ ] Peta jalur tetap tampil dalam mode pesawat setelah paket tersedia.
- [ ] Posisi GPS dan waktu pembaruannya terlihat.
- [ ] Celah jejak GPS tidak disambung.
- [ ] Check-in dan SOS masuk antrean lokal saat offline.
- [ ] Status pengiriman SOS tidak melebih-lebihkan keadaan.

### Responsif dan aksesibilitas

- [ ] Navigasi bawah tampil di ponsel.
- [ ] Hover memiliki alternatif ketuk.
- [ ] Target sentuh minimal 44 px.
- [ ] Teks status tidak dibedakan dengan warna saja.
- [ ] Layout diuji pada lebar ponsel dan desktop.
- [ ] Loading, error, empty, stale, offline, dan demo state diuji.

## 14. Skenario uji manual utama

1. Buka beranda dan pastikan marker serta level berasal dari API.
2. Hover/ketuk satu gunung dan periksa isi kartu ringkas.
3. Pilih gunung tanpa jalur dan pastikan pesan yang benar muncul.
4. Buka detail gunung; cocokkan level dan rekomendasi dengan halaman sumber.
5. Simulasikan data stale dan pastikan banner muncul.
6. Buka rencana, pilih jalur, dan pastikan cuaca tidak mengubah status resmi.
7. Bandingkan dua jalur; pastikan tidak ada skor tunggal.
8. Unduh paket, jalankan pemeriksaan kesiapan, lalu aktifkan mode pesawat.
9. Buka Mode Pendakian dan pastikan peta 2D serta data paket tetap tersedia.
10. Simulasikan check-in/SOS offline dan pastikan status “Belum terkirim”.
11. Pulihkan koneksi dan pastikan antrean tersinkron tanpa duplikasi.
12. Uji detail gunung pada perangkat tanpa WebGL memadai dan pastikan fallback 2D.
13. Uji dashboard pengelola tanpa login dan pastikan akses ditolak.

## 15. Catatan keputusan yang perlu dikonfirmasi

- Gaya final terrain 3D: terrain MapLibre sebagai pilihan utama; diorama Three.js hanya jika waktu memungkinkan.
- Ketersediaan dan izin penggunaan WMS/layer KRB. Jika belum dikonfirmasi, jangan mengandalkannya untuk rilis.
- Detail data jalur, POI, dan titik evakuasi harus menunjukkan sumber serta status validasinya.
- Perilaku Web Push hanya ditambahkan bila telah disetujui; fallback notifikasi dalam aplikasi/email tetap menjadi pilihan dasar.
- Semua nilai field frontend perlu dicocokkan dengan respons API aktual sebelum integrasi final.

---

**Acuan utama:** `Plan.md`, khususnya Bagian 10.8 (alur layar, dua gaya peta, isi peta jalur, tampilan 3D, aturan istilah, komponen antarmuka, dan responsif). Detail fitur, endpoint, PWA, keselamatan, serta prioritas di bagian lain `Plan.md` digunakan hanya untuk melengkapi kebutuhan implementasi frontend.


## 16. Panduan integrasi komponen TrailCard

Komponen `TrailCard` yang diberikan menjadi acuan styling untuk kartu preview, tetapi tidak cocok dipakai apa adanya sebagai kartu marker gunung karena kontrak props-nya berorientasi pada jalur pendakian. Buat dua komponen terpisah bila keduanya dibutuhkan:

- `TrailCard` di `src/components/ui/trail-card.tsx`: kartu untuk menampilkan sebuah jalur (jarak, elevasi, durasi, tingkat kesulitan).
- `VolcanoHoverCard` di `src/components/volcano/volcano-hover-card.tsx`: kartu preview gunung yang muncul saat marker di-hover.

Jangan memasang `whileHover` hanya pada elemen kartu untuk mengendalikan visibilitas kartu; visibilitas harus dikendalikan oleh state hover/focus pada gabungan marker dan kartu. Gunakan `AnimatePresence` untuk animasi mount/unmount bila diperlukan. Hindari tombol yang hanya muncul saat hover tanpa alternatif keyboard/focus.

Jika proyek belum memiliki shadcn/ui, jalankan `npx shadcn@latest init`, lalu `npx shadcn@latest add button`. Periksa `components.json` untuk memastikan `aliases.ui` menunjuk ke `@/components/ui`, `aliases.utils` ke `@/lib/utils`, serta alias TypeScript/Vite konsisten. Jika struktur proyek memakai `src/`, path aktual yang disarankan adalah `src/components/ui/`; jangan membuat folder `components/ui` kedua di root karena akan menghasilkan dua lokasi komponen yang membingungkan.

## 17. Referensi visual awal — KALDERA Base Design

Gambar referensi yang diberikan pengguna (`KALDERA — Web Dashboard / Web Beranda / Hover Merbabu`) ditetapkan sebagai **baseline visual awal**, bukan spesifikasi final atau sumber data. Gunakan arah visualnya untuk menyatukan halaman beranda peta dan dashboard perencanaan.

### 17.1 Arah visual

- **Peta beranda:** dark terrain bernuansa biru-hitam/navy, relief pulau/medan hijau kusam, label geografis redup, marker gunung yang jelas, dan kontrol peta vertikal di sisi kanan.
- **Header peta:** bar horizontal gelap di bagian atas berisi identitas KALDERA, navigasi/filter ringkas, pencarian gunung, notifikasi, akun, dan aksi utama. Pada lebar kecil, navigasi diringkas menjadi menu yang mudah disentuh.
- **Marker gunung:** gunakan simbol sederhana dengan kontras tinggi terhadap peta. Status level resmi boleh diwakili warna hanya jika warna dan legenda konsisten dengan sumber resmi; selalu sertakan label teks saat detail ditampilkan.
- **Kartu hover:** kartu terang (putih/off-white) mengambang di atas peta, sudut membulat, bayangan halus, border tipis, dan aksen oranye KALDERA. Kartu diposisikan dekat marker aktif dengan pointer/anchor visual yang menghubungkannya ke marker. Hindari menutupi marker yang sedang dipilih.
- **Dashboard perencanaan:** layout desktop dua area: sidebar gelap di kiri dan kanvas konten terang di kanan. Konten memakai grid kartu putih, jarak antarkartu konsisten, tipografi gelap, garis pemisah lembut, dan aksen oranye untuk aksi utama.
- **Grafik:** grafik cuaca dan profil elevasi menggunakan garis/area sederhana, label sumbu yang terbaca, tooltip, dan legenda. Warna tidak boleh menjadi satu-satunya pembeda kondisi.

### 17.2 Beranda peta — komposisi yang dituju

1. Peta menjadi kanvas utama dan mengambil hampir seluruh area layar.
2. Header berada di atas peta sebagai overlay; gunakan latar gelap semi-solid agar tetap terbaca.
3. Marker gunung tersebar sesuai koordinat dari API, bukan posisi ilustratif.
4. Kontrol zoom, orientasi, dan lokasi berada dalam satu kelompok di sisi kanan.
5. Legenda level resmi, waktu pembaruan, status koneksi, dan atribusi peta ditempatkan pada area yang terlihat tanpa mengganggu eksplorasi.
6. Pada mode demo, banner permanen “Mode demo, data bukan terkini” tetap terlihat.

### 17.3 Kartu preview Merbabu — perilaku dan konten

Kartu pada gambar referensi menjadi acuan komposisi: kartu putih di atas peta, nama gunung di bagian atas, dua blok informasi ringkas, baris metrik, pemisah, dan aksi di bagian bawah. Untuk implementasi, gunakan kontrak data `VolcanoSummary`; jangan mengisi angka contoh pada produksi.

Urutan konten yang disarankan:

- Nama gunung (misalnya Merbabu) dan lokasi administratif bila tersedia.
- **Blok status resmi:** level MAGMA apa adanya, tanggal berlaku, sumber MAGMA Indonesia/PVMBG, dan waktu data.
- **Blok analisis KALDERA:** kondisi cuaca atau indikator analisis spesifik dengan label “Analisis KALDERA” dan sumbernya. Jangan gunakan label generik “Risiko Tinggi” tanpa menjelaskan risiko apa yang dimaksud.
- Metrik ringkas yang benar-benar tersedia: jumlah jalur, ketinggian, dan ringkasan cuaca beserta titik acuannya. Jangan menampilkan durasi/jarak jalur jika kartu belum memilih jalur tertentu.
- Aksi utama “Lihat detail”. Aksi sekunder hanya ditambahkan jika alur produk membutuhkannya.
- Sumber dan waktu pembaruan. Karena ruang kartu terbatas, gunakan satu baris sumber ringkas dan pastikan footer/disclaimer tetap tersedia pada halaman peta.

Interaksi desktop:

- Pointer masuk ke marker: marker aktif dan kartu muncul dengan transisi opacity/translate/scale yang halus.
- Pointer dapat berpindah dari marker ke kartu tanpa membuat kartu tertutup. Gunakan satu hover boundary/state bersama untuk marker dan kartu, bukan event hover terpisah yang saling mematikan.
- Pointer keluar dari gabungan marker+kartu: kartu ditutup setelah jeda singkat agar perpindahan pointer tidak terasa rapuh.
- Kartu dapat dipertahankan terbuka saat diklik; tombol tutup disediakan.
- `focus` keyboard pada marker juga membuka kartu. `Escape` menutup kartu; semua aksi dapat dicapai tanpa hover.
- Gunakan Framer Motion untuk animasi masuk/keluar, tetapi hormati `prefers-reduced-motion`.

Interaksi ponsel:

- Tidak mengandalkan hover. Ketuk marker membuka kartu sebagai bottom sheet atau popover yang disesuaikan dengan ruang layar.
- Target sentuh minimal 44 × 44 px; tombol tutup dan “Lihat detail” mudah dijangkau.

### 17.4 Dashboard perencanaan — adaptasi referensi

Pertahankan struktur visual sidebar gelap + konten terang dari gambar, dengan komponen berikut:

- Header halaman: nama gunung, tanggal rencana, jalur terpilih, dan aksi yang relevan.
- Baris ringkasan: status resmi MAGMA, analisis cuaca KALDERA, dan status paket/checklist. Ketiganya harus terpisah secara visual dan semantik.
- Kartu analisis kondisi: tampilkan nilai, titik acuan, waktu prakiraan, sumber, dan penjelasan ringkas.
- Grafik prakiraan: tampilkan rentang waktu dan satuan; tooltip menyebut waktu serta titik acuan.
- Profil jalur per pos: elevasi dan paparan ditampilkan sebagai informasi yang berbeda; cuaca dan paparan KRB tidak digabung menjadi skor tunggal.
- Kolom/area samping: ringkasan pos, perbandingan jalur, checklist perlengkapan, dan paket offline.
- Disclaimer dan `SourceFooter` tetap terlihat pada halaman yang memuat informasi kebencanaan.

**Penyesuaian wajib terhadap gambar:** label “Siap” tidak boleh digunakan sebagai penilaian kesiapan pendaki atau izin berangkat. Ganti dengan status yang spesifik, misalnya “Paket offline siap” atau “Checklist 3 dari 5”. Label “Risiko Tinggi” harus menyebut konteks, misalnya “Risiko hipotermia: tinggi” atau “Cuaca: kurang mendukung”, disertai label analisis dan sumber. Status MAGMA “Level I - Normal” tetap ditampilkan sebagai status resmi yang terpisah.

### 17.5 Token visual awal

Nilai berikut adalah titik awal desain yang boleh disesuaikan saat implementasi, bukan ketentuan branding final:

| Token | Arah awal |
|---|---|
| Background peta | Navy sangat gelap / biru-hitam |
| Sidebar dan header peta | Charcoal/navy gelap |
| Permukaan dashboard | Putih atau off-white |
| Kartu | Putih, border netral tipis, radius sedang-besar |
| Aksen utama | Oranye KALDERA untuk CTA dan marker aktif |
| Teks utama | Charcoal gelap pada dashboard; putih/off-white pada header gelap |
| Teks sekunder | Abu-abu dengan kontras yang tetap terbaca |
| Elevasi visual | Shadow lembut, tidak berlebihan |
| Animasi | Singkat dan halus; nonaktif/diringankan saat reduced motion |

Jangan mengambil warna status resmi hanya dari screenshot. Warna level harus ditetapkan berdasarkan pemetaan sumber resmi dan diterapkan konsisten pada marker, legenda, kartu, dan detail.

### 17.6 Prioritas penerapan desain

1. Terapkan layout dan tema peta beranda terlebih dahulu.
2. Implementasikan marker dan `VolcanoHoverCard` beserta perilaku hover/focus/tap.
3. Terapkan dashboard perencanaan dengan sidebar, kartu, grafik, dan panel samping.
4. Uji keterbacaan pada resolusi desktop dan ponsel, termasuk kondisi peta ramai marker.
5. Validasi seluruh label status, sumber, waktu, dan disclaimer terhadap aturan pada Bagian 5 dan `Plan.md`.

Referensi visual ini tidak mengubah arsitektur teknis, kontrak API, aturan keselamatan, atau prioritas fitur yang telah ditetapkan pada bagian sebelumnya.
