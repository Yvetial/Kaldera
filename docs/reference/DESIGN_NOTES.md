# KALDERA Web - Base Design Notes

Status: base design only. Implementasi lanjutan diserahkan ke tim frontend.

## Artefak

- FigCraft: `C:\Users\Perry\Documents\ArtCraft\Agents\FigCraft\kaldera-hiker-dashboard.figcraft`
- Beranda peta (default): `KALDERA — Web Beranda · Peta (Base Design)` (1440 x 960), node `1428`
- Beranda peta (hover Merbabu): `KALDERA — Web Beranda · Hover Merbabu (Base Design)` (1440 x 960), node `1547`
- Detail rencana: `KALDERA — Web Dashboard · Opsi 2 (Base Design)` (1440 x 1394)
- Tab Gunung & Jalur: node `4014` (1440 x 960)
- Tab Rencana Pendakian: node `4243` (1440 x 960)
- Tab Paket Offline: node `4403` (1440 x 960)
- Tab Peringatan & Notifikasi: node `4553` (1440 x 960)
- Tab Sumber Data & Lisensi: node `4697` (1440 x 960)
- Tab Bantuan & Keselamatan: node `4857` (1440 x 960)
- Tab Pengelola Data: node `4993` (1440 x 960)
- Generator tab: `design/build_web_tabs.py`; script `design/web_tabs_script.json`, `design/delete_web_tabs.json`
- Preview tab 1x: `design/web-tab-{gunung,rencana,offline,peringatan,sumber,bantuan,pengelola}.png`
- Preview beranda 1x: `design/web-beranda-map-default.png`, `design/web-beranda-hover-merbabu.png`
- Preview beranda 2x: `design/web-beranda-map-default@2x.png`, `design/web-beranda-hover-merbabu@2x.png`
- Preview detail rencana: `design/web-dashboard-opsi2.png`, `design/web-dashboard-opsi2@2x.png`
- Generator basemap: `design/build_beranda_basemap.py` (Natural Earth 1:50m, public domain)
- Generator beranda: `design/build_web_home.py`; script `design/rebuild_home.json`
- Generator detail rencana: `design/build_web_base.py`; script `design/web_base_script.json`, `design/web_base_apply.json`

Regenerate:

```powershell
python -X utf8 design/build_beranda_basemap.py
python -X utf8 design/build_web_home.py
python -X utf8 design/build_web_base.py
python -X utf8 design/build_web_tabs.py
# lalu apply rebuild_home.json / web_base_apply.json dengan figcraft-cli run --in-place
```

Catatan: frame lama harus dihapus lewat `edit.delete` sebelum `node.create`.
ID frame berubah setiap regenerate, jadi sesuaikan ID di script apply.
Untuk tab web: hapus 7 frame lama lewat `edit.delete`, lalu jalankan
`figcraft-cli run design/web_tabs_script.json --in-place`. ID baru muncul di output.

## Beranda Peta

Frame beranda adalah peta full-bleed 1440 x 960 tanpa sidebar lebar. Navigasi
berada di rail kiri mengambang (20,20 84 x 500): brand, Beranda, Gunung,
Rencana, Offline, divider, ikon keamanan, avatar dan status. Item aktif memakai
ember bar vertikal dan ikon oranye. Ini menjawab kebutuhan "nav di samping",
bukan bar navigasi horizontal di atas peta.

Elemen mengambang lain:

- Search `120,20 360 x 52` dengan hint `Ctrl K`.
- Chip cuaca `1040,20 184 x 52`, bell `1236,20 44 x 52`, CTA `Buat rencana`.
- Filter wilayah di `y=100`, mulai `x=120` agar tidak menabrak rail.
- Legend `120,846 368 x 76`, scale bar `520,898`, hint hover di `600,856`.
- Kontrol zoom/rotate/layer di kanan bawah.

Interaksi hover: marker gunung diperbesar, muncul kerucut 3D di atas marker,
leader line ke card popup `556,276 384 x 360`. Card memuat status resmi MAGMA
dan analisis KALDERA sebagai dua blok terpisah, metrik jalur/pos/wind chill,
disclaimer, lalu CTA `Lihat gunung` dan `Buat rencana`.

Label samudra `SELAT MALAKA` diputar mengikuti arah selat agar tidak tertutup
rail kiri. Basemap memakai Natural Earth 1:50m; tidak ada tile proprietary.

## Design System

Palet:

- Ember `#E85D04` - aksi utama, analisis KALDERA, aksen aktif
- Basalt `#181A1F` - sidebar dan kartu pemisahan domain
- Basalt raised `#24262C` - nav aktif, kartu demo
- Ash `#F8F9FA` - kanvas
- Surface `#FFFFFF` - kartu
- Ink `#111827`, Muted `#6B7280`, Faint `#6E7681`
- Border `#E5E7EB`, divider `#EDEFF2`
- Alpine Pine `#2D6A4F` - status siap, risiko rendah, progres
- Amber `#B45309`, High `#C2410C`, Extreme `#991B1B` - eskalasi risiko
- Rain `#BFDBFE` - bar hujan pada chart

