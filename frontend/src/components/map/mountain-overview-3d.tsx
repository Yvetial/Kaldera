import { useEffect, useRef, useState } from "react"
import type { Map as MapLibreMap } from "maplibre-gl"
import { MountainSnow } from "lucide-react"
import { cn } from "@/lib/utils"
import { trailStyle } from "@/maps/styles"

type MountainOverview3DProps = {
  latitude: number
  longitude: number
  name: string
  elevationM: number | null
  geometry?: [number, number][]
  className?: string
  onFail?: () => void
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
}: MountainOverview3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading")
  const [source, setSource] = useState("DEMNAS, BIG")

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
        style.layers.splice(1, 0, {
          id: "demnas-hillshade",
          type: "hillshade",
          source: "demnas",
          paint: {
            "hillshade-exaggeration": 0.35,
            "hillshade-shadow-color": "#081018",
            "hillshade-highlight-color": "#4d5f58",
            "hillshade-accent-color": "#25352f",
          },
        })

        const instance = new maplibregl.Map({
          container: containerRef.current,
          style,
          center: [longitude, latitude],
          zoom: 12,
          pitch: 62,
          bearing: -18,
          maxPitch: 75,
          attributionControl: false,
          dragRotate: true,
          canvasContextAttributes: { antialias: true },
        })
        map = instance
        instance.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right")
        instance.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right")
        instance.addControl(new maplibregl.ScaleControl({ maxWidth: 96, unit: "metric" }), "bottom-left")

        instance.on("load", () => {
          instance.setTerrain({ source: "demnas", exaggeration: 1.0 })
          instance.setSky({
            "sky-color": "#0a141c",
            "horizon-color": "#182832",
            "fog-color": "#0a141c",
            "sky-horizon-blend": 0.8,
            "horizon-fog-blend": 0.7,
            "fog-ground-blend": 0.4,
          })
          if (geometry.length > 1) {
            instance.addSource("trail", {
              type: "geojson",
              data: {
                type: "Feature",
                properties: { name },
                geometry: {
                  type: "LineString",
                  coordinates: geometry.map(([lat, lon]) => [lon, lat]),
                },
              },
            })
            instance.addLayer({
              id: "trail-3d",
              type: "line",
              source: "trail",
              paint: { "line-color": "#ff6a2c", "line-width": 2.4, "line-dasharray": [1.2, 0.9] },
            })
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
              "circle-color": "#ff6a2c",
              "circle-stroke-width": 2,
              "circle-stroke-color": "#f8f5ec",
            },
          })
          setStatus("ready")
        })

        instance.on("error", (event) => {
          const message = String(event.error?.message ?? "")
          if (message.includes("terrain") || message.includes("DEM")) setSource("cadangan terrarium")
          if (!instance.isStyleLoaded()) {
            setStatus("failed")
            onFail?.()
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
        onFail?.()
      })

    return () => {
      disposed = true
      map?.remove()
      map = null
    }
  }, [geometry, latitude, longitude, name, onFail])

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
          Eksagerasi vertikal 1,0 · {source}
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
