# KALDERA Web - Feature Checklist per Layar

Status: base design Beranda peta, detail rencana, dan 7 tab web sudah ada; sisanya backlog desain lanjutan.
Prioritas: P0 = inti alur, P1 = penting, P2 = pengembangan.

Guardrail yang berlaku di semua layar:

- Status resmi MAGMA/PVMBG selalu terpisah dari analisis KALDERA.
- Jangan memprediksi erupsi atau mengubah status resmi, KRB, ZKGT.
- Jangan memakai label kelas `Aman`.
- Disclaimer wajib tampil di layar yang menampilkan risiko:
  `Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status resmi PVMBG.`
- Warna risiko tidak boleh jadi satu-satunya pembeda; selalu ada kode/label teks.

## Frame Base Design (FigCraft)

- Beranda peta: `1428`; hover Merbabu: `1547`
- Gunung & Jalur: `4014`
- Rencana Pendakian: `4243`
- Paket Offline: `4403`
- Peringatan & Notifikasi: `4553`
- Sumber Data & Lisensi: `4697`
- Bantuan & Keselamatan: `4857`
- Pengelola Data: `4993`

ID berubah setiap regenerate; cek `figcraft-cli info` dan `design/DESIGN_NOTES.md`.

## 1. App Shell dan Navigasi - P0

- [x] Nav rail kiri mengambang: brand, Beranda, Gunung, Rencana, Offline.
- [x] Item aktif dengan ember bar dan ikon oranye.
- [x] Ikon keamanan, avatar, dan status di bawah rail.
- [x] Bar atas mengambang: search, chip cuaca, notifikasi, CTA Buat rencana.
- [ ] Rail collapsed untuk layar 1024-1180 px.
- [ ] Drawer + overlay untuk tablet/mobile.
- [ ] State menu aktif, hover, focus, dan collapsed.
- [ ] Badge notifikasi belum dibaca.
- [ ] Menu profil: akun, pengaturan, bantuan, keluar.
- [ ] Command palette `Ctrl K`: pencarian gunung, jalur, pos, rencana.

## 2. Beranda / Peta - P0 (base sudah ada)

### 2.1 Peta default

- [x] Peta full-bleed 1440 x 960, basemap Natural Earth 1:50m.
- [x] Nav rail kiri: brand, Beranda, Gunung, Rencana, Offline, keamanan, avatar.
- [x] Search + `Ctrl K`, chip cuaca, bell, CTA `Buat rencana`.
- [x] Filter wilayah: Semua, Jawa, Sumatra, Bali & NT, Sulawesi, Maluku & Papua.
- [x] Marker 6 gunung + label, legend, scale bar, hint hover.
- [x] Kontrol zoom/rotate/layer di kanan bawah.
- [x] Atribusi Natural Earth + Open-Meteo di kanan bawah.
- [ ] Posisi marker dari data API, bukan hardcode.
- [ ] Decluttering marker saat zoom out.
- [ ] State filter kosong dan loading peta.
- [ ] Legend bisa collapse di layar kecil.

### 2.2 Hover gunung + card popup

- [x] Marker terpilih diperbesar, kerucut 3D di atas marker, leader line ke card.
- [x] Card: nama, elevasi, jumlah jalur, status resmi MAGMA terpisah.
- [x] Blok analisis KALDERA: kode, label, wind chill, confidence.
- [x] Metrik jalur/pos/wind chill dan disclaimer.
- [x] CTA `Lihat gunung` + `Buat rencana`.
- [ ] Hover intent/delay dan keyboard focus agar card bisa diakses tanpa mouse.
- [ ] Card reposition otomatis di dekat tepi layar.
- [ ] Data card dari API, termasuk timestamp cuaca.
- [ ] State data cuaca gagal / model gagal.

### 2.3 Peta saat paket offline aktif

- [ ] Overlay area offline dan status sinkron.
- [ ] Marker menandai data stale bila `forecast_time` sudah lama.

