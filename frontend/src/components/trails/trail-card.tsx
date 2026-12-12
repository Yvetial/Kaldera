import { Link } from "react-router-dom"
import { ArrowUpRight, Clock3, Route, TrendingUp } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatDuration } from "@/lib/format"
import { krbColor, krbLabel } from "@/lib/status"
import type { TrailSummary } from "@/types/api"

function estimateHours(trail: TrailSummary): number | null {
  if (trail.distance_km == null || trail.ascent_m == null) return null
  return trail.distance_km / 4 + trail.ascent_m / 600
}

export function TrailCard({
  trail,
  maxKrb,
  className,
}: {
  trail: TrailSummary
  maxKrb?: number | null
  className?: string
}) {
  const hours = estimateHours(trail)
  const isSample = trail.data_source.toLowerCase().includes("contoh")
  return (
    <article className={cn("group rounded-lg border border-border bg-card p-3.5 transition-colors hover:border-foreground/25", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold leading-snug">
            <Link to={`/jalur/${trail.id}`} className="hover:underline">
              {trail.name}
            </Link>
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] text-muted-foreground">
            <span className={cn(isSample && "text-muted-foreground")}>{isSample ? "Data contoh, belum diverifikasi" : trail.data_source}</span>
            {trail.closed_by_manager ? <span className="text-status-4">Ditutup pengelola</span> : null}
          </p>
        </div>
        <Link
          to={`/jalur/${trail.id}`}
          aria-label={`Buka detail ${trail.name}`}
          className="flex size-8 shrink-0 items-center justify-center rounded border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </div>

      <dl className="mt-2.5 grid grid-cols-3 gap-2 border-t border-border/60 pt-2.5 text-xs">
        <div>
          <dt className="flex items-center gap-1 text-[0.625rem] text-muted-foreground">
            <Route className="size-3" aria-hidden="true" /> Jarak
          </dt>
          <dd className="mt-0.5 font-mono tabular">{trail.distance_km != null ? `${trail.distance_km} km` : "—"}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-[0.625rem] text-muted-foreground">
            <TrendingUp className="size-3" aria-hidden="true" /> Tanjakan
          </dt>
          <dd className="mt-0.5 font-mono tabular">{trail.ascent_m != null ? `${Math.round(trail.ascent_m)} m` : "—"}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 text-[0.625rem] text-muted-foreground">
            <Clock3 className="size-3" aria-hidden="true" /> Estimasi
          </dt>
          <dd className="mt-0.5 font-mono tabular">{hours != null ? formatDuration(Math.round(hours * 60)) : "—"}</dd>
        </div>
      </dl>

      <div className="mt-2 flex items-center justify-between gap-2 text-[0.625rem] text-muted-foreground">
        <span>Paparan KRB per segmen</span>
        {maxKrb != null ? (
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: krbColor(maxKrb) }} />
            maks. {krbLabel(maxKrb)}
          </span>
        ) : (
          <span>belum dihitung</span>
        )}
      </div>
    </article>
  )
}
