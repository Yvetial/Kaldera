import { useEffect, useRef, useState } from "react"
import type { Map as MapLibreMap } from "maplibre-gl"
import type { HazardFeature } from "@/types/api"
import { MountainSnow } from "lucide-react"
import { cn } from "@/lib/utils"
import { trailStyle } from "@/maps/styles"
import { exposeDevMap } from "@/lib/dev-hooks"
import { installMagmaLayers, syncMagmaLayers } from "@/maps/magma-layers"

type MountainOverview3DProps = {
  latitude: number
  longitude: number
  name: string
  elevationM: number | null
  /** [lat, lon] atau [lat, lon, elevasi_m] dari katalog jalur. */
  geometry?: number[][]
  className?: string
  onFail?: () => void
  /** Fitur MAGMA (gempa/gerakan tanah) untuk lapisan peta. */
  hazardFeatures?: HazardFeature[]
  /** Nyalakan lapisan MAGMA. */
  hazardOn?: boolean
}

const TERRAIN_URL = "/api/terrain/demnas/{z}/{x}/{y}.png"

/** Terrain 3D MapLibre + DEMNAS. Modul ini hanya dimuat saat tombol 3D dipilih. */
export default function MountainOverview3D({
  latitude,
  longitude,
  name,
  elevationM,
  geometry = [],
  className,
  onFail,
  hazardFeatures = [],
  hazardOn = false,
}: MountainOverview3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading")
  const [source, setSource] = useState("DEMNAS, BIG")
  const onFailRef = useRef(onFail)
  onFailRef.current = onFail
  const hazardRef = useRef({ features: hazardFeatures, on: hazardOn })
  hazardRef.current = { features: hazardFeatures, on: hazardOn }

  useEffect(() => {
    let disposed = false
    let map: MapLibreMap | null = null

    import("maplibre-gl")
      .then((maplibregl) => {
        if (disposed || !containerRef.current) return
        const style = trailStyle(true)
        style.sources.demnas = {
          type: "raster-dem",
          tiles: [TERRAIN_URL],
          tileSize: 256,
          encoding: "terrarium",
          maxzoom: 14,
          attribution: "DEMNAS, Badan Informasi Geospasial (BIG)",
        }
        const firstOverlay = style.layers.findIndex((layer) => layer.id === "boundary")
        style.layers.splice(
          firstOverlay === -1 ? style.layers.length : firstOverlay,
          0,
          {
            id: "demnas-color",
            type: "color-relief",
            source: "demnas",
            paint: {
              "color-relief-opacity": 0.9,
              "color-relief-color": [
                "interpolate",
                ["linear"],
                ["elevation"],
                -50,
                "#0b3954",
                0,
                "#0f4c3a",
                220,
                "#2f6b3f",
                550,
                "#6d8c4f",
                950,
                "#a39a67",
                1500,
                "#bd9b78",
                2200,
                "#d3c3ad",
                3000,
                "#eee9e2",
                3800,
                "#ffffff",
              ],
            },
          },
          {
            id: "demnas-hillshade",
            type: "hillshade",
            source: "demnas",
            paint: {
              "hillshade-exaggeration": 0.52,
              "hillshade-shadow-color": "#0a1522",
              "hillshade-highlight-color": "#ffe2b8",
              "hillshade-accent-color": "#7c6a4d",
              "hillshade-illumination-direction": 315,
              "hillshade-illumination-anchor": "map",
            },
          },
        )

        const instance = new maplibregl.Map({
          container: containerRef.current,
          style,
          center: [longitude, latitude],
          zoom: 11.4,
          pitch: 64,
          bearing: -18,
          minZoom: 8.5,
          maxZoom: 13,
          maxPitch: 80,
          attributionControl: false,
          dragRotate: true,
          renderWorldCopies: false,
          maxTileCacheSize: 96,
          refreshExpiredTiles: false,
          fadeDuration: 120,
          pixelRatio: Math.min(window.devicePixelRatio || 1, 1.6),
          canvasContextAttributes: { antialias: false, powerPreference: "high-performance" },
          maxBounds: [
            [longitude - 0.9, latitude - 0.9],
            [longitude + 0.9, latitude + 0.9],
          ],
        })
        map = instance
        mapRef.current = instance
        exposeDevMap("three", instance)
        instance.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right")
        instance.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right")
        instance.addControl(new maplibregl.ScaleControl({ maxWidth: 96, unit: "metric" }), "bottom-left")

        instance.on("load", () => {
          installMagmaLayers(instance, { withVolcano: true })
          syncMagmaLayers(instance, hazardRef.current.features, hazardRef.current.on)
          instance.setTerrain({ source: "demnas", exaggeration: 1.35 })
          instance.setSky({
            "sky-color": "#20415f",
            "horizon-color": "#e6a06b",
            "fog-color": "#c99a72",
            "sky-horizon-blend": 0.62,
            "horizon-fog-blend": 0.55,
            "fog-ground-blend": 0.45,
          })
          if (geometry.length > 1) {
            const coordinates = geometry.map(([lat, lon]) => [lon, lat] as [number, number])
            instance.addSource("trail", {
              type: "geojson",
              data: {
                type: "Feature",
                properties: { name },
                geometry: { type: "LineString", coordinates },
              },
            })
            // Casing gelap supaya garis jalur tetap terbaca di atas relief terang.
            instance.addLayer({
              id: "trail-3d-casing",
              type: "line",
              source: "trail",
              layout: { "line-cap": "round", "line-join": "round" },
              paint: { "line-color": "#1b1206", "line-width": 6.5, "line-opacity": 0.55 },
            })
            instance.addLayer({
              id: "trail-3d",
              type: "line",
              source: "trail",
              layout: { "line-cap": "round", "line-join": "round" },
              paint: { "line-color": "#ff7a1a", "line-width": 3.2, "line-dasharray": [1.4, 0.7] },
            })
            instance.addSource("trail-start", {
              type: "geojson",
              data: {
                type: "Feature",
                properties: { label: "Titik awal" },
                geometry: { type: "Point", coordinates: coordinates[0] },
              },
            })
            instance.addLayer({
              id: "trail-start-dot",
              type: "circle",
              source: "trail-start",
              paint: {
                "circle-radius": 5,
                "circle-color": "#f8f9fa",
                "circle-stroke-width": 2,
                "circle-stroke-color": "#e85d04",
              },
            })
            // Bingkai ke seluruh jalur, bukan hanya puncak.
            const bounds = coordinates.reduce(
              (box, coordinate) => box.extend(coordinate),
              new maplibregl.LngLatBounds(coordinates[0], coordinates[0]),
            )
            instance.fitBounds(bounds, { padding: 56, pitch: 62, bearing: -18, maxZoom: 13.2, duration: 0 })
          }
          instance.addSource("summit", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: { type: "Point", coordinates: [longitude, latitude] },
            },
          })
          instance.addLayer({
            id: "summit-dot",
            type: "circle",
            source: "summit",
            paint: {
              "circle-radius": 5,
              "circle-color": "#e85d04",
              "circle-stroke-width": 2,
              "circle-stroke-color": "#f8f9fa",
            },
          })
          setStatus("ready")
        })

        instance.on("error", (event) => {
          const message = String(event.error?.message ?? "")
          if (message.includes("terrain") || message.includes("DEM")) setSource("cadangan terrarium")
          if (!instance.isStyleLoaded()) {
            setStatus("failed")
            onFailRef.current?.()
          }
        })

        const z = 10
        const n = 2 ** z
        const tileX = Math.floor(((longitude + 180) / 360) * n)
        const latRad = (latitude * Math.PI) / 180
        const tileY = Math.floor(((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n)
        fetch(`/api/terrain/demnas/${z}/${tileX}/${tileY}.png`)
          .then((response) => {
            const sourceHeader = response.headers.get("X-Terrain-Source")
            if (sourceHeader) setSource(sourceHeader)
          })
          .catch(() => setSource("sumber terrain tidak diketahui"))
      })
      .catch(() => {
        setStatus("failed")
        onFailRef.current?.()
      })

    return () => {
      disposed = true
      exposeDevMap("three", null)
      mapRef.current = null
      map?.remove()
      map = null
    }
  }, [geometry, latitude, longitude, name])

  useEffect(() => {
    const instance = mapRef.current
    if (!instance || !instance.isStyleLoaded()) return
    syncMagmaLayers(instance, hazardFeatures, hazardOn)
  }, [hazardFeatures, hazardOn])

  return (
    <div className={cn("relative overflow-hidden rounded-lg border border-border bg-map", className)}>
      <div
        ref={containerRef}
        className="!absolute inset-0"
        role="application"
        aria-label={`Visualisasi medan 3D ${name}`}
      />
      <div className="pointer-events-none absolute left-2 top-2 z-10 max-w-[72%] rounded-md border border-white/15 bg-map-deep/85 px-2.5 py-1.5 text-white">
        <p className="flex items-center gap-1.5 text-[0.6875rem] font-medium">
          <MountainSnow className="size-3.5" aria-hidden="true" />
          Visualisasi medan, bukan penilaian medan
        </p>
        <p className="mt-0.5 text-[0.625rem] text-white/60">
          Eksagerasi vertikal 1,35 · {source}
        </p>
      </div>
      {elevationM ? (
        <p className="pointer-events-none absolute bottom-2 right-2 z-10 rounded bg-map-deep/80 px-2 py-1 font-mono text-[0.625rem] text-white/70">
          puncak ± {Math.round(elevationM).toLocaleString("id-ID")} m
        </p>
      ) : null}
      {status === "loading" ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-map/70 text-xs text-white/70">
          Memuat terrain DEMNAS…
        </div>
      ) : null}
      {status === "failed" ? (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-map px-4 text-center text-xs text-white/70">
          <p>Terrain 3D tidak dapat dimuat di perangkat atau jaringan ini.</p>
          <p className="text-white/45">Gunakan peta 2D; data status dan jalur tetap lengkap.</p>
        </div>
      ) : null}
    </div>
  )
}