## 3. Gunung & Jalur - P0 (base design ada)

### 3.1 Daftar gunung

- [ ] Search + filter provinsi, ketinggian, tingkat kesulitan.
- [ ] Kartu gunung: foto/ilustrasi, nama, elevasi, jumlah jalur.
- [ ] Badge status resmi MAGMA (read-only, sumber PVMBG).
- [ ] Label `Punya paket offline` dan `Belum diunduh`.
- [ ] State kosong, loading, dan error.

### 3.2 Detail gunung

- [ ] Hero gunung + ringkasan elevasi dan lokasi.
- [ ] Kartu status resmi MAGMA dengan timestamp dan tautan sumber.
- [ ] Daftar jalur dengan estimasi durasi dan kesulitan.
- [ ] Cuaca ringkas per elevasi.
- [ ] Disclaimer pemisahan domain.
- [ ] CTA `Buat rencana` dan `Unduh paket offline`.

### 3.3 Detail jalur

- [ ] Profil elevasi penuh dengan semua pos.
- [ ] Tabel pos: elevasi, estimasi waktu, fasilitas, sumber air.
- [ ] Peta jalur (opsional P1) + penanda pos.
- [ ] Ringkasan risiko hipotermia per segmen.
- [ ] Info vegetasi/terbuka dan batas vegetasi.
- [ ] CTA `Jadikan jalur rencana`.

## 4. Rencana Pendakian - P0 (base design ada)

### 4.1 Daftar rencana

- [ ] Tab `Akan datang`, `Selesai`, `Draf`.
- [ ] Kartu rencana: gunung, jalur, tanggal, jumlah pendaki, status risiko.
- [ ] Aksi cepat: lanjutkan, edit, hapus, unduh offline.
- [ ] Empty state dengan CTA buat rencana.

### 4.2 Wizard buat rencana

- [ ] Step 1 pilih gunung.
- [ ] Step 2 pilih jalur + lihat profil elevasi.
- [ ] Step 3 tanggal, jam mulai, jumlah pendaki.
- [ ] Step 4 preferensi: kecepatan, jam istirahat, buffer cuaca.
- [ ] Step 5 review: ringkasan, risiko awal, disclaimer.
- [ ] Progress indicator, tombol back/next, validasi inline.
- [ ] State error: jalur tutup, tanggal tidak valid, data cuaca gagal.

### 4.3 Detail rencana

- [x] Dashboard rencana (base design 1440 x 1394).
- [x] Header rencana dan metadata jalur.
- [x] Kartu status resmi MAGMA dan analisis KALDERA terpisah.
- [x] Kartu detail hipotermia + faktor pemicu + disclaimer.
- [x] Chart prakiraan 12 jam + band risiko per jam.
- [x] Profil elevasi + risiko per pos + batas vegetasi.
- [x] Kolom kanan: pos berikutnya, checklist, paket offline, pemisahan domain.
- [ ] Mode edit rencana.
- [ ] Share rencana ke pendaki lain.
- [ ] Hapus/arsipkan rencana dengan konfirmasi.
- [ ] Riwayat perubahan risiko.

## 5. Detail Pos / Checkpoint - P0

- [ ] Halaman atau modal detail pos.
- [ ] Header: nama pos, elevasi, estimasi tiba, status vegetasi.
- [ ] Kartu risiko: kode, label, confidence, wind chill efektif.
- [ ] Timeline risiko per jam sepanjang malam.
- [ ] Tabel cuaca: suhu, angin, hujan, kelembapan, wind chill.
- [ ] Faktor pemicu lengkap + rekomendasi lapisan pakaian.
- [ ] Panduan tindakan: kapan berhenti, kapan turun, gejala hipotermia.
- [ ] Disclaimer dan sumber cuaca.
- [ ] State forecast parsial dan data kedaluwarsa.

## 6. Paket Offline - P1 (base design ada)

