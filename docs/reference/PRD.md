# PRD — KALDERA

**Status:** Draf awal untuk ditinjau  
**Tanggal:** 10 Desember 2026  
**Produk:** PWA pendakian gunung api berbasis data MAGMA

## 1. Ringkasan produk

KALDERA membantu pendaki merencanakan dan menjalani pendakian gunung api dengan menggabungkan status resmi MAGMA, informasi jalur, paparan bahaya, cuaca, dan dukungan saat offline. Pengalaman aktivitas pendaki dapat mengambil inspirasi dari aplikasi pencatat aktivitas seperti Strava. Tantangan berbasis lokasi, termasuk konsep “catch the flag”, masih berupa eksplorasi dan harus dirancang agar tidak mendorong perilaku berbahaya.

Produk ini bukan kanal peringatan resmi PVMBG dan tidak menyatakan gunung atau jalur “aman”. Status dan rekomendasi resmi selalu ditampilkan apa adanya, terpisah dari analisis KALDERA.

## 2. Masalah

Pendaki perlu mencari informasi gunung, jalur, bahaya, cuaca, dan kondisi lapangan dari beberapa tempat. Informasi dan peta juga mungkin tidak tersedia ketika sinyal hilang. KALDERA menyatukan informasi tersebut dan menyiapkan pengalaman pendakian yang tetap berguna secara offline, dengan sumber serta umur data yang jelas.

## 3. Pengguna dan kebutuhan

### Pengguna utama: pendaki

- Sebelum berangkat, ingin memeriksa status resmi, rekomendasi, jalur yang disarankan, paparan bahaya, dan cuaca.
- Ingin membandingkan pilihan jalur berdasarkan fakta yang terlihat, bukan satu skor keselamatan.
- Saat mendaki, ingin melihat jalur dari titik mulai/basecamp ke tujuan, checkpoint, dan informasi penting tanpa koneksi internet.
- Ingin melihat progres pendakian; rekaman jejak GPS pribadi adalah data aktivitas pengguna dan berbeda dari jalur rekomendasi yang disediakan aplikasi.
- Ingin menerima tantangan atau pencapaian tanpa didorong memasuki area berbahaya.

### Pengguna sekunder: pengelola jalur/gunung

Pengelola mungkin memerlukan gambaran rencana pendakian aktif, laporan terlambat, SOS, penutupan jalur, dan data jalur. Kebutuhan ini perlu divalidasi. Dashboard pengelola adalah antarmuka khusus untuk peran tersebut, bukan bagian utama aplikasi pendaki dan bukan dashboard analitik umum.

## 4. Cakupan geografis

- Cita-cita produk: dapat digunakan di seluruh Indonesia.
- Fokus implementasi dan kurasi awal: gunung serta jalur di Pulau Jawa.
- Daftar gunung dapat menampilkan cakupan MAGMA yang tersedia, tetapi detail jalur, paparan, dan paket offline hanya diklaim tersedia untuk lokasi yang datanya sudah dikurasi.
- Gunung dan jalur pilot pertama masih perlu dipilih tim.

## 5. Sasaran produk

1. Pendaki dapat menemukan dan memahami status serta rekomendasi resmi MAGMA untuk gunung yang dipilih.
2. Pendaki dapat menilai perbedaan jalur dari informasi paparan dan karakteristik yang transparan.
3. Pendaki dapat menyiapkan informasi penting untuk digunakan ketika offline.
4. Aktivitas dan tantangan menambah keterlibatan tanpa mengubah pandangan pengguna terhadap risiko atau pembatasan resmi.
5. Semua data kebencanaan dapat ditelusuri ke sumber dan waktunya.

## 6. Bukan sasaran

- Memprediksi erupsi atau mengubah/menafsirkan status aktivitas resmi.
- Menjamin keselamatan atau memberi label jalur “aman”.
- Mengarahkan pengguna ke kawah, zona terlarang, atau titik berbahaya demi menyelesaikan tantangan.
- Menyediakan pelacakan GPS latar belakang yang dijamin oleh browser.
- Meluncurkan jejaring sosial penuh, pesan grup, atau sistem peringkat global pada versi hackathon.
- Mengklaim semua jalur Indonesia telah dipetakan atau diverifikasi.

