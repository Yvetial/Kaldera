import { useEffect, useMemo, useRef, useState } from "react"
import type { Map as MapLibreMap, Marker } from "maplibre-gl"
import { cn } from "@/lib/utils"
import { krbColor } from "@/lib/status"
import type { ExposurePoint, HazardFeature, Poi, TrailDetail } from "@/types/api"
import { trailStyle } from "@/maps/styles"
import { exposeDevMap } from "@/lib/dev-hooks"
import { installMagmaLayers, syncMagmaLayers } from "@/maps/magma-layers"

type TrailMapProps = {
  trail: TrailDetail
  className?: string
  showExposure?: boolean
  showPois?: boolean
  interactive?: boolean
  position?: { lat: number; lon: number } | null
  /** Jejak GPS yang sudah direkam (garis putus-putus hijau). */
  track?: { lat: number; lon: number }[]
  /** Bagian jalur yang sudah ditempuh (meter dari titik awal). */
  progressM?: number | null
  /** Ikuti posisi pengguna secara otomatis. */
  follow?: boolean
  /** Fitur MAGMA (gempa/gerakan tanah) untuk lapisan peta. */
  hazardFeatures?: HazardFeature[]
  /** Nyalakan lapisan MAGMA. */
  hazardOn?: boolean
}


/** Jarak haversine dua koordinat [lon, lat] dalam meter. */
function distanceM(a: [number, number], b: [number, number]): number {
  const radius = 6_371_000
  const phi1 = (a[1] * Math.PI) / 180
  const phi2 = (b[1] * Math.PI) / 180
  const dPhi = phi2 - phi1
  const dLambda = ((b[0] - a[0]) * Math.PI) / 180
  const h = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2
  return 2 * radius * Math.asin(Math.sqrt(h))
}
const KRB_LEGEND = [
  { level: 0, label: "Di luar KRB" },
  { level: 1, label: "KRB I" },
  { level: 2, label: "KRB II" },
  { level: 3, label: "KRB III" },
]

