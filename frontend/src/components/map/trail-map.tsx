import { useEffect, useMemo, useRef, useState } from "react"
import type { Map as MapLibreMap, Marker } from "maplibre-gl"
import { cn } from "@/lib/utils"
import { krbColor } from "@/lib/status"
import type { ExposurePoint, Poi, TrailDetail } from "@/types/api"
import { trailStyle } from "@/maps/styles"

type TrailMapProps = {
  trail: TrailDetail
  className?: string
  showExposure?: boolean
  showPois?: boolean
  interactive?: boolean
  position?: { lat: number; lon: number } | null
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
}: TrailMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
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
        map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right")
        map.addControl(new maplibregl.ScaleControl({ maxWidth: 96, unit: "metric" }), "bottom-left")
        map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right")

        map.on("load", () => {
          if (disposed || !map) return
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
            paint: { "line-color": "#fbfaf7", "line-width": 6, "line-opacity": 0.9 },
          })
          map.addLayer({
            id: "trail-line",
            type: "line",
            source: "trail",
            paint: { "line-color": "#c2491b", "line-width": 3, "line-dasharray": [1.4, 1] },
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
                "circle-stroke-color": "#fbfaf7",
                "circle-color": [
                  "match",
                  ["get", "krb"],
                  0,
                  "#8a948d",
                  1,
                  "#d4b25c",
                  2,
                  "#cf8352",
                  3,
                  "#a94b3f",
                  "#8a948d",
                ],
              },
            })
          }

          if (showPois && trail.pois.length > 0) {
            for (const poi of trail.pois) {
              const element = document.createElement("div")
              element.className =
                "flex size-6 items-center justify-center rounded-full border border-[#1d252c]/30 bg-[#fbfaf7] font-mono text-[9px] font-semibold text-[#1d252c] shadow"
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
        markerRef.current = new maplibregl.Marker({ color: "#c2491b" }).setLngLat([position.lon, position.lat]).addTo(map)
      } else {
        markerRef.current.setLngLat([position.lon, position.lat])
      }
    })
  }, [position])

  return (
    <div className={cn("relative overflow-hidden rounded-lg border border-border bg-muted", className)}>
      <div ref={containerRef} className="!absolute inset-0" role="application" aria-label={`Peta jalur ${trail.name}`} />
      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center bg-muted p-4 text-center text-xs text-muted-foreground">
          Peta tidak dapat dimuat. Data jarak, elevasi, dan paparan tetap tersedia di panel.
        </div>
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
