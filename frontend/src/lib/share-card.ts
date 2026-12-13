import type { HikeRecord, HypothermiaRisk, Plan, TrailDetail, TrailSummary, VolcanoSummary } from "@/types/api"

export const HYPOTHERMIA_DISCLAIMER =
  "Indikator risiko cuaca & medan (analisis internal KALDERA). Bukan status resmi PVMBG."

export type ShareCardVariant = "story" | "feed"

export type ElevationSample = {
  /** Jarak kumulatif dari titik awal (km). */
  km: number
  elevationM: number
}

export type ShareCardData = {
  mountain: string
  trailName: string | null
  province: string | null
  elevationM: number | null
  startedAt: string
  finishedAt: string
  distanceKm: number
  ascentM: number | null
  durationMin: number
  riskCode: number | null
  riskLabel: string | null
  windChillC: number | null
  track: { lat: number; lon: number }[]
  profile: ElevationSample[]
  /** Koordinat puncak gunung; dipakai penanda pada latar peta. */
  summit?: { lat: number; lon: number } | null
}

export type ShareCardInput = {
  plan: Plan
  trail: TrailDetail | null
  volcano: VolcanoSummary | null
  track: { lat: number; lon: number; at: number }[]
  trackKm: number
  startedAt: string
  finishedAt: string
  durationMin: number
  risks?: HypothermiaRisk[]
}

const distanceFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 })
const ascentFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 })
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
})

export function formatCardDistance(km: number): string {
  return `${distanceFormatter.format(km)} km`
}

export function formatCardAscent(metres: number | null): string {
  if (metres === null || !Number.isFinite(metres) || metres <= 0) return "—"
  return `+${ascentFormatter.format(metres)} m`
}

export function formatCardDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes))
  const hours = Math.floor(safe / 60)
  const rest = safe % 60
  if (hours === 0) return `${rest} mnt`
  return rest === 0 ? `${hours} jam` : `${hours}j ${rest}m`
}

export function formatCardDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date)
}

function haversineKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const toRad = Math.PI / 180
  const dLat = (b.lat - a.lat) * toRad
  const dLon = (b.lon - a.lon) * toRad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** Ambil profil elevasi dari geometri jalur ber-DEM, disederhanakan agar ringan digambar. */
export function buildElevationProfile(geometry: number[][], maxSamples = 48): ElevationSample[] {
  const points = geometry.filter(
    (point) => point.length >= 3 && Number.isFinite(point[2]) && Number.isFinite(point[0]),
  )
  if (points.length < 2) return []
  const samples: ElevationSample[] = []
  let km = 0
  for (let index = 0; index < points.length; index += 1) {
    if (index > 0) {
      km += haversineKm({ lat: points[index - 1][0], lon: points[index - 1][1] }, { lat: points[index][0], lon: points[index][1] })
    }
    samples.push({ km, elevationM: points[index][2] })
  }
  if (samples.length <= maxSamples) return samples
  const step = (samples.length - 1) / (maxSamples - 1)
  return Array.from({ length: maxSamples }, (_, index) => samples[Math.round(index * step)])
}

/** Risiko terburuk selama jendela pendakian; jatuh ke seluruh prakiraan bila kosong. */
export function pickHikeRisk(
  risks: HypothermiaRisk[],
  startedAt: string,
  finishedAt: string,
): HypothermiaRisk | null {
  if (!risks.length) return null
  const start = new Date(startedAt).getTime()
  const end = new Date(finishedAt).getTime() + 60 * 60 * 1000
  const inWindow = risks.filter((risk) => {
    const at = new Date(risk.forecast_time).getTime()
    return Number.isFinite(at) && at >= start && at <= end
  })
  const pool = inWindow.length ? inWindow : risks
  return pool.reduce((worst, risk) => {
    if (risk.hypothermia_risk_code !== worst.hypothermia_risk_code) {
      return risk.hypothermia_risk_code > worst.hypothermia_risk_code ? risk : worst
    }
    return risk.effective_wind_chill_c < worst.effective_wind_chill_c ? risk : worst
  })
}