export function TrailMap({
  trail,
  className,
  showExposure = true,
  showPois = true,
  interactive = true,
  position = null,
  track = [],
  progressM = null,
  follow = false,
  hazardFeatures = [],
  hazardOn = false,
}: TrailMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const followRef = useRef(follow)
  followRef.current = follow
  const hazardRef = useRef({ features: hazardFeatures, on: hazardOn })
  hazardRef.current = { features: hazardFeatures, on: hazardOn }
  const [failed, setFailed] = useState(false)

  const lineCoordinates = useMemo(
    () => trail.geometry.map(([lat, lon]) => [lon, lat] as [number, number]),
    [trail.geometry],
  )

  const bounds = useMemo(() => {
    if (lineCoordinates.length === 0) return null
    let minLon = lineCoordinates[0][0]
    let maxLon = lineCoordinates[0][0]
    let minLat = lineCoordinates[0][1]
    let maxLat = lineCoordinates[0][1]
    for (const [lon, lat] of lineCoordinates) {
      minLon = Math.min(minLon, lon)
      maxLon = Math.max(maxLon, lon)
      minLat = Math.min(minLat, lat)
      maxLat = Math.max(maxLat, lat)
    }
    return [
      [minLon, minLat],
      [maxLon, maxLat],
    ] as [[number, number], [number, number]]
  }, [lineCoordinates])

  useEffect(() => {
    let disposed = false
    let map: MapLibreMap | null = null

    import("maplibre-gl")
      .then((maplibregl) => {
        if (disposed || !containerRef.current || !bounds) return
        map = new maplibregl.Map({
          container: containerRef.current,
          style: trailStyle(false),
          bounds,
          fitBoundsOptions: { padding: 56, maxZoom: 15 },
          attributionControl: false,
          interactive,
          dragRotate: false,
          pitchWithRotate: false,
        })
        mapRef.current = map
        exposeDevMap("trail", map)
        map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right")
        map.addControl(new maplibregl.ScaleControl({ maxWidth: 96, unit: "metric" }), "bottom-left")
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right")

        map.on("load", () => {
          if (disposed || !map) return
          // Lapisan MAGMA dipasang lebih dulu supaya jalur tetap terlihat di atasnya.
          installMagmaLayers(map, { withVolcano: true })
          syncMagmaLayers(map, hazardRef.current.features, hazardRef.current.on)
          map.addSource("trail", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: { name: trail.name },
              geometry: { type: "LineString", coordinates: lineCoordinates },
            },
          })
          map.addLayer({
            id: "trail-casing",
            type: "line",
            source: "trail",
            paint: { "line-color": "#f8f9fa", "line-width": 6, "line-opacity": 0.9 },
          })
          map.addLayer({
            id: "trail-line",
            type: "line",
            source: "trail",
            paint: { "line-color": "#e85d04", "line-width": 3, "line-dasharray": [1.4, 1] },
          })

          // Bagian jalur yang sudah ditempuh (progres), digambar di atas jalur.
          map.addSource("walked", { type: "geojson", data: { type: "FeatureCollection", features: [] } })
          map.addLayer({
            id: "trail-walked",
            type: "line",
            source: "walked",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#16a34a", "line-width": 4.5, "line-opacity": 0.95 },
          })
          // Jejak GPS mentah (bisa menyimpang dari jalur).
          map.addSource("trace", { type: "geojson", data: { type: "FeatureCollection", features: [] } })
          map.addLayer({
            id: "trace-line",
            type: "line",
            source: "trace",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#0ea5e9", "line-width": 3, "line-opacity": 0.85, "line-dasharray": [0.6, 0.8] },
          })

          if (showExposure && trail.exposure_points.length > 0) {
            map.addSource("exposure", {
              type: "geojson",
              data: {
                type: "FeatureCollection",
                features: trail.exposure_points.map((point) => ({
                  type: "Feature" as const,
                  properties: { krb: point.krb_level, index: point.index },
                  geometry: { type: "Point" as const, coordinates: [point.lon, point.lat] },
                })),
              },
            })
            map.addLayer({
              id: "exposure-points",
              type: "circle",
              source: "exposure",
              paint: {
                "circle-radius": 5,
                "circle-stroke-width": 2,
                "circle-stroke-color": "#f8f9fa",
                "circle-color": [
                  "match",
                  ["get", "krb"],
                  0,
                  "#94a3b8",
                  1,
                  "#facc15",
                  2,
                  "#fb923c",
                  3,
                  "#dc2626",
                  "#94a3b8",
                ],
              },
            })
          }

          if (showPois && trail.pois.length > 0) {
            for (const poi of trail.pois) {
              const element = document.createElement("div")
              element.className =
                "flex size-6 items-center justify-center rounded-full border border-foreground/20 bg-background font-mono text-[9px] font-semibold text-foreground shadow"
              element.textContent = poi.kind === "evacuation" ? "E" : "P"
              element.title = `${poi.name} (${poi.validation_status})`
              new maplibregl.Marker({ element, anchor: "center" })
                .setLngLat([poi.lon, poi.lat])
                .addTo(map)
            }
          }
        })
      })
      .catch(() => setFailed(true))

    return () => {
      disposed = true
      markerRef.current = null
      exposeDevMap("trail", null)
      map?.remove()
      mapRef.current = null
    }
  }, [bounds, interactive, lineCoordinates, showExposure, showPois, trail.exposure_points, trail.name, trail.pois])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !position) return
    import("maplibre-gl").then((maplibregl) => {
      if (!mapRef.current) return
      if (!markerRef.current) {
        markerRef.current = new maplibregl.Marker({ color: "#e85d04" }).setLngLat([position.lon, position.lat]).addTo(map)
      } else {
        markerRef.current.setLngLat([position.lon, position.lat])
      }
      if (followRef.current) {
        map.easeTo({ center: [position.lon, position.lat], duration: 600, zoom: Math.max(map.getZoom(), 13.5) })
      }
    })
  }, [position])

  // Garis "sudah ditempuh": potong geometri pada jarak progres.
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const source = map.getSource("walked") as { setData?: (data: unknown) => void } | undefined
    if (!source?.setData) return
    if (progressM == null || progressM <= 0 || lineCoordinates.length < 2) {
      source.setData({ type: "FeatureCollection", features: [] })
      return
    }
    const points = lineCoordinates
    const coords: [number, number][] = [points[0]]
    let travelled = 0
    for (let index = 1; index < points.length; index += 1) {
      const previous = points[index - 1]
      const current = points[index]
      const segment = distanceM(previous, current)
      if (travelled + segment <= progressM) {
        coords.push(current)
        travelled += segment
        continue
      }
      const ratio = segment === 0 ? 0 : (progressM - travelled) / segment
      coords.push([
        previous[0] + (current[0] - previous[0]) * ratio,
        previous[1] + (current[1] - previous[1]) * ratio,
      ])
      break
    }
    source.setData({
      type: "FeatureCollection",
      features: coords.length > 1
        ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } }]
        : [],
    })
  }, [progressM, lineCoordinates])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    syncMagmaLayers(map, hazardFeatures, hazardOn)
  }, [hazardFeatures, hazardOn])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const source = map.getSource("trace") as { setData?: (data: unknown) => void } | undefined
    if (!source?.setData) return
    source.setData({
      type: "FeatureCollection",
      features:
        track.length > 1
          ? [
              {
                type: "Feature",
                properties: {},
                geometry: { type: "LineString", coordinates: track.map((point) => [point.lon, point.lat]) },
              },
            ]
          : [],
    })
  }, [track])

  return (
    <div className={cn("relative overflow-hidden rounded-lg border border-border bg-muted", className)}>
      <div ref={containerRef} className="!absolute inset-0" role="application" aria-label={`Peta jalur ${trail.name}`} />
      {failed ? (
        <TrailSketch trail={trail} position={position} track={track} progressM={progressM} />
      ) : null}
      {showExposure ? (
        <div className="pointer-events-none absolute bottom-2 left-2 z-10 flex flex-wrap gap-1.5 rounded-md bg-card/95 px-2 py-1.5 text-[0.625rem] shadow-sm">
          {KRB_LEGEND.map((item) => (
            <span key={item.level} className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="size-2 rounded-full border border-foreground/20"
                style={{ backgroundColor: krbColor(item.level) }}
              />
              {item.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/**
 * Sketsa SVG saat WebGL/tile tidak tersedia (offline total). Tetap menampilkan
 * bentuk jalur, posisi pengguna, dan progres — bukan peta topografi.
 */
function TrailSketch({
  trail,
  position,
  track,
  progressM,
}: {
  trail: TrailDetail
  position: { lat: number; lon: number } | null
  track: { lat: number; lon: number }[]
  progressM: number | null
}) {
  const points = trail.geometry
  if (points.length < 2) {
    return (
      <div className="absolute inset-0 flex items-center justify-center bg-muted p-4 text-center text-xs text-muted-foreground">
        Peta tidak dapat dimuat dan geometri jalur tidak tersedia.
      </div>
    )
  }
  const all = [
    ...points.map((point) => ({ lat: point[0], lon: point[1] })),
    ...track,
    ...(position ? [position] : []),
  ]
  const lats = all.map((point) => point.lat)
  const lons = all.map((point) => point.lon)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLon = Math.min(...lons)
  const maxLon = Math.max(...lons)
  const padRatio = 0.08
  const spanLat = Math.max(maxLat - minLat, 1e-4)
  const spanLon = Math.max(maxLon - minLon, 1e-4)
  const project = (lat: number, lon: number) => ({
    x: ((lon - minLon + spanLon * padRatio) / (spanLon * (1 + padRatio * 2))) * 100,
    y: 100 - ((lat - minLat + spanLat * padRatio) / (spanLat * (1 + padRatio * 2))) * 100,
  })
  const path = points.map((point) => project(point[0], point[1]))

  // Titik potong progres: cari indeks tempat jarak kumulatif melewati progres.
  let cut = path.length
  if (progressM != null && progressM > 0) {
    let travelled = 0
    for (let index = 1; index < points.length; index += 1) {
      const a: [number, number] = [points[index - 1][1], points[index - 1][0]]
      const b: [number, number] = [points[index][1], points[index][0]]
      travelled += distanceM(a, b)
      if (travelled >= progressM) {
        cut = index + 1
        break
      }
    }
  }
  const trackPath = track.map((point) => project(point.lat, point.lon))
  const me = position ? project(position.lat, position.lon) : null

  return (
    <div className="absolute inset-0 bg-muted">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="size-full" role="img" aria-label={`Sketsa jalur ${trail.name}`}>
        <polyline
          points={path.map((point) => `${point.x},${point.y}`).join(" ")}
          fill="none"
          stroke="#e85d04"
          strokeWidth="1.6"
          strokeDasharray="3 2"
          vectorEffect="non-scaling-stroke"
        />
        {cut > 1 ? (
          <polyline
            points={path.slice(0, cut).map((point) => `${point.x},${point.y}`).join(" ")}
            fill="none"
            stroke="#16a34a"
            strokeWidth="2.2"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {trackPath.length > 1 ? (
          <polyline
            points={trackPath.map((point) => `${point.x},${point.y}`).join(" ")}
            fill="none"
            stroke="#0ea5e9"
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
      {me ? (
        <span
          aria-hidden="true"
          className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary"
          style={{ left: `${me.x}%`, top: `${me.y}%` }}
        />
      ) : null}
      <p className="absolute bottom-1.5 left-2 right-2 rounded bg-card/95 px-2 py-1 text-[0.5625rem] leading-snug text-muted-foreground">
        Peta topografi tidak dapat dimuat. Sketsa ini hanya bentuk geometri jalur, bukan peta medan.
      </p>
    </div>
  )
}

export function nearestExposurePoint(
  points: ExposurePoint[],
  lat: number | null,
  lon: number | null,
): ExposurePoint | null {
  if (lat === null || lon === null || points.length === 0) return null
  let best: ExposurePoint | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const point of points) {
    const distance = (point.lat - lat) ** 2 + (point.lon - lon) ** 2
    if (distance < bestDistance) {
      bestDistance = distance
      best = point
    }
  }
  return best
}

export function nearestPoi(pois: Poi[], lat: number | null, lon: number | null): Poi | null {
  if (lat === null || lon === null || pois.length === 0) return null
  let best: Poi | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const poi of pois) {
    const distance = (poi.lat - lat) ** 2 + (poi.lon - lon) ** 2
    if (distance < bestDistance) {
      bestDistance = distance
      best = poi
    }
  }
  return best
}
