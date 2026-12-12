import { Mountain } from "lucide-react"
import { formatDate } from "@/lib/format"
import { GRADE_META, groupSummitsByGrade } from "@/lib/mountain-grades"
import { Badge } from "@/components/ui/badge"
import type { HikeRecord, VolcanoSummary } from "@/types/api"

export function SummitSummary({
  hikes,
  volcanoes,
}: {
  hikes: HikeRecord[]
  volcanoes: VolcanoSummary[]
}) {
  const groups = groupSummitsByGrade(hikes, volcanoes)
  const visited = groups.reduce((total, group) => total + group.summits.length, 0)

  if (!visited) {
    return (
      <section className="rounded-xl border border-dashed border-border bg-card/50 p-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
            <Mountain className="size-4.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold">Puncak yang sudah didaki</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Belum ada puncak tercatat. Simpan riwayat pendakian dari mode offline agar koleksi gunung Anda muncul di sini.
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
            Puncak yang sudah didaki
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {visited} dari {volcanoes.length} gunung di katalog KALDERA
          </p>
        </div>
        <Badge variant="outline" className="shrink-0">
          {visited}/{volcanoes.length}
        </Badge>
      </div>

      <div className="space-y-2">
        {groups.filter((group) => group.summits.length > 0).map((group) => {
          const meta = GRADE_META[group.grade]
          return (
            <div key={group.grade} className="rounded-xl border border-border bg-card p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{meta.label}</Badge>
                  <span className="text-xs text-muted-foreground">{meta.name} · {meta.range}</span>
                </div>
                <span className="text-[0.6875rem] text-muted-foreground">{group.summits.length} gunung</span>
              </div>

              <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
                {group.summits.map((visit) => (
                  <li key={visit.mountain.code} className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-2">
                    <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                      <Mountain className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="truncate">Gunung {visit.mountain.name}</span>
                    </span>
                    <span className="shrink-0 text-[0.6875rem] text-muted-foreground">
                      {visit.mountain.elevation_m?.toLocaleString("id-ID") ?? "—"} mdpl · {visit.visits}x
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </div>

      <p className="mt-2 text-[0.6875rem] text-muted-foreground">
        Grade internal KALDERA berdasarkan elevasi puncak, bukan klasifikasi resmi. Terakhir didaki: {formatDate(groups.flatMap((group) => group.summits).sort((a, b) => (b.lastVisit ?? "").localeCompare(a.lastVisit ?? ""))[0]?.lastVisit)}
      </p>
    </section>
  )
}