## 7. Alur utama pendaki

### A. Rencana sebelum berangkat

1. Pilih gunung.
2. Lihat status MAGMA, waktu pembaruan, laporan/rekomendasi resmi, dan disclaimer.
3. Lihat jalur yang tersedia dari titik mulai/basecamp ke tujuan. Bandingkan jarak, elevasi, checkpoint, fasilitas, paparan KRB, dan ketersediaan data.
4. Lihat cuaca per waktu dan lokasi jalur. Cuaca ditampilkan terpisah dari status resmi.
5. Unduh paket offline dan jalankan pemeriksaan kesiapan.
6. Sebelum memulai rencana pendakian, pengguna wajib mengundang satu kontak tepercaya dan mengisi waktu perkiraan turun. Kontak harus menerima undangan terlebih dahulu; rencana dapat disimpan sebagai draf, tetapi belum dapat dimulai sebelum persetujuan diterima. Melihat informasi gunung dan jalur tetap bisa dilakukan tanpa membuat rencana.

### B. Saat mendaki

1. Buka Mode Pendakian dengan peta, lokasi, jalur rekomendasi, checkpoint, dan informasi terakhir yang tersimpan.
2. Dengan izin lokasi, lihat posisi sendiri terhadap jalur rekomendasi. Aplikasi dapat memberi peringatan lokal jika posisi terukur menyimpang dari koridor jalur; kemampuan navigasi belokan demi belokan belum dijanjikan.
3. Opsional: check-in di checkpoint untuk mencatat progres dan waktu lewat. Check-in disimpan di perangkat saat offline, lalu dikirim ketika koneksi kembali.
4. Terima peringatan keterbatasan data, geofence, atau pembatasan jalur bila relevan.
5. Jika SOS digunakan dalam keadaan darurat, aplikasi menyatakan dengan jujur apakah laporan masih antre atau sudah diterima server.
6. Saat koneksi kembali, sinkronkan event yang tersimpan.

### C. Setelah pendakian

1. Tampilkan ringkasan aktivitas: durasi, jarak, elevasi, dan jejak yang benar-benar tercatat.
2. Beri pencapaian pribadi atau lencana untuk aktivitas yang selesai.
3. Jangan membuat peringkat berdasarkan kecepatan mencapai kawah atau kedekatan dengan zona bahaya.

## 8. Fitur dan prioritas

### P0 — inti MVP hackathon

- **Status gunung:** level, tanggal berlaku, laporan dan rekomendasi resmi dengan atribusi dan waktu.
- **Peta dan jalur:** jalur pilot dengan jarak, elevasi, fasilitas, paparan bahaya, serta sumber/tanggal kurasi.
- **Perbandingan jalur:** data berdampingan tanpa skor tunggal atau label aman.
- **Cuaca:** kondisi per jam dengan sumber dan atribusi; tidak mengubah status resmi.
- **Paket offline:** peta dan snapshot informasi penting dengan umur data terlihat.
- **Mode Pendakian dasar:** posisi saat aplikasi terbuka, rekaman jejak dengan celah yang jujur, check-in manual.
- **Rencana pendakian dan SOS dasar:** status pengiriman jelas; fitur hanya ditampilkan sebagai terkirim setelah server menerima.
- **Halaman sumber:** nilai MAGMA mentah yang relevan untuk pemeriksaan.

### P1 — setelah alur inti stabil

- Notifikasi CAP untuk gunung yang diikuti.
- Ringkasan aktivitas dan pencapaian pribadi bergaya aplikasi pelacak aktivitas.
- Tantangan lokasi pada checkpoint yang sudah disetujui/dikurasi pengelola, dengan validasi lokasi yang toleran terhadap ketidakakuratan GPS.
- Gempa dan gerakan tanah terbaru; visual gunung bila waktunya memungkinkan.
- Dashboard pengelola sederhana, hanya jika ada mitra/pengelola dan kebutuhan operasional tervalidasi.

### P2 — eksplorasi/roadmap

