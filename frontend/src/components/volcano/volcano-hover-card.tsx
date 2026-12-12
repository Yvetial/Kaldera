import { useEffect, useRef } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ArrowRight, X } from "lucide-react"
import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"
import { hypothermiaInk, hypothermiaSoft, levelMeta, weatherMeta } from "@/lib/status"
import { formatNumber, formatRelative } from "@/lib/format"
import type { Conditions, VolcanoAnalysis, VolcanoSummary } from "@/types/api"
import { TerrainThumb } from "@/components/volcano/terrain-thumb"

type VolcanoHoverCardProps = {
  volcano: VolcanoSummary | null
  trailCount: number
  conditions?: Conditions | null
  analysis?: VolcanoAnalysis | null
  analysisLoading?: boolean
  sheet?: boolean
  anchor: { x: number; y: number; width: number; height: number } | null
  onClose: () => void
  onKeepOpen: () => void
  onScheduleClose: () => void
  className?: string
}

export function VolcanoHoverCard({
  volcano,
  trailCount,
  conditions,
  analysis = null,
  analysisLoading = false,
  sheet = false,
  anchor,
  onClose,
  onKeepOpen,
  onScheduleClose,
  className,
}: VolcanoHoverCardProps) {
  const reduced = useReducedMotion()
  const cardRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!volcano) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [volcano, onClose])

  if (!volcano) return null
  // Di desktop kartu wajib menempel pada titik; tanpa anchor lebih baik tidak
  // dirender daripada muncul di pojok kiri atas lalu meloncat.
  if (!sheet && !anchor) return null
  const meta = levelMeta(volcano.level, volcano.level_label)
  const risk = analysis?.kaldera ?? null
  const weatherClass = analysis?.weather?.class ?? conditions?.weather?.class ?? null
  const weather = weatherClass ? weatherMeta(weatherClass) : null
  const now = analysis?.weather?.now ?? null
  const nearby = analysis?.magma?.nearby ?? null
  const vona = analysis?.magma?.latest_vona ?? null
  const width = 372
  const estimatedHeight = 496
  const left = anchor
    ? anchor.x + width + 32 > anchor.width
      ? Math.max(12, anchor.x - width - 24)
      : Math.min(anchor.x + 24, anchor.width - width - 12)
    : 12
  const top = anchor
    ? Math.min(Math.max(12, anchor.y - estimatedHeight / 2), Math.max(12, anchor.height - estimatedHeight - 12))
    : 12

  return (
    <AnimatePresence>
      <motion.div
        key={volcano.code}
        ref={cardRef}
        role="dialog"
        aria-label={`Ringkasan ${volcano.name}`}
        initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.12 } }}
        transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
        onMouseEnter={onKeepOpen}
        onMouseLeave={onScheduleClose}
        onFocus={onKeepOpen}
        onBlur={(event) => {
          if (!cardRef.current?.contains(event.relatedTarget as Node)) onScheduleClose()
        }}
        className={cn(
          "absolute z-30 w-[372px] overflow-hidden rounded-xl border border-border bg-card p-4 text-card-foreground shadow-[0_18px_50px_-12px_rgba(2,8,16,0.6)]",
          sheet && "inset-x-3 bottom-3 top-auto max-h-[calc(100dvh-6.5rem)] w-auto overflow-y-auto",
          className,
        )}
        style={sheet ? undefined : { left, top }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup ringkasan"
          className="absolute right-2 top-2 z-10 flex size-11 items-center justify-center rounded-full bg-map-deep/45 text-white backdrop-blur hover:bg-map-deep/70 sm:right-3 sm:top-3 sm:size-8"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>

        <div className="relative -mx-4 -mt-4 mb-3 h-[124px] overflow-hidden bg-map sm:h-[140px]">
          <TerrainThumb latitude={volcano.latitude} longitude={volcano.longitude} />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-map-deep/95 via-map-deep/30 to-map-deep/5"
          />
          <p className="absolute left-4 top-3 text-[0.5rem] font-semibold uppercase tracking-[0.12em] text-white/60">
            Relief medan · DEMNAS/BIG
          </p>
          <div className="absolute inset-x-4 bottom-2.5">
            <p className="text-[0.625rem] font-bold uppercase tracking-[0.09em] text-white/70">
              Gunung · {volcano.province ?? "Indonesia"}
            </p>
            <h2 className="mt-0.5 text-[1.55rem] font-bold leading-none tracking-[-0.02em] text-white">{volcano.name}</h2>
          </div>
        </div>

        <p className="text-[0.75rem] text-muted-foreground">
          {volcano.elevation_m ? `${formatNumber(volcano.elevation_m)} mdpl` : "Elevasi tidak tersedia"}
          {" · "}
          {trailCount > 0 ? `${trailCount} jalur resmi` : "belum ada data jalur"}
        </p>

        <div className="my-3 h-px bg-border" />

        <div className="grid grid-cols-2 gap-2.5">
          <div
            className="min-w-0 rounded-xl border p-3"
            style={{ backgroundColor: meta.soft, borderColor: `color-mix(in srgb, ${meta.color} 28%, white)` }}
          >
            <p className="text-[0.5625rem] font-bold uppercase tracking-[0.06em] text-muted-foreground">
              Status resmi MAGMA
            </p>
            <span
              className="mt-1.5 inline-flex items-center rounded-full px-2 py-0.5 text-[0.6875rem] font-bold leading-tight"
              style={{ backgroundColor: meta.color, color: meta.on }}
            >
              Level {meta.short} · {meta.description}
            </span>
            <p className="mt-1 text-[0.5625rem] text-muted-foreground">PVMBG · data {formatRelative(volcano.fetch.fetched_at)}</p>
          </div>

          <div
            className="min-w-0 rounded-xl border p-3"
            style={
              risk?.code != null
                ? { backgroundColor: hypothermiaSoft(risk.code), borderColor: `color-mix(in srgb, ${hypothermiaInk(risk.code)} 35%, white)` }
                : { backgroundColor: "var(--stale-soft)", borderColor: "var(--border)" }
            }
          >
            <p className="flex items-center justify-between gap-1 text-[0.5rem] font-bold uppercase tracking-[0.03em] text-muted-foreground">
              <span className="whitespace-nowrap">Analisis KALDERA</span>
              {risk?.code != null ? (
                <span
                  className="shrink-0 rounded-full px-1 py-0.5 text-[0.45rem] font-bold"
                  style={{ backgroundColor: hypothermiaSoft(risk.code), color: hypothermiaInk(risk.code) }}
                >
                  KODE {risk.code}
                </span>
              ) : null}
            </p>
            <p
              className="mt-1.5 text-[0.8125rem] font-bold leading-tight"
              style={{ color: risk?.code != null ? hypothermiaInk(risk.code) : "var(--stale-ink)" }}
            >
              {risk?.code != null && risk.label
                ? `Risiko hipotermia: ${risk.label.toLowerCase()}`
                : analysisLoading
                  ? "Menghitung analisis…"
                  : "Belum dinilai"}
            </p>
            <p className="mt-1 text-[0.5625rem] text-muted-foreground">
              {risk?.code != null
                ? `Wind chill ${risk.wind_chill_c != null ? `${risk.wind_chill_c.toFixed(1).replace(".", ",")}°C` : "tidak tersedia"} · ${risk.checkpoint ?? "puncak"}`
                : analysisLoading
                  ? "Memuat model risiko hipotermia"
                  : weather
                    ? `Cuaca puncak: ${weather.label.toLowerCase()}`
                    : analysis?.weather?.error
                      ? "Cuaca sumber dibatasi · data MAGMA tetap"
                      : "Analisis realtime belum tersedia untuk gunung ini"}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3">
          <Metric value={trailCount > 0 ? `${trailCount} jalur` : "—"} label="Jalur terkurasi" />
          <Metric value={volcano.elevation_m ? `${formatNumber(volcano.elevation_m)} m` : "—"} label="Elevasi puncak" />
          <Metric
            value={now?.temperature_c != null ? `${now.temperature_c.toFixed(1).replace(".", ",")}°C` : "—"}
            label="Suhu puncak"
            last
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[0.5625rem]">
          <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
            {now?.wind_speed_kmh != null ? `Angin ${Math.round(now.wind_speed_kmh)} km/j` : "Angin —"}
          </span>
          <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
            {weather ? `Cuaca: ${weather.label.toLowerCase()}` : "Cuaca belum dinilai"}
          </span>
          {nearby ? (
            <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
              MAGMA {nearby.window_days} hari: {nearby.earthquakes} gempa
              {nearby.nearest_km != null ? ` (terdekat ${nearby.nearest_km} km)` : ""}
            </span>
          ) : null}
          {vona?.color_code ? (
            <span className="rounded border border-status-3/50 bg-status-3/10 px-1.5 py-0.5 font-semibold text-foreground">
              VONA {vona.color_code.toUpperCase()}
            </span>
          ) : null}
        </div>

        <p className="mt-2 text-[0.5625rem] leading-relaxed text-muted-foreground">
          Indikator risiko cuaca &amp; medan (analisis internal KALDERA). Bukan status resmi PVMBG.
        </p>

        <div className="mt-3 grid grid-cols-[1.15fr_0.85fr] gap-2.5">
          <Link
            to={`/gunung/${volcano.code}`}
            className="flex min-h-10 items-center justify-between rounded-lg bg-primary px-3.5 text-[0.75rem] font-bold text-primary-foreground transition-colors hover:bg-[var(--primary-hover)]"
          >
            Lihat gunung
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link
            to={`/rencana?gunung=${volcano.code}`}
            className="flex min-h-10 items-center justify-center rounded-lg border border-border bg-card px-3 text-[0.75rem] font-bold text-foreground hover:bg-muted"
          >
            Buat rencana
          </Link>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}

function Metric({ value, label, last }: { value: string; label: string; last?: boolean }) {
  return (
    <div className={cn("min-w-0 px-2.5", !last && "border-r border-border", "first:pl-0 last:pr-0")}>
      <p className="truncate text-[0.8125rem] font-bold leading-tight">{value}</p>
      <p className="mt-0.5 truncate text-[0.5rem] font-bold uppercase tracking-[0.06em] text-muted-foreground">
        {label}
      </p>
    </div>
  )
}
