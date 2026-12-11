import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import type { Map as MapLibreMap } from "maplibre-gl"
import { Layers, LocateFixed, Minus, MountainSnow, Plus, RotateCcw } from "lucide-react"
import { cn } from "@/lib/utils"
import type { VolcanoSummary } from "@/types/api"
import { overviewStyle } from "@/maps/styles"

type Anchor = { x: number; y: number; width: number; height: number }

type OverviewMapProps = {
  volcanoes: VolcanoSummary[]
  selectedCode: string | null
  planMountains?: Set<string>
  onSelect: (code: string) => void
  onHover: (code: string | null) => void
  onAnchor: (anchor: Anchor | null) => void
  focusBounds?: [[number, number], [number, number]]
  className?: string
}

/** Batas tampilan: KALDERA hanya untuk Indonesia. Zoom-out tidak boleh lebih jauh dari ini. */
const INDONESIA_BOUNDS: [[number, number], [number, number]] = [
  [94.5, -11.5],
  [141.5, 6.5],
]
const MAX_BOUNDS: [[number, number], [number, number]] = [
  [88, -18],
  [148, 12],
]

/** Relief 3D memakai tile terrarium dari proxy backend (DEMNAS, BIG). */
const TERRAIN_SOURCE = {
  type: "raster-dem" as const,
  tiles: ["/api/terrain/demnas/{z}/{x}/{y}.png"],
  tileSize: 256,
  encoding: "terrarium" as const,
  maxzoom: 14,
  attribution: "DEMNAS, Badan Informasi Geospasial (BIG)",
}
const TERRAIN_MIN_ZOOM = 5.2

function mercator(lat: number) {
  return Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
}

function fallbackPosition(lat: number, lon: number, width: number, height: number) {
  const [[minLon, minLat], [maxLon, maxLat]] = INDONESIA_BOUNDS
  const x = ((lon - minLon) / (maxLon - minLon)) * width
  const top = mercator(maxLat)
  const bottom = mercator(minLat)
  const y = ((top - mercator(lat)) / (top - bottom)) * height
  return { x, y }
}

