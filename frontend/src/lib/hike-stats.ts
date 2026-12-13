import type { HikeRecord } from "@/types/api"

/**
 * Perhitungan statistik pendakian dari riwayat akun.
 *
 * Batas kejujuran: `HikeRecord.stats` hanya membawa `distance_km`,
 * `duration_min`, dan `points`. Elevasi **tidak** direkam GPS perangkat; nilai
 * elevasi di sini berasal dari `ascent_m` profil jalur katalog yang dicocokkan
 * lewat `trail_id`, dan pendakian tanpa jalur tidak dihitung (bukan nol).
 */

const JAKARTA = "Asia/Jakarta"

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: JAKARTA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

// Tanggal "civil" disimpan sebagai tengah malam UTC agar aritmetika minggu
// tidak bergeser oleh zona waktu perangkat.
const shortDayFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  weekday: "short",
})
const shortDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
})
const monthFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "UTC",
  month: "short",
})

export type HikeMetric = "duration" | "distance" | "elevation"

export const METRIC_LABEL: Record<HikeMetric, string> = {
  duration: "Waktu",
  distance: "Jarak",
  elevation: "Elevasi",
}

export type HikeTotals = {
  hikes: number
  distanceKm: number
  durationMin: number
  /** Jumlah `ascent_m` jalur untuk pendakian yang punya `trail_id` dikenal. */
  elevationM: number
  /** Pendakian yang elevasinya diketahui (untuk catatan cakupan data). */
  elevationHikes: number
}

export type ActivityBucket = {
  /** Indeks hari (epoch day) awal bucket. */
  startIndex: number
  label: string
  hikes: number
  distanceKm: number
  durationMin: number
  /** `null` bila tidak ada pendakian ber-elevasi pada bucket ini. */
  elevationM: number | null
}

/** `trail_id` → `ascent_m` dari katalog jalur. */
export type AscentMap = ReadonlyMap<number, number | null>

/* ---------- Tanggal (WIB) ---------- */

/** Kunci hari WIB `YYYY-MM-DD`; `null` bila nilai tidak bisa dibaca. */
export function jakartaDayKey(value: string | number | Date | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return dayFormatter.format(date)
}

/** Indeks hari (sejak 1970-01-01) dari kunci `YYYY-MM-DD`. */
export function dayIndexFromKey(key: string): number {
  const [year, month, day] = key.split("-").map(Number)
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000)
}

/** Kunci `YYYY-MM-DD` dari indeks hari. */
export function dayKeyFromIndex(index: number): string {
  return new Date(index * 86_400_000).toISOString().slice(0, 10)
}

/** Senin (ISO) sebagai awal minggu untuk indeks hari tertentu. */
export function weekStartIndex(index: number): number {
  const weekday = new Date(index * 86_400_000).getUTCDay() // 0 = Minggu
  return index - ((weekday + 6) % 7)
}

/** Indeks hari "hari ini" menurut WIB. */
export function todayIndex(now: number | Date = Date.now()): number {
  const key = jakartaDayKey(now)
  return key ? dayIndexFromKey(key) : Math.floor(Date.now() / 86_400_000)
}

/** Label hari singkat ("Sen", "Sel", …) untuk indeks hari. */
export function weekdayLabel(index: number): string {
  return shortDayFormatter.format(new Date(index * 86_400_000))
}

/** Label tanggal singkat ("7 Des") untuk indeks hari. */
export function shortDateLabel(index: number): string {
  return shortDateFormatter.format(new Date(index * 86_400_000))
}

/** Label bulan singkat ("Des") untuk indeks hari. */
export function monthLabel(index: number): string {
  return monthFormatter.format(new Date(index * 86_400_000))
}

/* ---------- Nilai per pendakian ---------- */

function startMs(hike: HikeRecord): number | null {
  for (const value of [hike.started_at, hike.ended_at, hike.created_at]) {
    if (!value) continue
    const time = new Date(value).getTime()
    if (!Number.isNaN(time)) return time
  }
  return null
}

/** Indeks hari WIB kapan pendakian dimulai. */
export function hikeDayIndex(hike: HikeRecord): number | null {
  const key = jakartaDayKey(hike.started_at ?? hike.ended_at ?? hike.created_at)
  return key ? dayIndexFromKey(key) : null
}

