const JAKARTA = "Asia/Jakarta"

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA,
  day: "numeric",
  month: "short",
  year: "numeric",
})

const timeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: JAKARTA,
  hour: "2-digit",
  minute: "2-digit",
})

const relativeFormatter = new Intl.RelativeTimeFormat("id-ID", { numeric: "auto" })

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "tidak tersedia"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "tidak tersedia"
  return `${dateTimeFormatter.format(date)} WIB`
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "tidak tersedia"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "tidak tersedia"
  return dateFormatter.format(date)
}

export function formatTime(value: string | null | undefined): string {
  if (!value) return "—"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return timeFormatter.format(date)
}

export function formatRelative(value: string | null | undefined, now = Date.now()): string {
  if (!value) return "waktu tidak diketahui"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "waktu tidak diketahui"
  const diffMinutes = Math.round((date.getTime() - now) / 60000)
  const absolute = Math.abs(diffMinutes)
  if (absolute < 60) return relativeFormatter.format(diffMinutes, "minute")
  if (absolute < 60 * 24) return relativeFormatter.format(Math.round(diffMinutes / 60), "hour")
  return relativeFormatter.format(Math.round(diffMinutes / 1440), "day")
}

export function formatNumber(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—"
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value)
}

export function formatCoordinate(lat: number | null, lon: number | null): string {
  if (lat === null || lon === null) return "koordinat tidak tersedia"
  const ns = lat < 0 ? "LS" : "LU"
  const ew = lon < 0 ? "BB" : "BT"
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** exponent).toFixed(exponent === 0 ? 0 : 1)} ${units[exponent]}`
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "—"
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes % 60)
  if (hours === 0) return `${rest} menit`
  if (rest === 0) return `${hours} jam`
  return `${hours} jam ${rest} menit`
}

export function humanizeMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} menit`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} jam` : `${hours} jam ${rest} menit`
}

/** Nilai input `datetime-local` untuk waktu Jakarta, bukan waktu perangkat. */
export function jakartaInputValue(date = new Date(), offsetHours = 2): string {
  const shifted = new Date(date.getTime() + offsetHours * 3600_000)
  return shifted.toISOString().slice(0, 16)
}

export function toIsoFromJakartaInput(value: string): string {
  const date = new Date(`${value}:00+07:00`)
  return Number.isNaN(date.getTime()) ? "" : date.toISOString()
}

/** VEN MAGMA menyimpan deskripsi sebagai teks atau objek visual/instrumental. */
export function formatVenDescription(value: unknown): string {
  if (typeof value === "string") return value.trim() || "Deskripsi tidak tersedia."
  if (!value || typeof value !== "object") return "Deskripsi tidak tersedia."
  const record = value as Record<string, unknown>
  const parts = [record.visual, record.instrumental].filter(
    (part): part is string => typeof part === "string" && part.trim().length > 0,
  )
  return parts.length ? parts.join(" ") : "Deskripsi tidak tersedia."
}
