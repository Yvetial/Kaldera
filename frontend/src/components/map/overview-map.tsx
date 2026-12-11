import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import type { Map as MapLibreMap } from "maplibre-gl"
import { Layers, LocateFixed, Minus, Plus, RotateCcw } from "lucide-react"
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
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const volcanoesRef = useRef(volcanoes)
  volcanoesRef.current = volcanoes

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
          maxZoom: 10,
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
  }, [schedulePositions, updatePositions])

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
            onClick={() => onSelect(code)}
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
