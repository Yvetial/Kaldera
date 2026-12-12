import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { Bell, CloudSun, Menu, Route, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useApi } from "@/hooks/use-api"
import { useMediaQuery } from "@/hooks/use-media-query"
import { loadVolcanoIndex } from "@/services/volcanoes"
import { listAlerts } from "@/services/alerts"
import { loadConditions } from "@/services/trails"
import { loadVolcanoAnalysis } from "@/services/analysis"
import { useMagmaLayer } from "@/hooks/use-magma-layer"
import { MagmaLayerLegend } from "@/components/map/magma-layer-control"
import { listSavedPlans } from "@/lib/plan-store"
import { levelMeta, weatherMeta } from "@/lib/status"
import { formatRelative } from "@/lib/format"
import { useOnlineStatus } from "@/hooks/use-online"
import { BrandMark } from "@/components/shared/brand"
import { OverviewMap } from "@/components/map/overview-map"
import { VolcanoHoverCard } from "@/components/volcano/volcano-hover-card"
import { LoadingBlock } from "@/components/shared/feedback"
import type { Conditions, VolcanoAnalysis } from "@/types/api"

type Anchor = { x: number; y: number; width: number; height: number }

const REGIONS = [
  { key: "semua", label: "Semua" },
  { key: "jawa", label: "Jawa" },
  { key: "sumatra", label: "Sumatra" },
  { key: "bali-nusa-tenggara", label: "Bali & Nusa Tenggara" },
  { key: "sulawesi", label: "Sulawesi" },
  { key: "maluku-papua", label: "Maluku & Papua" },
] as const

type RegionKey = (typeof REGIONS)[number]["key"]

const REGION_BOUNDS: Record<RegionKey, [[number, number], [number, number]]> = {
  semua: [
    [94.5, -11.5],
    [141.5, 6.5],
  ],
  jawa: [
    [105.0, -9.2],
    [115.9, -5.4],
  ],
  sumatra: [
    [94.8, -6.4],
    [107.2, 6.2],
  ],
  "bali-nusa-tenggara": [
    [114.3, -11.2],
    [125.3, -7.9],
  ],
  sulawesi: [
    [118.6, -6.1],
    [125.4, 1.9],
  ],
  "maluku-papua": [
    [125.4, -9.6],
    [141.3, 0.6],
  ],
}

function regionOf(province: string | null): RegionKey {
  const p = (province ?? "").toLowerCase()
  if (/jawa|yogyakarta|banten|jakarta/.test(p)) return "jawa"
  if (/sumatera|aceh|lampung|bengkulu|jambi|riau/.test(p)) return "sumatra"
  if (/bali|nusa tenggara/.test(p)) return "bali-nusa-tenggara"
  if (/sulawesi|gorontalo/.test(p)) return "sulawesi"
  if (/maluku|papua/.test(p)) return "maluku-papua"
  return "semua"
}