- Fitur sosial, berbagi aktivitas, dan grup pendaki.
- “Catch the flag” dengan bendera virtual pada checkpoint aman yang ditentukan sebelumnya. Tidak boleh menempatkan target di kawah atau zona terlarang, dan tantangan harus dinonaktifkan saat status/pembatasan resmi atau penutupan pengelola membuatnya tidak sesuai.
- Aplikasi native untuk pelacakan latar belakang.
- Model cuaca historis atau pasca-pengolahan hanya bila evaluasi menunjukkan manfaat.
- Web Push untuk kontak keselamatan, setelah fungsi inti pendaki stabil dan dependensi push/lisensinya disetujui. Ini fitur lanjutan, bukan syarat alur utama MVP.

### Kecocokan fitur dengan MAGMA Open API v2

Dokumentasi API mencatat 44 request. Endpoint MAGMA memberi data kebencanaan; ia tidak menyediakan sistem SOS atau data jalur pendakian KALDERA.

- **Status gunung:** daftar gunung dan level/tanggal berlaku melalui `volcano/list` serta `volcano/list/status-date`; laporan VAR per gunung; VEN/VONA terbaru.
- **Peringatan:** CAP feed dan detail VEN/VONA tersedia publik dalam XML (Atom/CAP), perlu diparse di backend.
- **Paparan/peta:** `my-location` mengembalikan bahaya yang memuat satu titik koordinat (point-in-polygon); WMS menyediakan layer peta sebagai gambar. Persentase paparan jalur harus dihitung KALDERA dengan titik sampel jalur, bukan dianggap sebagai nilai yang langsung diberikan MAGMA.
- **P1:** laporan gerakan tanah, gempa bumi/tsunami, visual gunung, serta helicorder/seismik.
- **Bukan dari MAGMA API:** jalur rekomendasi, cuaca, rencana pendakian, kontak keselamatan, check-in, dan SOS. Data jalur dikurasi KALDERA; cuaca memakai sumber eksternal yang telah disetujui.

Catatan integrasi: respons endpoint tidak seragam; waktu dan format paginasi berbeda. Batas terdokumentasi `/api/v2/**` adalah 60 request/menit dan 5.000/hari per `app_id`, login sukses satu kali/jam. Endpoint publik `my-location` memiliki batas terpisah 60 request/detik per IP. Semua panggilan tetap lewat backend KALDERA sesuai aturan kompetisi.

## 9. Aturan keselamatan dan integritas data

- Status dan tingkat aktivitas MAGMA diteruskan apa adanya; tidak ada prediksi atau pemetaan ulang.
- Rekomendasi MAGMA tampil utuh dan mudah ditemukan.
- Setiap tampilan informasi kebencanaan menyebut “MAGMA Indonesia, PVMBG”, waktu terbit/pembaruan, dan bahwa KALDERA bukan kanal peringatan resmi PVMBG.
- Data kedaluwarsa diberi tanda dan tidak disebut terkini.
- Peringatan menyimpang dari jalur adalah perkiraan berbasis posisi perangkat, bukan pemantauan keselamatan atau bukti bahwa pendaki tersesat. Akurasi lokasi dapat turun karena medan, tutupan pohon, perangkat, dan izin.
- Jika data resmi tidak tersedia/kedaluwarsa, ringkasan kondisi tidak dapat dinilai.
- Fitur tantangan tidak boleh mengalahkan pembatasan MAGMA atau penutupan pengelola.
- Tidak menggunakan logo yang memberi kesan KALDERA layanan resmi PVMBG/Badan Geologi/ESDM.
- Permintaan MAGMA hanya dari backend; rahasia tidak masuk ke klien.

## 10. Kriteria keberhasilan MVP

- Pengguna dapat menyelesaikan alur pilih gunung → baca status → bandingkan jalur → periksa cuaca → siapkan offline.
- Status dan rekomendasi yang tampil cocok dengan data MAGMA yang menjadi sumber.
- Semua informasi kebencanaan menampilkan sumber, waktu, dan disclaimer yang diwajibkan.
- Pengguna dapat membuka peta dan snapshot gunung pilot setelah masuk mode pesawat.
- Status SOS dan sinkronisasi tidak mengklaim pengiriman atau penerimaan yang belum dikonfirmasi.
- Tantangan tidak meminta pengguna mendekati kawah, zona larangan, atau bahaya.
- Demonstrasi dapat dijalankan dengan data langsung atau snapshot yang jelas diberi label waktu.

