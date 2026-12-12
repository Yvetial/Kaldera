/**
 * Nomor darurat resmi yang dipakai bersama oleh halaman Bantuan, dialog SOS,
 * dan teks rencana. Satu sumber agar tidak ada nomor yang berbeda antar layar.
 * Nomor ini jalur publik yang dipublikasikan pemerintah; verifikasi ulang bila
 * dipakai di luar konteks aplikasi ini.
 */
export type EmergencyContact = {
  id: string
  label: string
  number: string
  hint: string
}

export const EMERGENCY_CONTACTS: readonly EmergencyContact[] = [
  { id: "basarnas", label: "Basarnas", number: "115", hint: "Pencarian dan pertolongan" },
  { id: "bnpb", label: "BNPB", number: "117", hint: "Laporan bencana" },
  { id: "kesehatan", label: "Layanan kesehatan", number: "119", hint: "Rujukan medis" },
  { id: "nasional", label: "Darurat nasional", number: "112", hint: "Satu nomor untuk semua darurat" },
] as const

export const PRIMARY_EMERGENCY_NUMBER = "112"
export const BASARNAS_NUMBER = "115"

/** Langkah cepat pertolongan pertama hipotermia di lapangan. */
export const HYPOTHERMIA_STEPS: readonly string[] = [
  "Ganti pakaian basah dan pindahkan ke tempat terlindung angin.",
  "Tambah lapisan kering, termasuk penutup kepala dan tubuh bagian tengah.",
  "Beri minuman hangat manis hanya bila korban sadar penuh dan bisa menelan.",
  "Turun ke pos terdekat dan hubungi bantuan; jangan tinggalkan korban sendirian.",
] as const

export const HYPOTHERMIA_WARNING =
  "Jangan pijat tubuh atau beri alkohol. Cari bantuan bila menggigil berhenti."