export function hikeDistanceKm(hike: HikeRecord): number {
  const value = hike.stats?.distance_km
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0
}

export function hikeDurationMin(hike: HikeRecord): number {
  const recorded = hike.stats?.duration_min
  if (typeof recorded === "number" && Number.isFinite(recorded) && recorded > 0) {
    return Math.round(recorded)
  }
  if (hike.started_at && hike.ended_at) {
    const diff = (new Date(hike.ended_at).getTime() - new Date(hike.started_at).getTime()) / 60_000
    if (Number.isFinite(diff) && diff > 0) return Math.round(diff)
  }
  return 0
}

/** Elevasi jalur untuk satu pendakian; `null` bila tidak diketahui. */
export function hikeElevationM(hike: HikeRecord, ascents?: AscentMap): number | null {
  const recorded = hike.stats?.ascent_m ?? hike.stats?.elevation_gain_m
  if (typeof recorded === "number" && Number.isFinite(recorded) && recorded >= 0) return recorded
  if (hike.trail_id === null) return null
  const ascent = ascents?.get(hike.trail_id)
  return typeof ascent === "number" && Number.isFinite(ascent) ? ascent : null
}

/* ---------- Agregat ---------- */

export function totalsFor(
  hikes: HikeRecord[],
  ascents?: AscentMap,
  fromIndex = Number.NEGATIVE_INFINITY,
  toIndex = Number.POSITIVE_INFINITY,
): HikeTotals {
  const totals: HikeTotals = {
    hikes: 0,
    distanceKm: 0,
    durationMin: 0,
    elevationM: 0,
    elevationHikes: 0,
  }
  for (const hike of hikes) {
    const day = hikeDayIndex(hike)
    if (day === null || day < fromIndex || day > toIndex) continue
    totals.hikes += 1
    totals.distanceKm += hikeDistanceKm(hike)
    totals.durationMin += hikeDurationMin(hike)
    const elevation = hikeElevationM(hike, ascents)
    if (elevation !== null) {
      totals.elevationM += elevation
      totals.elevationHikes += 1
    }
  }
  totals.distanceKm = Math.round(totals.distanceKm * 10) / 10
  return totals
}

function bucketize(
  hikes: HikeRecord[],
  ascents: AscentMap | undefined,
  starts: number[],
  span: number,
  label: (start: number) => string,
): ActivityBucket[] {
  const buckets = starts.map((start) => ({
    startIndex: start,
    label: label(start),
    hikes: 0,
    distanceKm: 0,
    durationMin: 0,
    elevationM: null as number | null,
  }))
  const byStart = new Map(buckets.map((bucket) => [bucket.startIndex, bucket]))
  for (const hike of hikes) {
    const day = hikeDayIndex(hike)
    if (day === null) continue
    const start = span === 1 ? day : Math.floor((day - starts[0]) / span) * span + starts[0]
    const bucket = byStart.get(start)
    if (!bucket) continue
    bucket.hikes += 1
    bucket.distanceKm += hikeDistanceKm(hike)
    bucket.durationMin += hikeDurationMin(hike)
    const elevation = hikeElevationM(hike, ascents)
    if (elevation !== null) bucket.elevationM = (bucket.elevationM ?? 0) + elevation
  }
  for (const bucket of buckets) bucket.distanceKm = Math.round(bucket.distanceKm * 10) / 10
  return buckets
}

/** Bucket mingguan (Senin–Minggu) untuk `weeks` minggu terakhir, termasuk minggu ini. */
export function weekBuckets(
  hikes: HikeRecord[],
  ascents: AscentMap | undefined,
  weeks: number,
  now: number | Date = Date.now(),
): ActivityBucket[] {
  const current = weekStartIndex(todayIndex(now))
  const starts = Array.from({ length: weeks }, (_, index) => current - (weeks - 1 - index) * 7)
  return bucketize(hikes, ascents, starts, 7, shortDateLabel)
}

/** Bucket harian untuk `days` hari terakhir, termasuk hari ini. */
export function dayBuckets(
  hikes: HikeRecord[],
  ascents: AscentMap | undefined,
  days: number,
  now: number | Date = Date.now(),
): ActivityBucket[] {
  const current = todayIndex(now)
  const starts = Array.from({ length: days }, (_, index) => current - (days - 1 - index))
  return bucketize(hikes, ascents, starts, 1, shortDateLabel)
}

