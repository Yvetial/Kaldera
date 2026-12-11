import { useEffect, useRef } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { ArrowRight, X } from "lucide-react"
import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"
import { hypothermiaSoft, hypothermiaTone, levelMeta, weatherMeta } from "@/lib/status"
import { formatNumber } from "@/lib/format"
import type { HypothermiaSummary } from "@/services/hypothermia"
import type { Conditions, VolcanoSummary } from "@/types/api"

type VolcanoHoverCardProps = {
  volcano: VolcanoSummary | null
  trailCount: number
  conditions?: Conditions | null
  risk?: HypothermiaSummary | null
  riskLoading?: boolean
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
  risk = null,
  riskLoading = false,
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
  const meta = levelMeta(volcano.level, volcano.level_label)
  const weatherClass = conditions?.weather?.class ?? null
  const weather = weatherClass ? weatherMeta(weatherClass) : null
  const width = 372
  const estimatedHeight = 430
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
          sheet && "inset-x-3 bottom-3 top-auto w-auto",
          className,
        )}
        style={sheet ? undefined : { left, top }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup ringkasan"
          className="absolute right-3 top-3 flex size-7 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-border hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>

        <p className="pr-8 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-primary">
          Gunung · {volcano.province ?? "Indonesia"}
        </p>
        <h2 className="mt-1 pr-8 text-[1.55rem] font-bold leading-tight tracking-[-0.02em]">{volcano.name}</h2>
        <p className="mt-1 text-[0.75rem] text-muted-foreground">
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
            <p className="mt-1 text-[0.5625rem] text-muted-foreground">PVMBG · diteruskan apa adanya</p>
          </div>

          <div
            className="min-w-0 rounded-xl border p-3"
            style={
              risk
                ? { backgroundColor: hypothermiaSoft(risk.code), borderColor: `color-mix(in srgb, ${hypothermiaTone(risk.code)} 35%, white)` }
                : { backgroundColor: "var(--stale-soft)", borderColor: "var(--border)" }
            }
          >
            <p className="flex items-center justify-between gap-1 text-[0.5625rem] font-bold uppercase tracking-[0.06em] text-muted-foreground">
              <span className="truncate">Analisis KALDERA</span>
              {risk ? (
                <span
                  className="shrink-0 rounded-full px-1.5 py-0.5 text-[0.5rem] font-bold"
                  style={{ backgroundColor: `color-mix(in srgb, ${hypothermiaTone(risk.code)} 16%, white)`, color: hypothermiaTone(risk.code) }}
                >
                  KODE {risk.code}
                </span>
              ) : null}
            </p>
            <p
              className="mt-1.5 text-[0.8125rem] font-bold leading-tight"
              style={{ color: risk ? hypothermiaTone(risk.code) : "var(--stale)" }}
            >
              {risk
                ? `Risiko hipotermia: ${risk.label.toLowerCase()}`
                : riskLoading
                  ? "Menghitung analisis…"
                  : "Belum dinilai"}
            </p>
            <p className="mt-1 text-[0.5625rem] text-muted-foreground">
              {risk
                ? `${risk.trailName ? `${risk.trailName} · ` : ""}Wind chill ${risk.windChillC != null ? `${risk.windChillC.toFixed(1).replace(".", ",")}°C` : "tidak tersedia"}`
                : riskLoading
                  ? "Memuat model risiko hipotermia"
                  : weather
                    ? `Cuaca jalur: ${weather.label.toLowerCase()}`
                    : "Model belum tersedia untuk gunung ini"}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3">
          <Metric value={trailCount > 0 ? `${trailCount} jalur` : "—"} label="Jalur resmi" />
          <Metric value={volcano.elevation_m ? `${formatNumber(volcano.elevation_m)} m` : "—"} label="Elevasi puncak" />
          <Metric
            value={risk?.windChillC != null ? `${risk.windChillC.toFixed(1).replace(".", ",")}°C` : "—"}
            label="Wind chill"
            last
          />
        </div>

        <p className="mt-3 text-[0.5625rem] leading-relaxed text-muted-foreground">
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