export function OverviewMap({
  volcanoes,
  selectedCode,
  planMountains,
  onSelect,
  onHover,
  onAnchor,
  focusBounds,
  className,
}: OverviewMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const frameRef = useRef<number | null>(null)
  const [projected, setProjected] = useState<Record<string, { x: number; y: number }>>({})
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [labelsOn, setLabelsOn] = useState(true)
  const [relief, setRelief] = useState(false)
  const [reliefFailed, setReliefFailed] = useState(false)
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const volcanoesRef = useRef(volcanoes)
  volcanoesRef.current = volcanoes
  const reliefRef = useRef(relief)
  reliefRef.current = relief
  const selectedRef = useRef(selectedCode)
  selectedRef.current = selectedCode

  const updatePositions = useCallback(() => {
    frameRef.current = null
    const map = mapRef.current
    const node = containerRef.current
    if (!map || !node || !map.isStyleLoaded()) return
    const next: Record<string, { x: number; y: number }> = {}
    for (const volcano of volcanoesRef.current) {
      const point = map.project([volcano.longitude, volcano.latitude])
      next[volcano.code] = { x: point.x, y: point.y }
    }
    setProjected(next)
  }, [])

  const schedulePositions = useCallback(() => {
    if (frameRef.current !== null) return
    frameRef.current = window.requestAnimationFrame(updatePositions)
  }, [updatePositions])

  /** Terrain hanya dipasang saat relief aktif dan zoom cukup untuk tile DEMNAS. */
  const applyRelief = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const active = reliefRef.current && map.getZoom() >= TERRAIN_MIN_ZOOM
    try {
      if (active) {
        if (!map.getSource("demnas")) map.addSource("demnas", TERRAIN_SOURCE)
        if (!map.getTerrain()) map.setTerrain({ source: "demnas", exaggeration: 1.1 })
      } else if (map.getTerrain()) {
        map.setTerrain(null)
      }
    } catch {
      // Style belum siap; zoomend/moveend berikutnya akan mencoba lagi.
    }
  }, [])

  const focus3D = useCallback((code: string) => {
    const map = mapRef.current
    if (!map || !reliefRef.current) return
    const volcano = volcanoesRef.current.find((item) => item.code === code)
    if (!volcano) return
    map.flyTo({
      center: [volcano.longitude, volcano.latitude],
      zoom: 11.2,
      pitch: 58,
      bearing: -18,
      duration: 1500,
    })
    map.once("moveend", applyRelief)
  }, [applyRelief])

  useEffect(() => {
    let disposed = false
    let map: MapLibreMap | null = null

    import("maplibre-gl")
      .then((maplibregl) => {
        if (disposed || !containerRef.current) return

        map = new maplibregl.Map({
          container: containerRef.current,
          style: overviewStyle(true),
          bounds: INDONESIA_BOUNDS,
          fitBoundsOptions: { padding: 24 },
          attributionControl: false,
          maxBounds: MAX_BOUNDS,
          maxZoom: 13,
          maxPitch: 70,
          minZoom: 2.6,
          renderWorldCopies: false,
          dragRotate: false,
          pitchWithRotate: false,
        })
        mapRef.current = map
        if (import.meta.env.DEV) (window as unknown as { __kalderaMap?: MapLibreMap }).__kalderaMap = map

        const clampToIndonesia = () => {
          if (!map) return
          const camera = map.cameraForBounds(INDONESIA_BOUNDS, { padding: 0 })
          if (camera?.zoom) map.setMinZoom(Math.max(2.4, camera.zoom))
        }

        map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: "metric" }), "bottom-left")
        map.on("load", () => {
          if (disposed) return
          clampToIndonesia()
          setReady(true)
          updatePositions()
        })
        map.on("resize", clampToIndonesia)
        map.on("move", schedulePositions)
        map.on("zoom", schedulePositions)
        map.on("zoomend", applyRelief)
        map.on("resize", schedulePositions)
        map.on("error", () => {
          if (!map?.isStyleLoaded()) setFailed(true)
        })
      })
      .catch(() => setFailed(true))

    return () => {
      disposed = true
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current)
      map?.remove()
      mapRef.current = null
    }
  }, [applyRelief, schedulePositions, updatePositions])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    applyRelief()
    if (!relief) {
      map.easeTo({ pitch: 0, duration: 450 })
      return
    }
    const target =
      volcanoesRef.current.find((item) => item.code === selectedRef.current) ??
      volcanoesRef.current[0]
    if (target && map.getZoom() < TERRAIN_MIN_ZOOM) {
      // Dari tampilan Indonesia, langsung dekati gunung agar relief terlihat.
      map.flyTo({
        center: [target.longitude, target.latitude],
        zoom: 9.5,
        pitch: 55,
        duration: 1400,
      })
      map.once("moveend", applyRelief)
    } else {
      map.easeTo({ pitch: 55, duration: 750 })
    }
    map.setSky({
      "sky-color": "#0a141c",
      "horizon-color": "#182832",
      "fog-color": "#0a141c",
      "sky-horizon-blend": 0.8,
      "horizon-fog-blend": 0.7,
      "fog-ground-blend": 0.4,
    })

    let failures = 0
    const onError = (event: unknown) => {
      if ((event as { sourceId?: string }).sourceId !== "demnas") return
      failures += 1
      if (failures >= 3) {
        setReliefFailed(true)
        setRelief(false)
      }
    }
    map.on("error", onError)
    return () => {
      map.off("error", onError)
    }
  }, [applyRelief, ready, relief])

  useEffect(() => {
    if (ready) {
      schedulePositions()
      const timer = window.setTimeout(schedulePositions, 350)
      return () => window.clearTimeout(timer)
    }
  }, [ready, volcanoes, schedulePositions])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !focusBounds) return
    const timer = window.setTimeout(() => {
      map.fitBounds(focusBounds, { padding: 40, duration: 900, maxZoom: 7.4 })
    }, 60)
    return () => window.clearTimeout(timer)
  }, [ready, focusBounds])

  useEffect(() => {
    if (!selectedCode) {
      onAnchor(null)
      return
    }
    const point = projected[selectedCode]
    const node = containerRef.current
    if (!point || !node) {
      onAnchor(null)
      return
    }
    onAnchor({ x: point.x, y: point.y, width: node.clientWidth, height: node.clientHeight })
  }, [selectedCode, projected, onAnchor])

  const fallbackPoints = useMemo(() => {
    const node = containerRef.current
    if (!failed || !node) return {}
    const result: Record<string, { x: number; y: number }> = {}
    for (const volcano of volcanoes) {
      result[volcano.code] = fallbackPosition(volcano.latitude, volcano.longitude, node.clientWidth, node.clientHeight)
    }
    return result
  }, [failed, volcanoes])

  const positions = failed ? fallbackPoints : projected
  const active = hovered ?? selectedCode

  return (
    <div className={cn("relative isolate overflow-hidden bg-map", className)}>
      <div
        ref={containerRef}
        className="!absolute inset-0"
        aria-label="Peta Indonesia"
        role="application"
        onMouseMove={(event) => setCursor({ x: event.nativeEvent.offsetX, y: event.nativeEvent.offsetY })}
        onMouseLeave={() => setCursor(null)}
      />

      {failed ? (
        <div className="pointer-events-none absolute inset-0 map-grain">
          <div className="absolute inset-0 opacity-40 [background-image:linear-gradient(to_right,var(--map-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--map-line)_1px,transparent_1px)] [background-size:12.5%_16.6%]" />
          <p className="absolute bottom-4 left-3 rounded bg-map-deep/85 px-2 py-1 text-[0.6875rem] text-white/65">
            Peta tile tidak tersedia. Marker memakai proyeksi ringkas, bukan peta topografi.
          </p>
        </div>
      ) : null}

      {Object.entries(positions).map(([code, point]) => {
        const volcano = volcanoes.find((item) => item.code === code)
        if (!volcano) return null
        const isActive = selectedCode === code
        const isHot = active === code
        const hasPlan = planMountains?.has(volcano.name) ?? false
        return (
          <button
            key={code}
            type="button"
            aria-label={`${volcano.name}, ${volcano.level_label}`}
            aria-pressed={isActive}
            className={cn(
              "group absolute z-10 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full outline-none",
              "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-map",
            )}
            style={{ left: point.x, top: point.y }}
            onMouseEnter={() => {
              setHovered(code)
              onHover(code)
            }}
            onMouseLeave={() => {
              setHovered(null)
              onHover(null)
            }}
            onFocus={() => {
              setHovered(code)
              onHover(code)
            }}
            onBlur={() => {
              setHovered(null)
              onHover(null)
            }}
            onClick={() => {
              focus3D(code)
              onSelect(code)
            }}
          >
            {isHot ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -inset-6 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, color-mix(in srgb, var(--primary) 34%, transparent) 0%, color-mix(in srgb, var(--primary) 12%, transparent) 45%, transparent 72%)",
                }}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                "relative flex size-4 items-center justify-center rounded-full border-2 transition-colors",
                isHot
                  ? "border-primary bg-primary shadow-[0_0_0_3px_rgba(6,15,22,0.75)]"
                  : "border-white/60 bg-map-deep/80 shadow-[0_0_0_3px_rgba(6,15,22,0.55)]",
              )}
            >
              {hasPlan ? (
                <span className="absolute -right-1.5 -top-1.5 size-2 rounded-full border border-map bg-pine" />
              ) : null}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute left-1/2 top-[calc(100%-10px)] -translate-x-1/2 whitespace-nowrap rounded bg-map-deep/88 px-1.5 py-0.5 text-[0.625rem] font-medium text-white/85 transition-opacity",
                isHot ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
              )}
            >
              {volcano.name}
            </span>
          </button>
        )
      })}

      {/* Hint mengikuti kursor saat idle */}
      {cursor && !active && !failed ? (
        <div
          className="pointer-events-none absolute z-20 hidden -translate-y-1 rounded-md border border-white/15 bg-map-deep/90 px-2 py-1 text-[0.625rem] text-white/70 shadow-lg lg:block"
          style={{ left: cursor.x + 16, top: cursor.y + 16 }}
        >
          Hover gunung untuk ringkasan · Klik untuk detail
        </div>
      ) : null}

      {/* Kontrol peta */}
      <div className="absolute bottom-12 right-3 z-20 flex flex-col gap-1.5">
        <MapButton label="Perbesar peta" onClick={() => mapRef.current?.zoomIn()}>
          <Plus className="size-4" aria-hidden="true" />
        </MapButton>
        <MapButton label="Perkecil peta" onClick={() => mapRef.current?.zoomOut()}>
          <Minus className="size-4" aria-hidden="true" />
        </MapButton>
        <MapButton
          label="Kembali ke Indonesia"
          className="hidden sm:flex"
          onClick={() => mapRef.current?.fitBounds(INDONESIA_BOUNDS, { padding: 24, duration: 700 })}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
        </MapButton>
        <MapButton
          label="Pusatkan ke lokasi saya"
          onClick={() => {
            const map = mapRef.current
            if (!map || !navigator.geolocation) return
            navigator.geolocation.getCurrentPosition(
              (position) => {
                map.flyTo({ center: [position.coords.longitude, position.coords.latitude], zoom: 7, duration: 900 })
              },
              () => undefined,
              { enableHighAccuracy: true, timeout: 8000 },
            )
          }}
        >
          <LocateFixed className="size-4" aria-hidden="true" />
        </MapButton>
        <MapButton
          className="hidden sm:flex"
          label={relief ? "Matikan relief 3D" : "Aktifkan relief 3D"}
          pressed={relief}
          onClick={() => setRelief((value) => !value)}
        >
          <MountainSnow className="size-4" aria-hidden="true" />
        </MapButton>
        <MapButton
          className="hidden sm:flex"
          label={labelsOn ? "Sembunyikan label tempat" : "Tampilkan label tempat"}
          pressed={labelsOn}
          onClick={() => {
            const next = !labelsOn
            setLabelsOn(next)
            mapRef.current?.setLayoutProperty("place-labels", "visibility", next ? "visible" : "none")
          }}
        >
          <Layers className="size-4" aria-hidden="true" />
        </MapButton>
      </div>

      {relief ? (
        <p className="pointer-events-none absolute bottom-3 right-3 z-20 rounded bg-map-deep/85 px-2 py-1 text-[0.5625rem] text-white/60">
          Relief 3D · DEMNAS, BIG
        </p>
      ) : null}
      {reliefFailed ? (
        <p className="pointer-events-none absolute bottom-3 right-3 z-20 rounded bg-map-deep/90 px-2 py-1 text-[0.5625rem] text-status-2">
          Relief 3D tidak tersedia · periksa koneksi backend
        </p>
      ) : null}
    </div>
  )
}

function MapButton({
  label,
  pressed,
  onClick,
  className,
  children,
}: {
  label: string
  pressed?: boolean
  onClick: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "flex size-9 items-center justify-center rounded-full border border-white/12 bg-map-deep/85 text-white/75 shadow-lg backdrop-blur transition-colors hover:bg-map-deep hover:text-white",
        pressed ? "text-white" : null,
        className,
      )}
    >
      {children}
    </button>
  )
}