## 11. Struktur repositori dan komponen

Repositori implementasi mengikuti struktur kerja berikut. Dokumen PRD ini nantinya ditempatkan di `docs/PRD.md` pada repositori aplikasi.

```text
kaldera-magma-hack/
  .git/                         # dipertahankan untuk pengumpulan akhir
  .gitignore                    # rahasia dan artefak lokal dikecualikan
  .env.example                  # nama konfigurasi tanpa nilai rahasia
  LICENSE
  docs/
    PRD.md
    Plan.md
    LICENSES_AND_DEPS.md
    security_audit.txt
  data/curated/
    gunung-pilot.geojson        # data pilot yang dikurasi dan diberi sumber
  server/
    orchestrator/
      magma_auth.py
      scheduler_cache.py
      bundle_builder.py
      sync_dispatcher.py
    main.py
  client/                       # PWA, peta, penyimpanan dan antrean lokal
```

`server` adalah satu-satunya komponen yang berkomunikasi dengan MAGMA. `client` tidak menyimpan App ID, Secret Key, atau bearer token. Teknologi backend yang direncanakan adalah FastAPI dengan penyimpanan cache memori atau SQLite. Redis tidak menjadi bagian rancangan saat ini. Framework client masih dapat diputuskan saat implementasi.

### Persyaratan lisensi komponen

- Semua komponen yang menjadi bagian hasil akhir atau diperlukan saat runtime harus berbasis open source dan memiliki lisensi yang jelas. Ini berlaku untuk bahasa/runtime, framework, library, basis data, server, peta/notifikasi, dataset, dan layanan runtime.
- Komponen atau layanan dengan lisensi yang tidak jelas, atau tanpa alternatif open source yang dapat diintegrasikan, tidak digunakan tanpa persetujuan tertulis panitia.
- Sebelum pemilihan final, catat nama, versi, sumber, dan lisensi setiap komponen di `docs/LICENSES_AND_DEPS.md`. Verifikasi berkas lisensi versi yang benar-benar dipakai; jangan menyimpulkan lisensi hanya dari nama produk.
- Lingkungan hosting dan seluruh runtime yang dipakai untuk demo juga masuk pemeriksaan ini. Pilih susunan yang dapat dijalankan dengan komponen open source berlisensi jelas.
- Lisensi proyek KALDERA sendiri (misalnya MIT) tidak menggantikan kewajiban mematuhi lisensi tiap dependensi dan dataset.

## 12. Kebutuhan backend Safety & Data Orchestrator

### Autentikasi MAGMA

- Kredensial dibaca dari konfigurasi server dan tidak masuk ke Git atau client.
- Bearer token dikelola di sisi server dalam memori; gunakan penyimpanan tambahan hanya jika diperlukan dan lisensinya telah diverifikasi sesuai persyaratan kompetisi.
- Login dibatasi maksimal satu permintaan per jam untuk satu pasang kredensial.
- Satu lock mencegah login bersamaan. Token dipakai ulang; autentikasi dilakukan saat token tidak tersedia atau telah dinyatakan tidak berlaku, sambil tetap mematuhi batas satu kali per jam.

### Penjadwalan cache dan penanda stale

- Data gunung dan laporan resmi ditarik terjadwal; interval awal yang direncanakan 10–15 menit, dan tidak boleh kurang dari 3 detik.
- Respons cache mencatat `source_updated_at` dan `fetched_at`.
- Untuk status gunung, umur cache dihitung dari pengambilan terakhir yang berhasil (`fetched_at`). Jika tidak ada pembaruan berhasil selama 30 menit, data berstatus `STALE`. Kegagalan request adalah salah satu penyebab data melewati batas; penanda stale berdasarkan umur data, bukan hanya karena satu request gagal.
- `source_updated_at` tetap ditampilkan terpisah: ini waktu data diterbitkan/diperbarui oleh sumber, sedangkan `fetched_at` adalah waktu server KALDERA berhasil mengambilnya.
- Jika data status resmi stale atau tidak tersedia, backend mengembalikan `data_freshness = STALE` dan `condition_assessment = UNAVAILABLE`. Client menampilkan status terakhir beserta waktunya dan tidak menyebutnya sebagai kondisi terkini.
- Error upstream tidak boleh menghapus snapshot valid terakhir, tetapi umur snapshot harus tetap terlihat.

