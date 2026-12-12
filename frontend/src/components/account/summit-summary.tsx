import { Mountain } from "lucide-react"
import { summarizeSummits } from "@/lib/summits"
import { Badge } from "@/components/ui/badge"
import type { HikeRecord, VolcanoSummary } from "@/types/api"

export function SummitSummary({
  hikes,
  volcanoes,
}: {
  hikes: HikeRecord[]
  volcanoes: VolcanoSummary[]
}) {
  const summits = summarizeSummits(hikes, volcanoes)

  if (!summits.length) {
    return (
      <section className="rounded-xl border border-dashed border-border bg-card/50 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
            <Mountain className="size-4.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">Gunung yang sudah di-summit</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Belum ada gunung yang di-summit. Simpan riwayat pendakian dari mode offline agar daftar gunung Anda muncul di sini.
            </p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section aria-labelledby="summit-heading">
      <div className="mb-2 flex items-end justify-between gap-3">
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

      <ul className="grid gap-1.5 rounded-xl border border-border bg-card p-3 sm:grid-cols-2">
        {summits.map(({ mountain }) => (
          <li
            key={mountain.code}
            className="flex min-w-0 items-center gap-2 rounded-lg bg-muted/40 px-2.5 py-2"
          >
            <Mountain className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate text-xs font-medium">Gunung {mountain.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
