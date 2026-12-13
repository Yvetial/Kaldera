import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import type { Map as MapLibreMap } from "maplibre-gl"
import { Activity, Layers, LocateFixed, Minus, Plus, RotateCcw } from "lucide-react"
import { cn } from "@/lib/utils"
import type { HazardFeature, VolcanoSummary } from "@/types/api"
import { overviewStyle } from "@/maps/styles"
import { levelColor } from "@/lib/status"
import { exposeDevMap } from "@/lib/dev-hooks"
import { installMagmaLayers, syncMagmaLayers } from "@/maps/magma-layers"
import { MagmaLayerLegend } from "@/components/map/magma-layer-control"
import { loadMapLibre } from "@/maps/maplibre"

type Anchor = { x: number; y: number; width: number; height: number }

type OverviewMapProps = {
  volcanoes: VolcanoSummary[]
  selectedCode: string | null
  planMountains?: Set<string>
  onSelect: (code: string) => void
  onHover: (code: string | null) => void
  onAnchor: (anchor: Anchor | null) => void
  focusBounds?: [[number, number], [number, number]]
  /** Fitur MAGMA (gempa/gerakan tanah) yang bisa dinyalakan pengguna. */
  hazardFeatures?: HazardFeature[]
  hazardOn?: boolean
  onToggleHazard?: (next: boolean) => void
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
  hazardFeatures = [],
  hazardOn = false,
  onToggleHazard,
  className,
}: OverviewMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const frameRef = useRef<number | null>(null)
  const markerRefs = useRef(new Map<string, HTMLButtonElement>())
  const cursorRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [labelsOn, setLabelsOn] = useState(true)
  const [hovered, setHovered] = useState<string | null>(null)
  const [labelAll, setLabelAll] = useState(false)
  const volcanoesRef = useRef(volcanoes)
  volcanoesRef.current = volcanoes
  const selectedRef = useRef(selectedCode)
  selectedRef.current = selectedCode
  const failedRef = useRef(failed)
  failedRef.current = failed
  const readyRef = useRef(ready)
  readyRef.current = ready
  const onAnchorRef = useRef(onAnchor)
  onAnchorRef.current = onAnchor
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const onHoverRef = useRef(onHover)
  onHoverRef.current = onHover
  const hoveredRef = useRef<string | null>(null)
  /** Waktu kirim anchor terakhir; kartu tidak perlu ikut 60 fps saat pan. */
  const anchorAtRef = useRef(0)

  /**
   * Posisi marker ditulis langsung ke style tiap frame, bukan lewat state React.
   * Pan/zoom jadi tidak memicu render 69 tombol per frame.
   */
  const updatePositions = useCallback(() => {
    frameRef.current = null
    const node = containerRef.current
    if (!node) return
    const map = mapRef.current
    const canProject = Boolean(map && readyRef.current)
    if (!canProject && !failedRef.current) return

    const width = node.clientWidth
    const height = node.clientHeight
    for (const volcano of volcanoesRef.current) {
      const element = markerRefs.current.get(volcano.code)
      if (!element) continue
      const point = canProject
        ? map!.project([volcano.longitude, volcano.latitude])
        : fallbackPosition(volcano.latitude, volcano.longitude, width, height)
      element.style.transform = `translate3d(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px, 0) translate(-50%, -50%)`
      element.style.visibility = "visible"
    }

    const focus = selectedRef.current ?? hoveredRef.current
    if (!focus) return
    const volcano = volcanoesRef.current.find((item) => item.code === focus)
    if (!volcano) {
      onAnchorRef.current(null)
      return
    }
    const now = performance.now()
    if (now - anchorAtRef.current < 80) return
    anchorAtRef.current = now
    const point = canProject
      ? map!.project([volcano.longitude, volcano.latitude])
      : fallbackPosition(volcano.latitude, volcano.longitude, width, height)
    onAnchorRef.current({ x: point.x, y: point.y, width, height })
  }, [])

  /** Laporkan posisi layar satu gunung ke pemanggil agar kartu menempel di titiknya. */
  const reportAnchor = useCallback((code: string | null) => {
    const map = mapRef.current
    const node = containerRef.current
    const volcano = code ? volcanoesRef.current.find((item) => item.code === code) : null
    if (!node || !volcano) {
      onAnchorRef.current(null)
      return
    }
    const width = node.clientWidth
    const height = node.clientHeight
    // Saat peta gagal dimuat, penanda digambar dengan proyeksi cadangan. Kartu
    // harus tetap menempel di titik yang sama; tanpa ini hover mati total
    // padahal penanda masih terlihat.
    const point =
      map && readyRef.current
        ? map.project([volcano.longitude, volcano.latitude])
        : fallbackPosition(volcano.latitude, volcano.longitude, width, height)
    anchorAtRef.current = performance.now()
    onAnchorRef.current({ x: point.x, y: point.y, width, height })
  }, [])


  /**
   * Lapisan MAGMA (gempa + gerakan tanah). Warna hanya untuk paint MapLibre;
   * tidak dipakai sebagai status gunung. Radius mengikuti magnitudo.
   */
  const installHazardLayers = useCallback((map: MapLibreMap) => {
    installMagmaLayers(map)
  }, [])

  const schedulePositions = useCallback(() => {
    if (frameRef.current !== null) return
    frameRef.current = window.requestAnimationFrame(updatePositions)
  }, [updatePositions])

  useEffect(() => {
    let disposed = false
    let map: MapLibreMap | null = null

    loadMapLibre()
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
        exposeDevMap("map", map)

        const clampToIndonesia = () => {
          if (!map) return
          const camera = map.cameraForBounds(INDONESIA_BOUNDS, { padding: 24 })
          if (camera?.zoom) map.setMinZoom(Math.max(2.4, camera.zoom))
        }

        map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: "metric" }), "bottom-left")
        map.on("load", () => {
          if (disposed) return
          clampToIndonesia()
          readyRef.current = true
          setReady(true)
          installHazardLayers(map!)
          updatePositions()
        })
        map.on("resize", clampToIndonesia)
        map.on("move", schedulePositions)
        map.on("zoom", () => {
          schedulePositions()
          const next = map!.getZoom() >= 5.4
          setLabelAll((previous) => (previous === next ? previous : next))
        })
        map.on("resize", schedulePositions)
        const nearest = (point: { x: number; y: number }, maxDistance: number) => {
          let best: string | null = null
          let bestDistance = maxDistance
          for (const volcano of volcanoesRef.current) {
            const projected = map!.project([volcano.longitude, volcano.latitude])
            const distance = Math.hypot(projected.x - point.x, projected.y - point.y)
            if (distance < bestDistance) {
              best = volcano.code
              bestDistance = distance
            }
          }
          return best
        }
        map.on("click", (event) => {
          if (!readyRef.current) return
          const code = nearest(event.point, 30)
          if (!code) return
          // Isi anchor lebih dulu supaya kartu langsung muncul di samping titik,
          // bukan sempat tampil di pojok kiri atas lalu meloncat.
          reportAnchor(code)
          onSelectRef.current(code)
        })
        map.on("mousemove", (event) => {
          if (!readyRef.current) return
          const code = nearest(event.point, 18)
          if (code === hoveredRef.current) return
          hoveredRef.current = code
          setHovered(code)
          onHoverRef.current(code)
          map!.getCanvas().style.cursor = code ? "pointer" : ""

          // Kartu selalu menempel pada gunung yang ditampilkan: pilihan (pinned)
          // menang atas hover, jadi kursor yang menjauh tidak memindahkan kartu.
          const focus = selectedRef.current ?? code
          if (focus) reportAnchor(focus)
          else if (!selectedRef.current) onAnchorRef.current(null)
        })
        map.on("mouseout", () => {
          if (!hoveredRef.current) return
          hoveredRef.current = null
          setHovered(null)
          onHoverRef.current(null)
          map!.getCanvas().style.cursor = ""
        })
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
  }, [installHazardLayers, schedulePositions, updatePositions])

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
      map.fitBounds(focusBounds, { padding: 24, duration: 900, maxZoom: 7.4 })
    }, 60)
    return () => window.clearTimeout(timer)
  }, [ready, focusBounds])

  useEffect(() => {
    if (!selectedCode) {
      onAnchorRef.current(null)
      return
    }
    const map = mapRef.current
    const node = containerRef.current
    const volcano = volcanoesRef.current.find((item) => item.code === selectedCode)
    if (!map || !node || !readyRef.current || !volcano) {
      onAnchorRef.current(null)
      return
    }
    const point = map.project([volcano.longitude, volcano.latitude])
    onAnchorRef.current({ x: point.x, y: point.y, width: node.clientWidth, height: node.clientHeight })
  }, [selectedCode])

  // Lapisan MAGMA: sumber GeoJSON tetap ada, visibilitas + data diperbarui
  // tanpa membangun ulang peta.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    syncMagmaLayers(map, hazardFeatures, hazardOn)
  }, [ready, hazardOn, hazardFeatures])

  useEffect(() => {
    if (failed) updatePositions()
  }, [failed, updatePositions])

  const active = hovered ?? selectedCode

  return (
    <div className={cn("relative isolate overflow-hidden bg-map", className)}>
      <div
        ref={containerRef}
        className="!absolute inset-0"
        aria-label="Peta Indonesia"
        role="application"
        onMouseMove={(event) => {
          const hint = cursorRef.current
          if (!hint) return
          hint.style.transform = `translate3d(${event.nativeEvent.offsetX + 16}px, ${event.nativeEvent.offsetY + 16}px, 0)`
        }}
        onMouseLeave={() => {
          const hint = cursorRef.current
          if (hint) hint.style.transform = "translate3d(-9999px, -9999px, 0)"
        }}
      />

      {failed ? (
        <div className="pointer-events-none absolute inset-0 map-grain">
          <div className="absolute inset-0 opacity-40 [background-image:linear-gradient(to_right,var(--map-line)_1px,transparent_1px),linear-gradient(to_bottom,var(--map-line)_1px,transparent_1px)] [background-size:12.5%_16.6%]" />
          <p className="absolute bottom-4 left-3 rounded bg-map-deep/85 px-2 py-1 text-[0.6875rem] text-white/65">
            Peta tidak dapat dimuat. Penanda memakai posisi perkiraan.
          </p>
        </div>
      ) : null}

      {volcanoes.map((volcano) => {
        const isActive = selectedCode === volcano.code
        const isHot = active === volcano.code
        const hasPlan = planMountains?.has(volcano.name) ?? false
        return (
          <button
            key={volcano.code}
            ref={(node) => {
              if (node) markerRefs.current.set(volcano.code, node)
              else markerRefs.current.delete(volcano.code)
            }}
            type="button"
            aria-label={`${volcano.name}, ${volcano.level_label}`}
            aria-pressed={isActive}
            className={cn(
              "group absolute left-0 top-0 z-10 flex size-11 items-center justify-center rounded-full outline-none",
              "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-map",
            )}
            style={{ visibility: "hidden", willChange: "transform", pointerEvents: failed ? "auto" : "none" }}
            onFocus={() => {
              // Kartu butuh anchor; tanpa ini fokus/hover tidak menampilkan apa pun.
              reportAnchor(volcano.code)
              setHovered(volcano.code)
              onHover(volcano.code)
            }}
            onBlur={() => {
              setHovered(null)
              onHover(null)
            }}
            onClick={() => {
              // Jalur keyboard (Enter/Space) tidak melewati handler peta, jadi
              // anchor diisi di sini juga agar kartu tidak muncul di kiri atas.
              reportAnchor(volcano.code)
              onSelect(volcano.code)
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
              className={cn("relative flex size-7 items-center justify-center sm:size-9", failed && "pointer-events-auto")}
              onMouseEnter={() => {
                // Peta yang berjalan menangani hover sendiri lewat layer.
                if (!failed) return
                reportAnchor(volcano.code)
                setHovered(volcano.code)
                onHover(volcano.code)
              }}
              onMouseLeave={() => {
                if (!failed) return
                setHovered(null)
                onHover(null)
              }}
            >
              {/* Penanda gunung: segitiga berwarna level MAGMA terbaru. */}
              <svg
                aria-hidden="true"
                viewBox="0 0 18 16"
                className={cn(
                  "relative size-[18px] overflow-visible transition-transform sm:size-[22px]",
                  isHot && "scale-110",
                )}
              >
                <path
                  d="M9 1.6 16.7 14.4H1.3Z"
                  fill={levelColor(volcano.level)}
                  stroke={isHot ? "var(--primary)" : "rgba(255,255,255,.85)"}
                  strokeWidth={isHot ? 2.6 : 1.8}
                  strokeLinejoin="round"
                  style={{ filter: "drop-shadow(0 1px 2px rgba(3,8,11,.85))" }}
                />
              </svg>
              {hasPlan ? (
                <span className="absolute -right-0.5 -top-0.5 size-2 rounded-full border border-map bg-pine" />
              ) : null}
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute left-1/2 top-[calc(100%-10px)] -translate-x-1/2 whitespace-nowrap rounded bg-map-deep/88 px-1.5 py-0.5 text-[0.625rem] font-medium text-white/85 transition-opacity",
                isHot || labelAll || volcano.level >= 3
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
              )}
            >
              {volcano.name}
            </span>
          </button>
        )
      })}

      {/* Hint mengikuti kursor saat idle; posisi ditulis langsung agar tidak render per gerakan */}
      {!active && !failed ? (
        <div
          ref={cursorRef}
          className="pointer-events-none absolute left-0 top-0 z-20 hidden rounded-md border border-white/15 bg-map-deep/90 px-2 py-1 text-[0.625rem] text-white/70 shadow-lg lg:block"
          style={{ transform: "translate3d(-9999px, -9999px, 0)" }}
        >
          Klik gunung untuk detail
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
          label={hazardOn ? "Sembunyikan lapisan MAGMA" : "Tampilkan lapisan MAGMA (gempa & gerakan tanah)"}
          pressed={hazardOn}
          onClick={() => onToggleHazard?.(!hazardOn)}
        >
          <Activity className="size-4" aria-hidden="true" />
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

      {/*
        Legenda lapisan MAGMA. Di ponsel panel "Peta cuaca & medan" disembunyikan,
        jadi legenda mengambang ini yang menjelaskan warna; di layar lebar
        (`sm:` ke atas) legenda dipindah ke panel tersebut agar tidak tertutup.
      */}
      {hazardOn ? (
        <MagmaLayerLegend tone="map" className="absolute bottom-12 left-3 z-20 w-[172px] sm:hidden" />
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
        "flex size-11 items-center justify-center rounded-full sm:size-9 border border-white/12 bg-map-deep/85 text-white/75 shadow-lg backdrop-blur transition-colors hover:bg-map-deep hover:text-white",
        pressed ? "text-white" : null,
        className,
      )}
    >
      {children}
    </button>
  )
}