### Offline bundle

- `GET /api/v1/mountains/{id}/offline-bundle` mengembalikan paket terkompresi berisi data yang diperlukan untuk gunung pilot: snapshot MAGMA, jalur dan data kurasi, ringkasan paparan, POI/checkpoint, serta metadata versi dan waktu pengambilan.
- Client menyimpan bundle dan metadata di IndexedDB untuk pemakaian offline.
- Bundle menampilkan umur data dan versi paket. Peta atau data yang tidak tersedia/terverifikasi tidak boleh ditampilkan seolah lengkap.

### Sinkronisasi event, trek, dan SOS

- Jalur rekomendasi (rute dari basecamp ke tujuan) adalah data kurasi aplikasi, bukan rekaman perjalanan pengguna. Client mengunduh jalur rekomendasi bersama offline bundle.
- Client mengantrekan check-in dan SOS ketika offline. Rekaman jejak GPS pribadi disimpan lokal pada MVP; unggah atau berbagi trek merupakan keputusan lanjutan.
- Check-in adalah catatan progres sukarela, misalnya pengguna menekan “Saya tiba di Pos 2”. Check-in bukan bukti bahwa pengguna aman atau sistem memantau lokasinya terus-menerus.
- SOS adalah laporan darurat yang berisi waktu dan lokasi terakhir yang tersedia. Setelah backend KALDERA menyimpan event dan mengembalikan konfirmasi, UI boleh menyatakan “Terkirim ke server KALDERA” atau “Diterima server KALDERA”. Ini berarti KALDERA menerima laporan; bukan berarti kontak tepercaya atau tim penyelamat sudah menerima, dan bukan berarti bantuan sudah diberangkatkan. Jika perangkat offline, laporan antre sampai koneksi pulih; UI menyebut “Belum terkirim”.
- Rekomendasi alur SOS MVP: pengguna menekan tombol SOS, meninjau lokasi/waktu terakhir yang akan dibagikan, lalu mengirim. Event disimpan lokal terlebih dahulu dengan `event_uuid`. Jika online, client mengirim ke backend KALDERA; hanya respons sukses backend yang mengubah status menjadi “Diterima server KALDERA”. Jika gagal/timeout, status tetap “Belum terkirim” dan event dicoba ulang dengan backoff tanpa duplikasi. Beri opsi terpisah untuk membuka SMS/panggilan dengan pesan dan koordinat yang sudah disiapkan.
- Penerimaan backend bukan konfirmasi bahwa keluarga, pengelola, BPBD, atau tim penyelamat menerima laporan. Untuk MVP, jangan tampilkan “bantuan sedang menuju” dan jangan mengklaim dispatch penyelamatan. Integrasi dispatch hanya boleh dibuat setelah ada mitra penerima yang menyetujui alur, tanggung jawab, dan kanal pengiriman.
- Untuk menghindari pesan yang tidak dikenal, pendaki membagikan tautan undangan sendiri melalui kanal pilihannya. Halaman undangan menjelaskan KALDERA adalah aplikasi independen, siapa pendaki, gunung/tanggal rencana (jika sudah diisi), data yang akan dibagikan, dan kapan kontak mungkin diberi tahu. Kontak dapat menerima atau menolak.
- Saat menerima undangan, kontak memilih kanal notifikasi dari opsi yang benar-benar tersedia dan sudah memenuhi aturan open source/lisensi panitia. Jangan tampilkan pilihan kanal yang belum diintegrasikan atau belum lolos verifikasi lisensi.
- Sebelum rencana dimulai, kirim pesan uji melalui kanal pilihan kontak dan minta kontak mengonfirmasi bahwa pesan diterima. Jika uji gagal atau tidak dikonfirmasi, rencana tetap sebagai draf dan pengguna diberi tahu bahwa kontak belum siap menerima notifikasi.
- Undangan memakai token acak sekali pakai dengan masa berlaku dan dapat dicabut. Jangan menampilkan nomor/email kontak ke publik. Simpan data kontak seminimal mungkin dan hanya selama masih diperlukan untuk rencana aktif serta retensi yang ditetapkan.
- Semua rencana pendakian yang dimulai mewajibkan satu kontak tepercaya yang telah menerima undangan, persetujuan pendaki untuk membagikan data yang diperlukan, serta perkiraan waktu turun. Jika pengguna terlambat menutup rencana, sistem dapat menandai rencana untuk ditindaklanjuti.
- Notifikasi otomatis ke kontak harus memakai kanal yang disetujui panitia, jelas identitas pengirimnya, dan mengembalikan status pengiriman yang dapat diverifikasi. Kanal notifikasi spesifik ditetapkan setelah pemeriksaan lisensi dan uji end-to-end; undangan yang diterima sendiri tidak berarti kontak akan menerima notifikasi real-time.
- **Dasar riset kanal:** tinjauan sistematis peringatan mobile menemukan bukti perilaku penerima masih terbatas dan banyak studi berkualitas rendah; penerima sering mencari konfirmasi/validasi sebelum bertindak. Karena itu, siapkan kontak sebelum perjalanan, identitas KALDERA yang konsisten, dan isi alert yang menyebut siapa, gunung/lokasi, waktu, apa yang terjadi, serta apa yang diminta dari kontak. Riset belum menetapkan satu kanal terbaik untuk konteks pendaki KALDERA.
- Status delivery dipisahkan: `RECEIVED_BY_KALDERA` (server menyimpan laporan), `SUBMITTED_TO_CHANNEL` (kanal menerima permintaan pengiriman), `DELIVERED_TO_CONTACT` (kanal melaporkan pesan terkirim, bila didukung), dan `CONFIRMED_BY_CONTACT` (kontak membalas/menekan konfirmasi). Jangan menyamakan respons server KALDERA dengan pesan diterima atau dibaca keluarga.
- Isi notifikasi dibuat singkat dan konsisten: nama pendaki, gunung/rencana, waktu laporan, lokasi terakhir beserta waktu/akurasi bila tersedia, status yang benar (SOS atau terlambat), dan tindakan yang diminta dari kontak. Sertakan tautan HTTPS ke halaman status KALDERA yang menjelaskan identitas aplikasi; jangan meminta kata sandi atau pembayaran.
- Lokasi untuk geofence berasal dari layanan lokasi perangkat (biasanya GNSS/GPS dan/atau sumber lokasi lain yang disediakan OS). Penerimaan sinyal posisi satelit dapat bekerja tanpa internet, tetapi pengiriman posisi ke server/kontak tetap memerlukan jaringan komunikasi.
- Pada PWA, geofence dan pembaruan lokasi dijanjikan hanya ketika aplikasi aktif/terbuka dan izin lokasi tersedia. Tidak mengklaim pelacakan latar belakang atau deteksi penyimpangan secara terus-menerus.
- Komunikasi SOS melalui satelit tidak termasuk MVP: perlu perangkat, sistem operasi, negara, dan layanan operator yang mendukung. PWA KALDERA tidak dapat menganggap dirinya mampu mengirim SOS lewat satelit.
- Setiap event membawa `event_uuid` yang stabil agar pengiriman ulang tidak membuat duplikat.
- `POST /api/v1/sync/events` menerima antrean saat koneksi kembali. Server menyimpan waktu penerimaan `server_received_at` dan memproses event secara idempoten berdasarkan UUID.
- UI hanya mengubah status menjadi “Terkirim ke Server” setelah menerima konfirmasi sukses eksplisit (HTTP 200 dan hasil event yang dapat dikenali). Sebelum itu status tetap “Belum terkirim” atau “Menunggu koneksi”.
- Waktu dan koordinat dari client dibedakan dari waktu penerimaan server. Status “diteruskan ke kontak” hanya boleh tampil jika pengiriman ke kontak benar-benar dikonfirmasi.
- Unggahan dibatasi ukuran/jenisnya, divalidasi, dan dilindungi rate limit. Trek/GPX hanya diterima bila memang diperlukan dan mekanisme autentikasi serta retensinya sudah ditetapkan.

