import { Link } from "react-router-dom"
import { Mountain } from "lucide-react"
import { summarizeSummits } from "@/lib/summits"
import { formatDate } from "@/lib/format"
import { Badge } from "@/components/ui/badge"
import type { HikeRecord, VolcanoSummary } from "@/types/api"

export const SUMMIT_EMPTY_TEXT =
  "Belum ada gunung yang di-summit. Simpan riwayat pendakian dari mode offline agar daftar gunung Anda muncul di sini."

/**
 * Gunung yang pernah didaki menurut riwayat tersinkron.
 *
 * `variant="panel"` = kartu ringkas untuk kolom samping; `variant="full"` =
 * daftar lengkap untuk tab.
 */
export function SummitSummary({
  hikes,
  volcanoes,
  variant = "full",
  className,
}: {
  hikes: HikeRecord[]
  volcanoes: VolcanoSummary[]
  variant?: "full" | "panel"
  className?: string
}) {
  const summits = summarizeSummits(hikes, volcanoes)

  if (!summits.length) {
    return (
      <section
        className={
          variant === "panel"
            ? `rounded-2xl border border-border bg-card p-4 ${className ?? ""}`
            : `rounded-2xl border border-dashed border-border bg-card/50 p-4 ${className ?? ""}`
        }
      >
        <div className="flex items-start gap-3">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
            aria-hidden="true"
          >
            <Mountain className="size-4.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">Gunung yang sudah di-summit</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{SUMMIT_EMPTY_TEXT}</p>
          </div>
        </div>
      </section>
    )
  }

  const list = (
    <ul
      className={
        variant === "panel"
          ? "mt-3 space-y-1.5"
          : "grid gap-1.5 sm:grid-cols-2"
      }
    >
      {summits.map(({ mountain, visits, lastVisit }) => (
        <li key={mountain.code} className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/40 px-2.5 py-2">
          <Mountain className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-medium">Gunung {mountain.name}</span>
            <span className="block truncate text-[0.625rem] text-muted-foreground">
              {visits > 1 ? `${visits}× · terakhir ${formatDate(lastVisit)}` : `Terakhir ${formatDate(lastVisit)}`}
            </span>
          </span>
          <Link
            to={`/gunung/${mountain.code}`}
            className="shrink-0 rounded-md px-1.5 py-1 text-[0.625rem] font-medium text-primary-ink underline decoration-dotted underline-offset-2"
          >
            Detail
          </Link>
        </li>
      ))}
    </ul>
  )

  if (variant === "panel") {
    return (
      <section className={`rounded-2xl border border-border bg-card p-4 ${className ?? ""}`} aria-labelledby="summit-panel-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="summit-panel-heading" className="text-sm font-semibold">
            Gunung yang sudah di-summit
          </h2>
          <Badge variant="outline" className="shrink-0">
            {summits.length}/{volcanoes.length}
          </Badge>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Dari {volcanoes.length} gunung di katalog KALDERA.
        </p>
        {list}
      </section>
    )
  }

  return (
    <section className={className} aria-labelledby="summit-heading">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="summit-heading" className="text-sm font-semibold">
            Gunung yang sudah di-summit
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {summits.length} dari {volcanoes.length} gunung di katalog KALDERA
          </p>
        </div>
        <Badge variant="outline" className="shrink-0">
          {summits.length}/{volcanoes.length}
        </Badge>
      </div>
      {list}
    </section>
  )
}
