import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Link, NavLink } from "react-router-dom"
import {
  Bell,
  BookOpenCheck,
  CloudSun,
  Compass,
  Database,
  HardDriveDownload,
  HelpCircle,
  Menu,
  Route,
  Search,
  Shield,
  TriangleAlert,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { useApi } from "@/hooks/use-api"
import { useMediaQuery } from "@/hooks/use-media-query"
import { loadVolcanoIndex } from "@/services/volcanoes"
import { loadConditions } from "@/services/trails"
import { loadHypothermiaSummary, type HypothermiaSummary } from "@/services/hypothermia"
import { listSavedPlans } from "@/lib/plan-store"
import { weatherMeta } from "@/lib/status"
import { BrandMark } from "@/components/shared/brand"
import { OverviewMap } from "@/components/map/overview-map"
import { VolcanoHoverCard } from "@/components/volcano/volcano-hover-card"
import { LoadingBlock } from "@/components/shared/feedback"
import type { Conditions } from "@/types/api"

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
  const [selected, setSelected] = useState<string | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [query, setQuery] = useState("")
  const [region, setRegion] = useState<RegionKey>("semua")
  const [listOpen, setListOpen] = useState(false)
  const [conditions, setConditions] = useState<Conditions | null>(null)
  const [risk, setRisk] = useState<HypothermiaSummary | null>(null)
  const [riskLoading, setRiskLoading] = useState(false)
  const closeTimer = useRef<number | null>(null)
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const searchRef = useRef<HTMLInputElement>(null)

  const volcanoes = state.data?.volcanoes ?? []
  const trailCounts = state.data?.trailCounts ?? new Map<string, number>()
  const planMountains = useMemo(() => new Set(listSavedPlans().map((plan) => plan.mountain)), [])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return volcanoes.filter((volcano) => {
      if (region !== "semua" && regionOf(volcano.province) !== region) return false
      if (!needle) return true
      return (
        volcano.name.toLowerCase().includes(needle) ||
        volcano.code.toLowerCase().includes(needle) ||
        (volcano.province ?? "").toLowerCase().includes(needle)
      )
    })
  }, [volcanoes, query, region])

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
    if (!activeVolcano) {
      setRisk(null)
      return
    }
    let cancelled = false
    setRisk(null)
    setRiskLoading(true)
    loadHypothermiaSummary(activeVolcano.name)
      .then((summary) => {
        if (!cancelled) setRisk(summary)
      })
      .finally(() => {
        if (!cancelled) setRiskLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeVolcano])

  const weatherClass = conditions?.weather?.class ?? conditions?.gate.weather_class ?? null

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-map text-white">
      <h1 className="sr-only">Status gunung api Indonesia</h1>

      <div className="flex min-h-0 flex-1">
        <HomeRail />

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header overlay gelap semi-solid */}
          <header className="z-30 shrink-0 border-b border-white/10 bg-sidebar/95 px-3 py-2.5 backdrop-blur-md sm:px-4">
            <div className="flex flex-wrap items-center gap-2">
              <Link to="/" className="order-1 flex items-center gap-2 lg:hidden">
                <BrandMark className="size-8" />
                <span className="hidden text-sm font-bold tracking-tight sm:inline">KALDERA</span>
              </Link>

              <label className="relative order-2 flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/12 bg-white/[0.06] px-3 text-white focus-within:border-primary/70 focus-within:ring-1 focus-within:ring-primary/40 sm:w-auto sm:min-w-[220px] sm:max-w-[320px]">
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
                  <kbd className="hidden rounded border border-white/15 px-1.5 py-0.5 font-mono text-[0.5625rem] text-white/45 sm:block">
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
                      "min-h-9 shrink-0 rounded-lg px-3 text-[0.6875rem] font-medium transition-colors",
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
                <span className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] text-white/70 md:inline-flex">
                  <CloudSun className="size-3.5 text-primary" aria-hidden="true" />
                  {weatherClass ? weatherMeta(weatherClass).label : "Cuaca belum dimuat"}
                </span>
                <Link
                  to="/peringatan"
                  aria-label="Buka peringatan letusan dan abu vulkanik"
                  className="relative hidden size-10 items-center justify-center rounded-lg text-white/65 hover:bg-white/8 hover:text-white sm:flex"
                >
                  <Bell className="size-4.5" aria-hidden="true" />
                  <span className="absolute right-2 top-2 size-1.5 rounded-full bg-primary" aria-hidden="true" />
                </Link>
                <Link
                  to="/rencana"
                  className="hidden min-h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-[var(--primary-hover)] sm:inline-flex"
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
              className="absolute inset-0 h-full min-h-[440px] w-full"
            />

            {/* Badge kanan atas */}
            <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-col items-end gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-map-deep/85 px-2.5 py-1 text-[0.6875rem] text-white/80 backdrop-blur">
                <span className="font-mono tabular">{visible.length}</span> gunung
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/12 px-2.5 py-1 text-[0.6875rem] font-medium text-[#ffb27a] backdrop-blur">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />
                {state.data?.demo ? "Mode demo" : "Data langsung"}
              </span>
              {state.error ? (
                <button
                  type="button"
                  onClick={state.reload}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-status-4/50 bg-map-deep/85 px-2.5 py-1 text-[0.6875rem] text-[#fecaca] backdrop-blur"
                >
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-status-4" />
                  Gagal memuat · coba lagi
                </button>
              ) : null}
              {state.data?.meta.stale ? (
                <button
                  type="button"
                  onClick={state.reload}
                  className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-status-2/45 bg-map-deep/85 px-2.5 py-1 text-[0.6875rem] text-[#fde68a] backdrop-blur hover:bg-map-deep"
                  title="Data resmi belum diperbarui; klik untuk memuat ulang"
                >
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-status-2" />
                  Data resmi belum terkini
                </button>
              ) : null}
            </div>

            {/* Panel legenda kiri bawah */}
            <div className="pointer-events-none absolute bottom-10 left-3 z-20 hidden max-w-[260px] rounded-xl border border-white/10 bg-sidebar/94 p-3 text-white/80 shadow-xl backdrop-blur sm:block">
              <p className="font-mono text-[0.5625rem] tracking-[0.16em] text-white/45">PETA CUACA &amp; MEDAN</p>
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
              <p className="mt-2 border-t border-white/10 pt-2 text-[0.625rem] leading-relaxed text-white/45">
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
              risk={risk}
              riskLoading={riskLoading}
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

function HomeRail() {
  return (
    <aside className="hidden w-[68px] shrink-0 flex-col items-center border-r border-white/8 bg-sidebar py-3 lg:flex">
      <Link to="/" aria-label="KALDERA, beranda" className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <BrandMark className="size-10" />
      </Link>
      <nav aria-label="Navigasi utama" className="mt-5 flex w-full flex-1 flex-col items-center gap-1">
        <RailLink to="/" label="Beranda" icon={Compass} end />
        <RailLink to="/peringatan" label="Peringatan" icon={TriangleAlert} />
        <RailLink to="/rencana" label="Rencana" icon={BookOpenCheck} />
        <RailLink to="/paket-offline" label="Offline" icon={HardDriveDownload} />
        <span className="my-2 h-px w-7 bg-white/10" aria-hidden="true" />
        <RailLink to="/sumber" label="Sumber" icon={Database} />
        <RailLink to="/bantuan" label="Bantuan" icon={HelpCircle} />
      </nav>
      <div className="flex flex-col items-center gap-2">
        <Link
          to="/pengelola"
          aria-label="Dashboard pengelola"
          className="flex size-10 items-center justify-center rounded-lg text-white/50 hover:bg-white/8 hover:text-white"
        >
          <Shield className="size-4.5" aria-hidden="true" />
        </Link>
        <span
          className="relative flex size-8 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground"
          aria-label="Profil pendaki"
        >
          RA
          <span aria-hidden="true" className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-sidebar bg-pine" />
        </span>
      </div>
    </aside>
  )
}

function RailLink({
  to,
  label,
  icon: Icon,
  end,
}: {
  to: string
  label: string
  icon: typeof Compass
  end?: boolean
}) {
  return (
    <NavLink
      to={to}
      end={end}
      title={label}
      aria-label={label}
      className={({ isActive }) =>
        cn(
          "relative flex size-10 items-center justify-center rounded-lg transition-colors",
          isActive ? "bg-white/8 text-primary" : "text-white/50 hover:bg-white/8 hover:text-white",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <span aria-hidden="true" className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary" />
          ) : null}
          <Icon className="size-4.5" aria-hidden="true" />
        </>
      )}
    </NavLink>
  )
}