export function metricValue(bucket: ActivityBucket, metric: HikeMetric): number {
  if (metric === "distance") return bucket.distanceKm
  if (metric === "elevation") return bucket.elevationM ?? 0
  return bucket.durationMin
}

/* ---------- Minggu berjalan, runtutan, jalur ---------- */

export type DayDot = { index: number; label: string; hikes: number }

/** Tujuh hari minggu berjalan (Senin–Minggu) beserta jumlah pendakian. */
export function currentWeekDays(hikes: HikeRecord[], now: number | Date = Date.now()): DayDot[] {
  const start = weekStartIndex(todayIndex(now))
  const counts = new Map<number, number>()
  for (const hike of hikes) {
    const day = hikeDayIndex(hike)
    if (day === null) continue
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  return Array.from({ length: 7 }, (_, offset) => {
    const index = start + offset
    return { index, label: weekdayLabel(index), hikes: counts.get(index) ?? 0 }
  })
}

/**
 * Runtutan mingguan: banyak minggu berturut-turut (termasuk minggu ini bila
 * sudah ada pendakian) yang punya minimal satu pendakian.
 */
export function weekStreak(hikes: HikeRecord[], now: number | Date = Date.now()): number {
  const weeks = new Set<number>()
  for (const hike of hikes) {
    const day = hikeDayIndex(hike)
    if (day !== null) weeks.add(weekStartIndex(day))
  }
  let cursor = weekStartIndex(todayIndex(now))
  if (!weeks.has(cursor)) cursor -= 7
  let streak = 0
  while (weeks.has(cursor)) {
    streak += 1
    cursor -= 7
  }
  return streak
}

/** Hari WIB yang punya pendakian (untuk penanda rutinitas). */
export function hikeDays(hikes: HikeRecord[]): Set<number> {
  const days = new Set<number>()
  for (const hike of hikes) {
    const day = hikeDayIndex(hike)
    if (day !== null) days.add(day)
  }
  return days
}

export type TrailVisit = {
  key: string
  trailName: string | null
  mountainName: string | null
  trailId: number | null
  visits: number
  lastVisit: string | null
}

/** Jalur yang pernah didaki dari riwayat (bukan fitur favorit). */
export function trailVisits(hikes: HikeRecord[]): TrailVisit[] {
  const byKey = new Map<string, TrailVisit>()
  for (const hike of hikes) {
    const key =
      hike.trail_id !== null
        ? `trail:${hike.trail_id}`
        : `name:${hike.trail_name ?? hike.mountain_name ?? "tidak-diketahui"}`
    const when = hike.started_at ?? hike.ended_at ?? hike.created_at
    const previous = byKey.get(key)
    byKey.set(key, {
      key,
      trailId: hike.trail_id,
      trailName: hike.trail_name ?? previous?.trailName ?? null,
      mountainName: hike.mountain_name ?? previous?.mountainName ?? null,
      visits: (previous?.visits ?? 0) + 1,
      lastVisit:
        previous?.lastVisit && when
          ? previous.lastVisit > when
            ? previous.lastVisit
            : when
          : (when ?? previous?.lastVisit ?? null),
    })
  }
  return [...byKey.values()].sort((a, b) => {
    if (a.visits !== b.visits) return b.visits - a.visits
    return (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "")
  })
}

/** Waktu pendakian terakhir (ISO) untuk ringkasan. */
export function lastHikeAt(hikes: HikeRecord[]): string | null {
  let latest: string | null = null
  for (const hike of hikes) {
    const value = hike.ended_at ?? hike.started_at
    if (!value) continue
    if (!latest || value > latest) latest = value
  }
  return latest
}

/** "2j 15m" / "45m" — ringkas untuk tile statistik. */
export function compactDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes))
  const hours = Math.floor(total / 60)
  const rest = total % 60
  if (hours === 0) return `${rest}m`
  return rest === 0 ? `${hours}j` : `${hours}j ${rest}m`
}

/** "6,4 km" / "9j 15m" / "540 m" untuk tile dan label grafik. */
export function formatMetric(value: number, metric: HikeMetric): string {
  if (metric === "duration") return compactDuration(value)
  if (metric === "distance") return `${value.toFixed(1).replace(".", ",")} km`
  return `${Math.round(value)} m`
}

export { startMs as hikeStartMs }
