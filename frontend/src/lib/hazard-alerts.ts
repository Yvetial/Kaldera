import { formatDateTime, formatRelative } from "@/lib/format"
import { haversineM } from "@/lib/route-progress"
import type { HazardFeature } from "@/types/api"

/**
 * Aturan peringatan berbasis posisi. Semua ambang di sini adalah ambang
 * *pemberitahuan KALDERA*, bukan radius bahaya resmi: KALDERA tidak menetapkan
 * radius aman dan tidak mengubah status gunung. Teks peringatan selalu
 * menyebut sumber dan waktu.
 */

/** Gempa di bawah magnitudo ini tidak cukup penting untuk notifikasi di ponsel. */
export const QUAKE_MIN_MAGNITUDE = 4.5
/** Gempa di atas magnitudo ini diperlakukan sebagai peringatan keras. */
export const QUAKE_DANGER_MAGNITUDE = 6
export const QUAKE_RADIUS_KM = 100
export const QUAKE_WINDOW_HOURS = 24
/** Gunung level III/IV dalam jarak ini memunculkan peringatan. */
export const VOLCANO_ALERT_RADIUS_KM = 10
/** Gunung level II dalam jarak ini memunculkan info (bukan peringatan). */
export const VOLCANO_WATCH_RADIUS_KM = 5
/** Satu peristiwa tidak diberitakan ulang sebelum jendela ini lewat. */
export const ALERT_TTL_MS = 12 * 60 * 60 * 1000

export type PositionAlert = {
  /** Kunci stabil untuk mencegah notifikasi ganda. */
  key: string
  tone: "info" | "warning" | "danger"
  title: string
  description: string
  meta: string
  href?: string
}

export type GeoPosition = { lat: number; lon: number }

const DISCLAIMER_RADIUS =
  "Ikuti arahan radius PVMBG dan pengelola; KALDERA tidak menetapkan radius aman."

function distanceKm(from: GeoPosition, lat: number, lon: number): number {
  return haversineM(from.lat, from.lon, lat, lon) / 1000
}

function km(value: number): string {
  return value.toFixed(1).replace(".", ",")
}

function quakeAlerts(position: GeoPosition, features: HazardFeature[], now: number): PositionAlert[] {
  const alerts: PositionAlert[] = []
  for (const feature of features) {
    if (feature.properties.layer !== "quake") continue
    const magnitude = feature.properties.magnitude
    const occurredAt = feature.properties.occurred_at
    if (typeof magnitude !== "number" || !occurredAt) continue
    const occurred = Date.parse(occurredAt)
    if (Number.isNaN(occurred)) continue
    const ageHours = (now - occurred) / 3_600_000
    if (ageHours < 0 || ageHours > QUAKE_WINDOW_HOURS) continue
    if (magnitude < QUAKE_MIN_MAGNITUDE) continue
    const [lon, lat] = feature.geometry.coordinates
    const distance = distanceKm(position, lat, lon)
    if (distance > QUAKE_RADIUS_KM) continue

    const tsunami = feature.properties.tsunami_potential
    const place = feature.properties.place?.trim()
    alerts.push({
      key: `quake:${feature.properties.id ?? `${lat},${lon}`}`,
      tone: magnitude >= QUAKE_DANGER_MAGNITUDE ? "danger" : "warning",
      title: `Gempa M${km(magnitude)} · ${km(distance)} km dari posisi Anda`,
      description: [
        place ? `Pusat gempa ${place}.` : null,
        tsunami ? "Berpotensi tsunami — ikuti arahan resmi BMKG." : null,
        `Kedalaman ${km(feature.properties.depth_km ?? 0)} km.`,
      ]
        .filter(Boolean)
        .join(" "),
      meta: `BMKG via MAGMA · ${formatRelative(occurredAt)} · ${formatDateTime(occurredAt)}`,
      href: "/peringatan",
    })
  }
  return alerts
}

function volcanoAlerts(position: GeoPosition, features: HazardFeature[], now: number): PositionAlert[] {
  const alerts: PositionAlert[] = []
  for (const feature of features) {
    if (feature.properties.layer !== "volcano") continue
    const level = feature.properties.level ?? 0
    if (level < 2) continue
    const [lon, lat] = feature.geometry.coordinates
    const distance = distanceKm(position, lat, lon)
    const radius = level >= 3 ? VOLCANO_ALERT_RADIUS_KM : VOLCANO_WATCH_RADIUS_KM
    if (distance > radius) continue
    const code = feature.properties.code ?? ""
    const name = feature.properties.name ?? code
    const label = feature.properties.level_label ?? `Level ${level}`
    const since = feature.properties.level_since
    const recent = since && now - Date.parse(since) < 7 * 24 * 3_600_000
    alerts.push({
      key: `volcano:${code}:${level}`,
      tone: level >= 4 ? "danger" : level >= 3 ? "warning" : "info",
      title: `Anda ±${km(distance)} km dari Gunung ${name}`,
      description: `Status resmi ${label}. ${DISCLAIMER_RADIUS}${recent && since ? ` Status berlaku sejak ${formatDateTime(since)}.` : ""}`,
      meta: `MAGMA/PVMBG · dievaluasi ${formatDateTime(new Date(now).toISOString())}`,
      href: code ? `/gunung/${code}` : undefined,
    })
  }
  return alerts
}

/** Ubah feed geospasial menjadi peringatan yang relevan untuk satu posisi. */
export function buildPositionAlerts(
  position: GeoPosition,
  features: HazardFeature[],
  now: number,
): PositionAlert[] {
  const alerts = [
    ...quakeAlerts(position, features, now),
    ...volcanoAlerts(position, features, now),
  ]
  // Yang paling mendesak lebih dulu: danger > warning > info, lalu terdekat.
  const rank = { danger: 0, warning: 1, info: 2 }
  return alerts.sort((a, b) => rank[a.tone] - rank[b.tone])
}

export type SeenMap = Record<string, number>

/** Saring peristiwa yang belum pernah diberitakan dalam masa berlaku. */
export function freshAlerts(alerts: PositionAlert[], seen: SeenMap, now: number): PositionAlert[] {
  const result: PositionAlert[] = []
  const withinRun = new Set<string>()
  for (const alert of alerts) {
    if (withinRun.has(alert.key)) continue
    const last = seen[alert.key]
    if (typeof last === "number" && now - last < ALERT_TTL_MS) continue
    withinRun.add(alert.key)
    result.push(alert)
  }
  return result
}

/** Catat peristiwa yang sudah diberitakan; buang catatan yang kedaluwarsa. */
export function mergeSeen(seen: SeenMap, alerts: PositionAlert[], now: number): SeenMap {
  const next: SeenMap = {}
  for (const [key, at] of Object.entries(seen)) {
    if (now - at < ALERT_TTL_MS) next[key] = at
  }
  for (const alert of alerts) next[alert.key] = now
  return next
}