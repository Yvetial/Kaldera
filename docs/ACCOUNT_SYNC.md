# Akun Pendaki dan Sinkronisasi Riwayat

Fitur ini menyimpan **riwayat pendakian** milik pendaki agar data yang direkam
saat offline tidak tertinggal di perangkat saja. Akun tidak memberi akses ke
data MAGMA, tidak mengubah status gunung, dan bukan kanal peringatan resmi.

## Model data

| Tabel | Isi |
| --- | --- |
| `hiker_account` | `email` unik, `password_hash` (werkzeug), `display_name`, `created_at` |
| `hike_record` | milik satu akun; jejak GPS (`track` JSON), `stats` JSON, tautan `plan_token`, `trail_id`, `started_at`, `ended_at` |

Kunci idempotensi unggahan adalah `(account_id, client_record_id)`. ID dibuat di
perangkat (`hikeRecordId()`), jadi mengunggah ulang catatan yang sama setelah
offline hanya memperbarui baris yang sudah ada — bukan menduplikasi.

## Endpoint

| Metode | Path | Keterangan |
| --- | --- | --- |
| `POST` | `/api/account/register` | `{email, password, display_name?}` → token 30 hari |
| `POST` | `/api/account/login` | `{email, password}` → token 30 hari |
| `GET` | `/api/account/me` | Profil akun pemilik token |
| `GET` | `/api/account/hikes` | 100 catatan terbaru milik akun |
| `POST` | `/api/account/hikes` | Upsert satu sesi (`201` baru, `200` perbarui) |
| `GET` | `/api/account/hikes/{id}` | Detail satu catatan |
| `DELETE` | `/api/account/hikes/{id}` | Hapus catatan milik sendiri |

Semua endpoint `/api/account/*` memakai `Authorization: Bearer <token>` dan
selalu `Cache-Control: no-store`. Token pendaki memakai salt berbeda dari token
pengelola (`kaldera-hiker-session` vs `kaldera-manager-session`), sehingga token
salah domain tidak lolos.

Batas: `track` maksimal 4.000 titik, `stats` berupa angka, dan seluruh badan
permintaan dibatasi 2 MB (`MAX_CONTENT_LENGTH`).

## Alur offline di frontend

1. Mode pendakian menyimpan jejak ke `localStorage` per token rencana.
2. Tombol **Simpan ke akun** membuat `HikeRecordInput` lalu memanggil
   `saveHikeToAccount()`.
3. Bila sedang online **dan** sudah masuk, catatan langsung diunggah. Bila tidak,
   catatan masuk tabel Dexie `hikeUploads` (basis data `kaldera-offline` v2).
4. Halaman **Akun** menampilkan jumlah catatan yang menunggu dan menyinkronkan
   otomatis saat jaringan kembali atau setelah pengguna masuk.

## Navigasi akun

| Perangkat | Masuk | Profil | Pengelola |
| --- | --- | --- | --- |
| Desktop | tombol akun di dasar bilah kiri → `/masuk` | tombol akun (inisial) → `/akun` | tombol "Masuk sebagai pengelola" di `/masuk` |
| Ponsel | menu tetes kiri atas → `/masuk` | tab **Akun** di navigasi bawah | menu tetes kiri atas → "Masuk pengelola" |

`/akun` dijaga: tamu tanpa token diarahkan ke `/masuk`. Tab **Sumber** tidak lagi
ada di navigasi bawah ponsel; tautannya tetap di menu tetes.

Nama gunung dan jalur dilengkapi server dari `trail_id` bila klien tidak
mengirimnya, sehingga catatan yang dibuat tanpa paket offline tetap terhitung di
ringkasan "Gunung yang sudah di-summit".

Rencana pendakian tetap memakai token anonim seperti sebelumnya; akun hanya
menautkan `plan_token` sebagai referensi, bukan menggantinya.