export function buildShareCardData(input: ShareCardInput): ShareCardData {
  const { plan, trail, volcano, track, trackKm, startedAt, finishedAt, durationMin } = input
  const profile = buildElevationProfile(trail?.geometry ?? [])
  const summitFromProfile = profile.reduce((max, sample) => Math.max(max, sample.elevationM), 0)
  const distanceKm = trackKm > 0.05 ? trackKm : trail?.distance_km ?? 0
  const windChillValues = (input.risks ?? [])
    .map((risk) => risk.effective_wind_chill_c)
    .filter((value) => Number.isFinite(value))
  const risk = pickHikeRisk(input.risks ?? [], startedAt, finishedAt)
  return {
    mountain: volcano?.name ?? trail?.mountain ?? "Pendakian",
    trailName: plan.trail?.name ?? trail?.name ?? null,
    province: volcano?.province ?? null,
    elevationM: volcano?.elevation_m ?? (summitFromProfile > 0 ? Math.round(summitFromProfile) : null),
    startedAt,
    finishedAt,
    distanceKm,
    ascentM: trail?.ascent_m ?? null,
    durationMin,
    riskCode: risk?.hypothermia_risk_code ?? null,
    riskLabel: risk?.hypothermia_risk_label ?? null,
    windChillC: windChillValues.length ? Math.min(...windChillValues) : null,
    track: track.map((point) => ({ lat: point.lat, lon: point.lon })),
    profile,
    summit: volcano ? { lat: volcano.latitude, lon: volcano.longitude } : null,
  }
}

/**
 * Kartu bagikan untuk riwayat tersinkron: jejak, jarak, dan durasi berasal dari
 * catatan akun; profil elevasi + tanjakan dari katalog jalur bila tersedia.
 */
export function buildShareCardFromHike(input: {
  hike: HikeRecord
  trail: TrailSummary | null
  volcano: VolcanoSummary | null
}): ShareCardData {
  const { hike, trail, volcano } = input
  const profile = buildElevationProfile(trail?.geometry ?? [])
  const summitFromProfile = profile.reduce((max, sample) => Math.max(max, sample.elevationM), 0)
  const distance = hike.stats?.distance_km
  const duration = hike.stats?.duration_min
  const ascent = hike.stats?.ascent_m ?? trail?.ascent_m ?? null
  return {
    mountain: hike.mountain_name ?? trail?.mountain ?? "Pendakian",
    trailName: hike.trail_name ?? trail?.name ?? null,
    province: volcano?.province ?? null,
    elevationM: volcano?.elevation_m ?? (summitFromProfile > 0 ? Math.round(summitFromProfile) : null),
    startedAt: hike.started_at ?? new Date().toISOString(),
    finishedAt: hike.ended_at ?? hike.started_at ?? new Date().toISOString(),
    distanceKm: typeof distance === "number" && Number.isFinite(distance) ? distance : 0,
    ascentM: typeof ascent === "number" && Number.isFinite(ascent) ? ascent : null,
    durationMin: typeof duration === "number" && Number.isFinite(duration) ? Math.round(duration) : 0,
    riskCode: null,
    riskLabel: null,
    windChillC: null,
    track: hike.track.map((point) => ({ lat: point.lat, lon: point.lon })),
    profile,
    summit: volcano ? { lat: volcano.latitude, lon: volcano.longitude } : null,
  }
}

export function mountainLabel(name: string): string {
  const clean = name.trim().replace(/^gunung\s+/i, "")
  return `Gunung ${clean}`
}

export function buildShareCaption(data: ShareCardData): string {
  const parts = [formatCardDistance(data.distanceKm), formatCardDuration(data.durationMin)]
  if (data.ascentM) parts.push(formatCardAscent(data.ascentM))
  const via = data.trailName ? ` via ${data.trailName}` : ""
  return `Selesai mendaki ${mountainLabel(data.mountain)}${via} — ${parts.join(" · ")}. Jejak dari KALDERA · kaldera.id`
}