Tipografi: Plus Jakarta Sans (SIL OFL 1.1), weight 400/500/600/700/800.
Angka metrik memakai fitur tabular (`tnum`) agar tidak bergeser saat data berubah.

Radius: 10-12 px untuk kontrol, 18 px untuk kartu, 999 px untuk pill.
Grid: sidebar 252 px, konten 288-1404 px, gutter 24 px, kolom kanan 356 px.

## Peta Layout

1. Sidebar gelap: brand, navigasi, status data/demo, progres offline, bantuan.
2. Top bar: breadcrumb, search (Ctrl K), cuaca ringkas, notifikasi, avatar.
3. Plan header: eyebrow, judul rencana, metadata jalur, CTA offline + mulai rencana.
4. Tiga kartu status: status resmi MAGMA, analisis KALDERA, kesiapan offline.
5. Kartu detail hipotermia: wind chill besar, label risiko, confidence, tiga metrik
   (suhu teroreksi, angin, kelembapan), faktor pemicu, disclaimer.
6. Chart prakiraan 12 jam: garis suhu, bar hujan, tooltip 04:00, band risiko per jam.
7. Profil elevasi: 5 titik pantau, warna segmen per risiko, batas vegetasi 2.600 m.
8. Kolom kanan: pos berikutnya, checklist perlindungan dingin, paket offline,
   kartu pemisahan status gunung api vs analisis KALDERA.
9. Footer: disclaimer global dan label data contoh.

## Pemisahan Domain (wajib dipertahankan)

- Status resmi MAGMA/PVMBG berada di kartu sendiri, berlabel `STATUS RESMI MAGMA`
  dan `Diteruskan apa adanya dari PVMBG`.
- Analisis KALDERA berada di kartu terpisah, berlabel `ANALISIS KALDERA` dan
  `ANALISIS INTERNAL`.
- Kartu gelap di kolom kanan menegaskan: level aktivitas, KRB, dan ZKGT hanya
  bersumber dari MAGMA PVMBG.
- Tidak ada kelas risiko berlabel `Aman`. Label kelas: `Kewaspadaan Rendah`,
  `Kewaspadaan Sedang`, `Risiko Tinggi`, `Risiko Ekstrem`.
- Disclaimer persis, jangan diubah:
  `Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status resmi PVMBG.`

## Pemetaan ke Output ML

Setiap objek `segment_hypothermia_risk` dipetakan ke UI sebagai berikut:

- `checkpoint_name` -> judul `Pos berikutnya` dan subjudul kartu detail
- `forecast_time` -> label `prakiraan 04:00 WIB`
- `hypothermia_risk_code` -> pill `KODE 2` dan warna segmen
- `hypothermia_risk_label` -> teks `Risiko Tinggi`
- `confidence` -> `Keyakinan model 91%`
- `effective_wind_chill_c` -> angka besar `4,3°C` (wind chill efektif)
- `primary_factors` -> daftar `FAKTOR PEMICU UTAMA` (maksimal 3 di kartu)
- `weather_source` -> footer chart dan kartu pemisahan
- `disclaimer` -> bawah daftar faktor dan footer halaman

Data cuaca mentah yang ditampilkan: suhu teroreksi elevasi, kecepatan angin,
kelembapan. Hujan ditampilkan pada chart, bukan sebagai angka besar.

## Catatan Implementasi Frontend

- Pecah menjadi komponen: `AppShell`, `Sidebar`, `TopBar`, `PlanHeader`,
  `StatusCard`, `HypothermiaCard`, `ForecastChart`, `ElevationProfile`,
  `CheckpointCard`, `ChecklistCard`, `OfflineCard`, `DomainSeparationCard`.
- Token warna dan tipografi sebaiknya masuk theme (CSS variables atau Tailwind
  theme), bukan hardcode per komponen.
- Chart bisa memakai Recharts/Chart.js/SVG. Band risiko per jam adalah bar
  berwarna di bawah sumbu X, bukan area chart terpisah.
- Jangan mengandalkan warna saja: setiap segmen risiko tetap punya label teks
  atau tooltip dengan kode dan nama kelas.
- Format angka mengikuti lokal Indonesia: desimal koma, pemisah ribuan titik.
- Sumber data: `GET /api/v1/mountains/{id}/offline-bundle`, bagian
  `supporting_weather` dan `trails[].segment_hypothermia_risk`. Jangan membaca
  field status resmi dari model.
- Cache/offline: tampilkan `forecast_time` dan waktu sinkron agar pengguna tahu
  usia data saat mode offline.
- State yang belum didesain: loading, error cuaca, data kosong, responsif tablet
  dan mobile. Frame mobile lama masih ada di file FigCraft sebagai referensi.
- Breakpoint saran: 1440 default, 1180 (kolom kanan turun), 768 (sidebar jadi
  drawer, kartu satu kolom).

## Lisensi

- Plus Jakarta Sans: SIL Open Font License 1.1
- Open-Meteo: CC-BY 4.0 (atribusi tampil di UI)
- scikit-learn, numpy, pandas, joblib: BSD-3-Clause

Model hanya menilai stres dingin/hipotermia fisiologis. Model tidak memprediksi
erupsi dan tidak mengubah status MAGMA, KRB, atau ZKGT.
