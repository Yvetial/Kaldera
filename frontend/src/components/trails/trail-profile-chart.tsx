import { useMemo } from "react"
import { cn } from "@/lib/utils"
import { krbColor, krbLabel } from "@/lib/status"
import type { ExposurePoint, TrailDetail } from "@/types/api"

type ProfilePoint = {
  distanceKm: number
  elevationM: number
  krb: number
  zone: string | null
}

function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const radius = 6371
  const dLat = ((bLat - aLat) * Math.PI) / 180
  const dLon = ((bLon - aLon) * Math.PI) / 180
  const lat1 = (aLat * Math.PI) / 180
  const lat2 = (bLat * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * radius * Math.asin(Math.sqrt(h))
}

export function buildProfile(trail: TrailDetail, summitElevationM: number | null): ProfilePoint[] {
  const points: ExposurePoint[] = trail.exposure_points.length
    ? trail.exposure_points
    : trail.geometry.map((point, index) => ({
        index,
        lat: point[0],
        lon: point[1],
        krb_level: 0,
        ground_movement_zone: null,
      }))
  const ascent = trail.ascent_m ?? 0
  const total = trail.distance_km ?? 0
  let cumulative = 0
  const summit = summitElevationM ?? ascent
  const base = Math.max(0, summit - ascent)
  // Katalog OSM membawa elevasi per titik (indeks 2); pakai bila tersedia.
  const demProfile = trail.geometry.length >= 2 && trail.geometry.every((point) => point.length > 2)

  return points.map((point, index) => {
    if (index > 0) {
      cumulative += haversineKm(points[index - 1].lat, points[index - 1].lon, point.lat, point.lon)
    }
    const ratio = points.length === 1 ? 1 : index / (points.length - 1)
    return {
      distanceKm: total > 0 ? ratio * total : cumulative,
      elevationM: demProfile ? trail.geometry[index][2] : base + (summit - base) * ratio,
      krb: point.krb_level,
      zone: point.ground_movement_zone,
    }
  })
}

export function TrailProfileChart({
  trail,
  summitElevationM,
  className,
}: {
  trail: TrailDetail
  summitElevationM: number | null
  className?: string
}) {
  const profile = useMemo(() => buildProfile(trail, summitElevationM), [trail, summitElevationM])

  if (profile.length < 2) {
    return (
      <p className={cn("rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground", className)}>
        Profil jalur belum tersedia: geometri jalur terlalu pendek atau belum dipetakan.
      </p>
    )
  }

  const width = 640
  const height = 168
  const padding = { top: 16, right: 12, bottom: 26, left: 44 }
  const plotWidth = width - padding.left - padding.right
  const plotHeight = height - padding.top - padding.bottom
  const maxDistance = profile[profile.length - 1].distanceKm || 1
  const elevations = profile.map((point) => point.elevationM)
  const minElevation = Math.floor(Math.min(...elevations) / 100) * 100
  const maxElevation = Math.ceil(Math.max(...elevations) / 100) * 100
  const span = Math.max(100, maxElevation - minElevation)

  const x = (distance: number) => padding.left + (distance / maxDistance) * plotWidth
  const y = (elevation: number) => padding.top + (1 - (elevation - minElevation) / span) * plotHeight

  const line = profile.map((point) => `${x(point.distanceKm).toFixed(1)},${y(point.elevationM).toFixed(1)}`).join(" ")
  const area = `${padding.left},${padding.top + plotHeight} ${line} ${padding.left + plotWidth},${padding.top + plotHeight}`

  return (
    <figure className={cn("space-y-2", className)}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Profil elevasi ${trail.name}: ${Math.round(elevations[0])} sampai ${Math.round(elevations[elevations.length - 1])} meter, ${maxDistance.toFixed(1)} kilometer`}
        className="w-full"
      >
        <defs>
          <linearGradient id="profile-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const elevation = minElevation + span * (1 - tick)
          return (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={padding.left + plotWidth}
                y1={padding.top + plotHeight * tick}
                y2={padding.top + plotHeight * tick}
                stroke="var(--border)"
                strokeWidth="1"
              />
              <text
                x={padding.left - 6}
                y={padding.top + plotHeight * tick + 3}
                textAnchor="end"
                className="fill-[var(--muted-foreground)] font-mono text-[9px]"
              >
                {Math.round(elevation)}
              </text>
            </g>
          )
        })}
        <polygon points={area} fill="url(#profile-fill)" />
        <polyline points={line} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" />
        {profile.map((point, index) => (
          <circle
            key={index}
            cx={x(point.distanceKm)}
            cy={y(point.elevationM)}
            r={3.4}
            fill={krbColor(point.krb)}
            stroke="var(--card)"
            strokeWidth="1.6"
          >
            <title>{`${point.distanceKm.toFixed(2)} km · ${Math.round(point.elevationM)} m · ${krbLabel(point.krb)}${point.zone ? ` · ${point.zone}` : ""}`}</title>
          </circle>
        ))}
        <text x={padding.left} y={height - 8} className="fill-[var(--muted-foreground)] font-mono text-[9px]">
          0 km
        </text>
        <text
          x={padding.left + plotWidth}
          y={height - 8}
          textAnchor="end"
          className="fill-[var(--muted-foreground)] font-mono text-[9px]"
        >
          {maxDistance.toFixed(1)} km
        </text>
        <text
          x={padding.left - 6}
          y={padding.top - 5}
          textAnchor="end"
          className="fill-[var(--muted-foreground)] font-mono text-[9px]"
        >
          m
        </text>
      </svg>
      <figcaption className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.625rem] text-muted-foreground">
        <span>Elevasi per pos. Warna titik = tingkat KRB, terpisah dari cuaca.</span>
        <span className="inline-flex items-center gap-1">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: krbColor(3) }} />
          KRB III
        </span>
        <span className="inline-flex items-center gap-1">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: krbColor(0) }} />
          luar KRB
        </span>
      </figcaption>
      <div className="sr-only">
        <table>
          <caption>Data profil jalur {trail.name}</caption>
          <thead>
            <tr>
              <th scope="col">Jarak (km)</th>
              <th scope="col">Elevasi (m)</th>
              <th scope="col">Tingkat KRB</th>
              <th scope="col">Zona gerakan tanah</th>
            </tr>
          </thead>
          <tbody>
            {profile.map((point, index) => (
              <tr key={index}>
                <td>{point.distanceKm.toFixed(2)}</td>
                <td>{Math.round(point.elevationM)}</td>
                <td>{krbLabel(point.krb)}</td>
                <td>{point.zone ?? "tidak tersedia"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