export function HomePage() {
  const state = useApi("volcano-index", (signal) => loadVolcanoIndex(signal))
  const alerts = useApi("home-alerts", (signal) => listAlerts({ limit: 20 }, signal))
  const { online } = useOnlineStatus()
  const activeAlerts = (alerts.data?.data ?? []).filter((alert) => !alert.expired).length
  const [selected, setSelected] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [query, setQuery] = useState("")
  const [region, setRegion] = useState<RegionKey>("semua")
  const [listOpen, setListOpen] = useState(false)
  const [conditions, setConditions] = useState<Conditions | null>(null)
  const [analysisFor, setAnalysisFor] = useState<{ code: string; data: VolcanoAnalysis | null } | null>(null)
  const [hazardOn, setHazardOn] = useState(false)
  const closeTimer = useRef<number | null>(null)
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const searchRef = useRef<HTMLInputElement>(null)

  const volcanoes = useMemo(() => state.data?.volcanoes ?? [], [state.data])
  const trailCounts = state.data?.trailCounts ?? new Map<string, number>()
  const planMountains = useMemo(() => new Set(listSavedPlans().map((plan) => plan.mountain)), [])

  const trailList = useMemo(() => state.data?.trails ?? [], [state.data])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return volcanoes.filter((volcano) => {
      if (region !== "semua" && regionOf(volcano.province) !== region) return false
      if (!needle) return true
      const matchesTrail = trailList.some(
        (trail) => trail.magma_code === volcano.code && trail.name.toLowerCase().includes(needle),
      )
      return (
        matchesTrail ||
        volcano.name.toLowerCase().includes(needle) ||
        volcano.code.toLowerCase().includes(needle) ||
        (volcano.province ?? "").toLowerCase().includes(needle)
      )
    })
  }, [volcanoes, trailList, query, region])

  const activeCode = pinned ?? hovered ?? selected
  const activeVolcano = activeCode ? volcanoes.find((item) => item.code === activeCode) ?? null : null

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])

  useEffect(() => {
    const trailId = state.data?.trails?.[0]?.id
    if (!trailId) return
    const controller = new AbortController()
    loadConditions(trailId, { hours: 3 }, controller.signal)
      .then((payload) => setConditions(payload))
      .catch(() => setConditions(null))
    return () => controller.abort()
  }, [state.data?.trails])

  const handleSelect = useCallback((code: string) => {
    setSelected(code)
    setPinned(code)
  }, [])

  const scheduleClose = useCallback(() => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => {
      setHovered(null)
      if (!pinned) setSelected(null)
    }, 200)
  }, [pinned])

  const keepOpen = useCallback(() => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current)
  }, [])


  useEffect(() => {
    if (!activeVolcano) return
    const code = activeVolcano.code
    const controller = new AbortController()
    loadVolcanoAnalysis(code, { hours: 6, signal: controller.signal })
      .then((payload) => {
        if (!controller.signal.aborted) setAnalysisFor({ code, data: payload })
      })
      .catch(() => {
        if (!controller.signal.aborted) setAnalysisFor({ code, data: null })
      })
    return () => controller.abort()
  }, [activeVolcano])

  // Diturunkan dari state, bukan state terpisah, agar tidak perlu setState sinkron
  // di dalam effect saat gunung aktif berganti.
  const analysis = analysisFor && analysisFor.code === activeVolcano?.code ? analysisFor.data : null
  const analysisLoading = Boolean(activeVolcano) && analysisFor?.code !== activeVolcano?.code

  // Lapisan MAGMA dimuat sekali per sesi lewat hook bersama; peta lain memakai
  // cache yang sama sehingga tidak ada permintaan berulang.
  const magma = useMagmaLayer(hazardOn)
  const hazardFeatures = magma.features

  const weatherClass = conditions?.weather?.class ?? conditions?.gate.weather_class ?? null

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-map text-white">
      <h1 className="sr-only">Status gunung api Indonesia</h1>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header overlay gelap semi-solid */}
          <header className="z-30 shrink-0 border-b border-white/10 bg-sidebar/95 px-3 py-2.5 backdrop-blur-md sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/" aria-label="KALDERA, beranda" className="order-1 flex items-center gap-2 lg:hidden">
                <BrandMark className="size-8" />
                <span className="hidden text-sm font-bold tracking-tight sm:inline">KALDERA</span>
              </Link>

              <label className="relative order-2 flex min-h-11 min-w-0 flex-1 sm:min-h-10 items-center gap-2 rounded-lg border border-white/12 bg-white/[0.06] px-3 text-white focus-within:border-primary/70 focus-within:ring-1 focus-within:ring-primary/40 sm:w-auto sm:min-w-[190px] sm:max-w-[320px]">
                <Search className="size-4 shrink-0 text-white/50" aria-hidden="true" />
                <span className="sr-only">Cari gunung atau jalur</span>
                <input
                  ref={searchRef}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Cari gunung atau jalur…"
                  className="min-w-0 flex-1 bg-transparent py-2 text-xs text-white outline-none placeholder:text-white/40"
                />
                {query ? (
                  <button type="button" onClick={() => setQuery("")} aria-label="Hapus pencarian" className="text-white/50 hover:text-white">
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                ) : (
                  <kbd className="hidden rounded border border-white/15 px-1.5 py-0.5 font-mono text-[0.5625rem] text-white/60 sm:block">
                    Ctrl K
                  </kbd>
                )}
              </label>

              <div className="order-4 -mx-1 flex w-full items-center gap-1 overflow-x-auto px-1 pb-0.5 sm:order-none sm:w-auto sm:flex-1 sm:justify-center sm:overflow-visible">
                {REGIONS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setRegion(item.key)}
                    aria-pressed={region === item.key}
                    className={cn(
                      "min-h-11 shrink-0 rounded-lg px-3 text-[0.6875rem] font-medium transition-colors sm:min-h-9",
                      region === item.key
                        ? "bg-white text-[#111827]"
                        : "text-white/55 hover:bg-white/8 hover:text-white",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="order-3 ml-auto flex items-center gap-1.5 sm:order-none">
                {weatherClass ? (
                  <span className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] text-white/70 xl:inline-flex">
                    <CloudSun className="size-3.5 text-primary" aria-hidden="true" />
                    {weatherMeta(weatherClass).label}
                  </span>
                ) : null}
                <Link
                  to="/peringatan"
                  aria-label="Buka peringatan letusan dan abu vulkanik"
                  className="relative hidden size-10 items-center justify-center rounded-lg text-white/65 hover:bg-white/8 hover:text-white sm:flex"
                >
                  <Bell className="size-4.5" aria-hidden="true" />
                  {activeAlerts > 0 ? (
                    <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.5rem] font-bold leading-4 text-primary-foreground">
                      {activeAlerts}
                    </span>
                  ) : (
                    <span className="absolute right-2 top-2 size-1.5 rounded-full bg-status-1" aria-hidden="true" />
                  )}
                </Link>
                <Link
                  to="/rencana"
                  className="hidden min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-[var(--primary-hover)] sm:inline-flex sm:min-h-10"
                >
                  <Route className="size-4" aria-hidden="true" />
                  Buat rencana
                </Link>
                <button
                  type="button"
                  onClick={() => setListOpen((open) => !open)}
                  aria-label="Buka daftar gunung"
                  aria-expanded={listOpen}
                  className="flex size-10 items-center justify-center rounded-lg text-white/65 hover:bg-white/8 hover:text-white lg:hidden"
                >
                  <Menu className="size-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </header>

          <div className="relative min-h-0 flex-1">
            <OverviewMap
              volcanoes={visible}
              selectedCode={activeCode}
              planMountains={planMountains}
              onSelect={handleSelect}
              onHover={(code) => {
                setHovered(code)
                if (code) keepOpen()
                else scheduleClose()
              }}
              onAnchor={setAnchor}
              focusBounds={REGION_BOUNDS[region]}
              hazardFeatures={hazardFeatures}
              hazardOn={hazardOn}
              onToggleHazard={setHazardOn}
              className="absolute inset-0 h-full min-h-[440px] w-full"
            />

            {/* Badge kanan atas */}
            <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-map-deep/85 px-2.5 py-1 text-[0.6875rem] text-white/80 backdrop-blur">
                <span className="font-mono tabular">{visible.length}</span> gunung
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/12 px-2.5 py-1 text-[0.6875rem] font-medium text-primary backdrop-blur">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
                {state.data?.demo ? "Mode demo" : "Data langsung"}
              </span>
              {state.error ? (
                <button
                  type="button"
                  onClick={state.reload}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-status-4/50 bg-map-deep/85 px-2.5 py-1 text-[0.6875rem] text-status-4 backdrop-blur"
                >
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-status-4" />
                  Gagal memuat · coba lagi
                </button>
              ) : null}
              {state.data?.meta.stale ? (
                <button
                  type="button"
                  onClick={state.reload}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-status-2/45 bg-map-deep/85 px-2.5 py-1 text-[0.6875rem] text-status-2 backdrop-blur hover:bg-map-deep"
                  title="Data resmi belum diperbarui; klik untuk memuat ulang"
                >
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-status-2" />
                  Data resmi belum terkini
                </button>
              ) : null}
            </div>

            {/* Panel legenda kiri bawah */}
            <div className="pointer-events-none absolute bottom-10 left-3 z-20 hidden max-w-[260px] rounded-xl border border-white/10 bg-sidebar/94 p-3 text-white/80 shadow-xl backdrop-blur sm:block">
              <p className="font-mono text-[0.5625rem] tracking-[0.16em] text-white/60">PETA CUACA &amp; MEDAN</p>
              <ul className="mt-2 space-y-1.5 text-[0.6875rem]">
                <li className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-primary ring-2 ring-primary/25" />
                  Dipilih
                </li>
                <li className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-2.5 rounded-full border border-white/60" />
                  Gunung lain
                </li>
                <li className="flex items-center gap-2">
                  <span aria-hidden="true" className="size-2.5 rounded-full bg-pine" />
                  Punya rencana
                </li>
              </ul>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-white/10 pt-2">
                {[1, 2, 3, 4].map((level) => {
                  const meta = levelMeta(level)
                  return (
                    <span key={level} className="flex items-center gap-1.5 text-[0.5625rem] text-white/75">
                      <span aria-hidden="true" className="size-1.5 rounded-full" style={{ backgroundColor: meta.color }} />
                      L{meta.short} {meta.description}
                    </span>
                  )
                })}
              </div>
              {hazardOn ? (
                <MagmaLayerLegend
                  className="mt-2 border-white/12 bg-map-deep/60 text-white/70"
                />
              ) : null}
              <p className="mt-2 flex items-center justify-between gap-2 font-mono text-[0.5rem] text-white/60">
                <span className="inline-flex items-center gap-1">
                  <span aria-hidden="true" className={online ? "size-1.5 rounded-full bg-pine" : "size-1.5 rounded-full bg-status-2"} />
                  {online ? "Terhubung" : "Offline"}
                </span>
                <span>{state.data?.meta.fetched_at ? `data ${formatRelative(state.data.meta.fetched_at)}` : "waktu data —"}</span>
              </p>
              <p className="mt-1.5 text-[0.5625rem] leading-relaxed text-white/60">
                Hover gunung untuk ringkasan · Klik untuk detail. Status resmi MAGMA/PVMBG, bukan kanal
                peringatan.
              </p>
            </div>

            {/* Atribusi kanan bawah */}
            <div className="pointer-events-none absolute bottom-0 right-2 z-20 max-w-[calc(100%-1rem)] text-right text-[0.5rem] leading-relaxed text-white/40 sm:text-[0.5625rem]">
              Peta: OpenFreeMap · © OpenStreetMap contributors · Cuaca: Open-Meteo CC-BY 4.0
              {state.data?.demo ? " · Data contoh" : ""}
            </div>

            {/* Kartu pratinjau desktop */}
            <VolcanoHoverCard
              volcano={activeVolcano}
              trailCount={activeVolcano ? trailCounts.get(activeVolcano.code) ?? 0 : 0}
              conditions={conditions && activeVolcano && conditions.trail.magma_code === activeVolcano.code ? conditions : null}
              analysis={analysis}
              analysisLoading={analysisLoading}
              anchor={anchor}
              onClose={() => {
                setPinned(null)
                setSelected(null)
                setHovered(null)
              }}
              onKeepOpen={keepOpen}
              onScheduleClose={scheduleClose}
              sheet={!isDesktop}
              className={isDesktop ? undefined : "lg:hidden"}
            />

            {/* Daftar gunung (mobile & desktop) */}
            {listOpen ? (
              <div className="absolute inset-x-0 bottom-0 top-0 z-30 flex flex-col border-t border-border bg-background text-foreground lg:inset-y-0 lg:left-auto lg:w-[340px]">
                <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
                  <p className="text-sm font-semibold">Daftar gunung</p>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[0.625rem] text-muted-foreground tabular">{visible.length}</span>
                    <button
                      type="button"
                      onClick={() => setListOpen(false)}
                      aria-label="Tutup daftar"
                      className="flex size-9 items-center justify-center rounded-lg hover:bg-accent"
                    >
                      <X className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-2">
                  {state.loading ? (
                    <LoadingBlock rows={6} label="Memuat daftar gunung" />
                  ) : visible.length === 0 ? (
                    <p className="px-2 py-6 text-xs text-muted-foreground">Tidak ada gunung yang cocok.</p>
                  ) : (
                    visible.map((volcano) => (
                      <Link
                        key={volcano.code}
                        to={`/gunung/${volcano.code}`}
                        className="flex items-center gap-3 rounded-lg px-2.5 py-2.5 hover:bg-muted"
                      >
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: levelDot(volcano.level) }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{volcano.name}</span>
                          <span className="block truncate text-[0.6875rem] text-muted-foreground">
                            {volcano.province ?? "Provinsi tidak tersedia"}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-[0.625rem] text-muted-foreground">{volcano.code}</span>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

    </div>
  )
}

function levelDot(level: number): string {
  return level >= 1 && level <= 4 ? `var(--status-${level})` : "var(--stale)"
}

