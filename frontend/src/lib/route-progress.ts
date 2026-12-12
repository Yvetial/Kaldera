/** Perhitungan jarak/posisi di sepanjang geometri jalur (tanpa dependensi). */

export type RoutePoint = {
  lat: number
  lon: number
  /** Elevasi meter bila geometri membawa profil DEM. */
  elevationM: number | null
}

export function haversineM(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const radius = 6_371_000
  const phi1 = (aLat * Math.PI) / 180
  const phi2 = (bLat * Math.PI) / 180
  const dPhi = phi2 - phi1
  const dLambda = ((bLon - aLon) * Math.PI) / 180
  const h =
    Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2
  return 2 * radius * Math.asin(Math.sqrt(h))
}

export function toRoutePoints(geometry: number[][]): RoutePoint[] {
  return geometry
    .filter((point) => point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]))
    .map((point) => ({
      lat: point[0],
      lon: point[1],
      elevationM: point.length > 2 && Number.isFinite(point[2]) ? point[2] : null,
    }))
}

/** Total panjang jalur dan akumulasi jarak per titik (meter). */
export function routeLengths(points: RoutePoint[]): { cumulative: number[]; totalM: number } {
  const cumulative = [0]
  let total = 0
  for (let index = 1; index < points.length; index += 1) {
    total += haversineM(points[index - 1].lat, points[index - 1].lon, points[index].lat, points[index].lon)
    cumulative.push(total)
  }
  return { cumulative, totalM: total }
}

export type RouteMatch = {
  /** Jarak tegak lurus dari titik ke jalur (meter). */
  offsetM: number
  /** Jarak yang sudah ditempuh dari titik awal jalur (meter). */
  alongM: number
  totalM: number
  /** Indeks titik terdekat di geometri. */
  index: number
  /** Elevasi terinterpolasi (meter) bila tersedia. */
  elevationM: number | null
  /** Sisa jarak ke ujung jalur (meter). */
  remainingM: number
}

/**
 * Cari titik terdekat pada polyline. Mengembalikan juga jarak sepanjang jalur
 * supaya UI bisa menampilkan progres dan sisa jarak tanpa menebak.
 */
export function matchRoute(points: RoutePoint[], lat: number, lon: number): RouteMatch | null {
  if (points.length < 2) return null
  const { cumulative, totalM } = routeLengths(points)
  let best = { offset: Number.POSITIVE_INFINITY, along: 0, index: 0, elevation: null as number | null }

  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]
    const b = points[index]
    // Proyeksi datar lokal (meter) — cukup akurat untuk segmen pendek.
    const latScale = 111_320
    const lonScale = 111_320 * Math.cos((a.lat * Math.PI) / 180)
    const bx = (b.lon - a.lon) * lonScale
    const by = (b.lat - a.lat) * latScale
    const px = (lon - a.lon) * lonScale
    const py = (lat - a.lat) * latScale
    const lengthSq = bx * bx + by * by
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / lengthSq))
    const cx = px - bx * t
    const cy = py - by * t
    const offset = Math.hypot(cx, cy)
    if (offset < best.offset) {
      const segmentM = cumulative[index] - cumulative[index - 1]
      const elevation =
        a.elevationM != null && b.elevationM != null
          ? a.elevationM + (b.elevationM - a.elevationM) * t
          : a.elevationM ?? b.elevationM
      best = { offset, along: cumulative[index - 1] + segmentM * t, index, elevation }

    }
  }

  return {
    offsetM: best.offset,
    alongM: best.along,
    totalM,
    index: best.index,
    elevationM: best.elevation,
    remainingM: Math.max(0, totalM - best.along),
  }
}

/** Estimasi Naismith: 5 km/jam + 1 jam per 600 m tanjakan. */
export function naismithMinutes(distanceM: number, ascentM: number): number {
  const hours = distanceM / 5000 + ascentM / 600
  return Math.round(hours * 60)
}

/** Tanjakan (meter) pada segmen tertentu dari profil elevasi. */
export function ascentBetween(points: RoutePoint[], fromIndex: number, toIndex: number): number {
  let gain = 0
  for (let index = Math.max(1, fromIndex + 1); index <= Math.min(points.length - 1, toIndex); index += 1) {
    const prev = points[index - 1].elevationM
    const next = points[index].elevationM
    if (prev == null || next == null) continue
    gain += Math.max(0, next - prev)
  }
  return gain
}