- [ ] Daftar paket: gunung, jalur, ukuran, versi, waktu sinkron.
- [ ] Download flow: pilih paket, progress, pause/resume, sukses/gagal.
- [ ] Storage manager: total terpakai, hapus paket, peringatan kapasitas.
- [ ] Update tersedia: badge dan tombol perbarui.
- [ ] State offline total dan sinkronisasi tertunda.
- [ ] Konfirmasi hapus paket.

## 7. Riwayat - P1

- [ ] Daftar pendakian selesai.
- [ ] Filter gunung dan tahun.
- [ ] Kartu riwayat: tanggal, jalur, durasi, kondisi cuaca.
- [ ] Detail riwayat: timeline pos dan risiko saat itu.
- [ ] Statistik ringan: total pendakian, elevasi tertinggi.
- [ ] Empty state.

## 8. Search dan Notifikasi - P1 (notifikasi base design ada)

- [ ] Halaman hasil search dengan grup: gunung, jalur, pos, rencana.
- [ ] Highlight kata kunci dan riwayat pencarian.
- [ ] Empty state + saran kata kunci.
- [ ] Notification center: perubahan risiko, cuaca buruk, sync selesai.
- [ ] Tandai dibaca, hapus, filter.
- [ ] Preferensi notifikasi.

## 9. Profil, Pengaturan, Bantuan - P2 (bantuan base design ada)

- [ ] Profil pendaki dan kontak darurat.
- [ ] Pengaturan unit: metrik/imperial, format jam.
- [ ] Pengaturan notifikasi.
- [ ] Halaman bantuan dan panduan keselamatan.
- [ ] Halaman sumber data dan lisensi.
- [ ] Tentang KALDERA, versi aplikasi, disclaimer global.

## 10. State Sistem - P0

- [ ] Loading skeleton untuk semua kartu dan chart.
- [ ] Error jaringan, error Open-Meteo, timeout.
- [ ] Offline mode dan data stale.
- [ ] Empty state untuk rencana, riwayat, paket, search.
- [ ] Partial data: cuaca ada, model gagal, atau sebaliknya.
- [ ] Permission/izin lokasi dan notifikasi (jika dipakai).
- [ ] Toast, inline alert, dan banner.

## 11. Responsif - P0

- [ ] 1440 px: peta full-bleed + card popup; detail rencana 3 kolom.
- [ ] 1180 px: kolom kanan turun ke bawah konten utama.
- [ ] 768 px: sidebar drawer, kartu 2 kolom, chart full width.
- [ ] 390 px: satu kolom, chart horizontal scroll atau ringkas.
- [ ] Cek ulang wrapping teks dan ukuran tombol sentuh minimal 44 px.

## 12. Aksesibilitas - P0

- [ ] Urutan fokus dan focus ring yang jelas.
- [ ] Kontras teks minimal WCAG AA.
- [ ] Label ARIA untuk chart dan band risiko.
- [ ] Pola/ikon tambahan selain warna untuk level risiko.
- [ ] Dukungan reduced motion.
- [ ] Navigasi keyboard untuk search, modal, dan menu.

## 13. Kontrak Data yang Perlu Didesain - P0

- [ ] `official_magma`: status, level, timestamp, sumber, read-only.
- [ ] `supporting_weather`: suhu, angin, hujan, kelembapan, timestamp.
- [ ] `segment_hypothermia_risk`: checkpoint, waktu, kode, label,
  confidence, wind chill, faktor, sumber, disclaimer.
- [ ] `offline_bundle`: ukuran, versi, waktu sinkron, daftar jalur.
- [ ] Tampilkan usia data dan sumber di setiap konteks risiko.

## Urutan Pengerjaan yang Disarankan

1. Detail Pos dan state sistem (paling dekat dengan base design).
2. Gunung & Jalur (daftar, detail gunung, detail jalur).
3. Wizard rencana dan daftar rencana.
4. Paket offline dan riwayat.
5. Search, notifikasi, profil, lalu responsif penuh.
