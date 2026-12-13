import { Footprints } from "lucide-react"
import { formatDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { trailVisits } from "@/lib/hike-stats"
import type { HikeRecord } from "@/types/api"

/**
 * Jalur yang pernah didaki, dihitung dari riwayat tersinkron. Ini bukan daftar
 * favorit: KALDERA tidak menyimpan penanda favorit.
 */
export function TrailVisits({ hikes, className }: { hikes: HikeRecord[]; className?: string }) {
  const visits = trailVisits(hikes)

  if (!visits.length) {
    return (
      <p className={cn("rounded-2xl border border-dashed border-border bg-card/50 p-4 text-xs leading-relaxed text-muted-foreground", className)}>
        Belum ada jalur tercatat. Riwayat yang disimpan dari mode offline akan mengisi daftar ini
        (nama jalur berasal dari rencana yang Anda pakai).
      </p>
    )
  }

  return (
    <ul className={cn("divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card", className)}>
      {visits.map((visit) => (
        <li key={visit.key} className="flex items-start gap-3 px-4 py-3">
          <Footprints className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{visit.trailName ?? "Jalur tidak tercatat"}</p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {visit.mountainName ? `Gunung ${visit.mountainName}` : "Gunung tidak tercatat"}
              {visit.lastVisit ? ` · terakhir ${formatDate(visit.lastVisit)}` : ""}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-border px-2 py-0.5 font-mono text-[0.6875rem] tabular">
            {visit.visits}×
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Kartu ringkas jalur untuk kolom kanan desktop. */
export function TrailVisitsPanel({ hikes, className }: { hikes: HikeRecord[]; className?: string }) {
  const visits = trailVisits(hikes)
  if (!visits.length) return null

  return (
    <section className={cn("rounded-2xl border border-border bg-card p-4", className)} aria-labelledby="trail-panel-heading">
      <h2 id="trail-panel-heading" className="text-sm font-semibold">
        Jalur pernah didaki
      </h2>
      <ul className="mt-3 space-y-2">
        {visits.slice(0, 4).map((visit) => (
          <li key={visit.key} className="flex items-baseline justify-between gap-2 text-xs">
            <span className="min-w-0 truncate text-muted-foreground">
              {visit.trailName ?? "Jalur tidak tercatat"}
            </span>
            <span className="shrink-0 font-mono tabular">{visit.visits}×</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[0.6875rem] text-muted-foreground">
        <span className="tabular">{visits.length}</span> jalur tercatat dari riwayat.
      </p>
    </section>
  )
}