### Data kurasi

- `data/curated/gunung-pilot.geojson` dapat memuat jalur, poligon KRB, titik evakuasi, dan checkpoint untuk area pilot.
- Setiap fitur GeoJSON perlu memiliki sumber, status validasi, dan tanggal verifikasi. Data contoh harus ditandai sebagai contoh.
- Checkpoint tantangan hanya dapat memakai titik yang telah dikurasi dan tidak berada di kawah atau zona terlarang. Tantangan dapat dimatikan berdasarkan status resmi, penutupan pengelola, atau data pembatasan yang tersedia.

## 13. Asumsi dan keputusan terbuka

1. **Gunung pilot:** tentukan 1–2 gunung di Jawa dan jalur yang datanya dapat dikurasi dalam waktu hackathon.
2. **Tantangan:** ide “catch the flag” belum menjadi kebutuhan MVP. Perlu definisi checkpoint yang diizinkan dan cara menonaktifkan tantangan saat kondisi berubah.
3. **Sosial dan trek:** rekaman GPS disimpan lokal pada MVP; tentukan kemudian apakah pengguna perlu membagikan ringkasan/jejak aktivitas.
4. **Dashboard:** konfirmasi apakah ada pengelola nyata yang akan memakai fitur ini. Tanpa mitra dan kebutuhan jelas, cukup jadikan roadmap.
5. **Kanal notifikasi:** kontak menerima undangan, memilih kanal yang tersedia, lalu mengonfirmasi pesan uji sebelum rencana dimulai. Kandidat yang perlu dinilai:
   - Email dengan domain KALDERA dan mail server open source yang di-host sendiri (contoh Postfix). Mudah dipahami kontak dan tidak perlu memasang aplikasi tambahan, tetapi deliverability/spam harus diuji; relay eksternal atau penerimaan lewat penyedia email keluarga perlu dikonfirmasi ke panitia.
   - Web Push/PWA. Fitur lanjutan setelah MVP; kontak perlu mengizinkan notifikasi dan pengiriman dapat bergantung pada push service browser/platform, sehingga perlu pemeriksaan lisensi/persetujuan panitia.
   - Aplikasi notifikasi self-hosted (misalnya Gotify/ntfy). Backend dan klien tertentu open source, tetapi kontak harus memasang aplikasi; dukungan push iOS dapat memerlukan APNs/FCM atau relay eksternal.
   - Halaman guardian KALDERA. Komponennya dapat self-hosted, tetapi tanpa push/email hanya memberi informasi saat kontak membuka halaman, sehingga bukan notifikasi segera.

   **Prioritas sementara:** undangan dan persetujuan kontak masuk ke alur rencana pendakian; pengiriman notifikasi otomatis ditunda. Web Push dipertimbangkan paling akhir setelah fungsi inti stabil dan sesuai aturan panitia.
6. **Toleransi keterlambatan:** nilai awal 45 menit setelah waktu turun yang direncanakan. Isi pesan menyatakan KALDERA belum menerima tanda selesai dan pendaki mungkin sedang offline; ini bukan konfirmasi keadaan darurat. Tidak ada eskalasi otomatis ke penyelamat.
7. **Layanan cuaca eksternal:** gunakan hanya setelah ketentuan lisensi/izin yang diperlukan dikonfirmasi.
8. **Geofence:** tentukan ambang jarak dari jalur dan cara mengurangi peringatan keliru akibat akurasi GPS. Peringatan hanya bersifat bantuan navigasi.
9. **Cakupan Indonesia:** katalog nasional tidak berarti seluruh jalur nasional tersedia atau tervalidasi.
10. **Komponen open source:** semua komponen runtime dan pendukung wajib punya lisensi open source yang jelas; komponen yang tidak jelas dan tidak punya alternatif open source tidak boleh digunakan tanpa persetujuan tertulis panitia.

## 14. Dasar dokumen

PRD ini disusun dari `Plan.md`, jawaban awal tim, serta `Peraturan_MAGMA_API_Hack_2026.pdf` di folder proyek. Detail teknis endpoint, arsitektur, jadwal, dan daftar lisensi tetap dirujuk pada `Plan.md` dan dokumen resmi kompetisi.
