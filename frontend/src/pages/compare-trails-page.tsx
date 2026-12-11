import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { GitCompareArrows, Plus, X } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { compareTrails, listTrails } from "@/services/trails"
import { formatDuration } from "@/lib/format"
import { krbColor, krbLabel } from "@/lib/status"
import { EmptyState, ErrorState, LoadingBlock } from "@/components/shared/feedback"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function CompareTrailsPage() {
  const [params, setParams] = useSearchParams()
  const selected = useMemo(
    () =>
      (params.get("trails") ?? "")
        .split(",")
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value > 0),
    [params],
  )
  const allState = useApi("all-trails", (signal) => listTrails(undefined, signal))
  const compareState = useApi(`compare:${selected.join(",")}`, (signal) =>
    selected.length >= 2 ? compareTrails(selected.slice(0, 3), signal) : Promise.resolve(null),
  )
  const [pickerOpen, setPickerOpen] = useState(false)

  const add = (id: number) => {
    const next = Array.from(new Set([...selected, id])).slice(0, 3)
    setParams({ trails: next.join(",") })
  }
  const remove = (id: number) => {
    setParams({ trails: selected.filter((item) => item !== id).join(",") })
  }

  const comparison = compareState.data

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-8 pt-4 sm:px-4">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
        <div>
          <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">PERBANDINGAN JALUR</p>
          <h1 className="mt-1 text-2xl font-semibold">Bandingkan tanpa skor tunggal</h1>
          <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">
            Metrik ditampilkan berdampingan. Tidak ada peringkat keselamatan atau label “jalur terbaik”.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setPickerOpen((open) => !open)} aria-expanded={pickerOpen}>
          <Plus className="size-3.5" aria-hidden="true" />
          Tambah jalur
        </Button>
      </header>

      {pickerOpen ? (
        <section className="mt-3 rounded-lg border border-border bg-card p-3" aria-label="Pilih jalur">
          {allState.loading ? (
            <LoadingBlock rows={2} label="Memuat jalur" />
          ) : (
            <ul className="grid gap-1 sm:grid-cols-2">
              {(allState.data ?? []).map((trail) => {
                const active = selected.includes(trail.id)
                return (
                  <li key={trail.id}>
                    <button
                      type="button"
                      disabled={!active && selected.length >= 3}
                      onClick={() => (active ? remove(trail.id) : add(trail.id))}
                      className={cn(
                        "flex min-h-10 w-full items-center justify-between gap-2 rounded px-2 text-left text-sm hover:bg-accent disabled:opacity-45",
                        active && "bg-primary/8",
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{trail.name}</span>
                        <span className="block text-[0.625rem] text-muted-foreground">{trail.mountain}</span>
                      </span>
                      {active ? <X className="size-3.5 shrink-0" aria-hidden="true" /> : <Plus className="size-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : null}

      {selected.length < 2 ? (
        <div className="mt-4">
          <EmptyState
            title="Pilih minimal dua jalur"
            description="Tambahkan jalur dari daftar. Maksimal tiga jalur agar tabel tetap terbaca di ponsel."
            icon={<GitCompareArrows className="size-4" />}
            action={
              <Button size="sm" onClick={() => setPickerOpen(true)}>
                Pilih jalur
              </Button>
            }
          />
        </div>
      ) : compareState.loading && !comparison ? (
        <div className="mt-4"><LoadingBlock rows={4} label="Membandingkan jalur" /></div>
      ) : compareState.error ? (
        <div className="mt-4"><ErrorState message={compareState.error.message} onRetry={compareState.reload} /></div>
      ) : comparison ? (
        <>
          <div className="mt-4 hidden overflow-x-auto rounded-lg border border-border bg-card md:block">
            <table className="w-full border-collapse text-sm">
              <caption className="sr-only">Perbandingan metrik jalur</caption>
              <thead>
                <tr className="border-b border-border text-left">
                  <th scope="col" className="w-44 px-3 py-2 text-xs font-medium text-muted-foreground">Metrik</th>
                  {comparison.trails.map((trail) => (
                    <th key={trail.trail_id} scope="col" className="px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link to={`/jalur/${trail.trail_id}`} className="font-semibold hover:underline">{trail.name}</Link>
                          <p className="text-[0.625rem] font-normal text-muted-foreground">{trail.mountain}</p>
                        </div>
                        <button type="button" onClick={() => remove(trail.trail_id)} aria-label={`Hapus ${trail.name}`} className="text-muted-foreground hover:text-foreground">
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {[
                  { label: "Jarak", render: (t: (typeof comparison.trails)[number]) => (t.distance_km != null ? `${t.distance_km} km` : "—") },
                  { label: "Tanjakan", render: (t: (typeof comparison.trails)[number]) => (t.ascent_m != null ? `${Math.round(t.ascent_m)} m` : "—") },
                  { label: "Estimasi waktu", render: (t: (typeof comparison.trails)[number]) => formatDuration(Math.round(t.estimated_hours * 60)) },
                  { label: "Titik/fasilitas", render: (t: (typeof comparison.trails)[number]) => String(t.facilities) },
                  { label: "Validasi", render: (t: (typeof comparison.trails)[number]) => (t.verified_at ? "terverifikasi" : "belum diverifikasi") },
                ].map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className="px-3 py-2 text-left text-xs font-normal text-muted-foreground">{row.label}</th>
                    {comparison.trails.map((trail) => (
                      <td key={trail.trail_id} className="px-3 py-2 font-mono text-xs tabular">{row.render(trail)}</td>
                    ))}
                  </tr>
                ))}
                {[0, 1, 2, 3].map((level) => (
                  <tr key={level}>
                    <th scope="row" className="px-3 py-2 text-left text-xs font-normal text-muted-foreground">{krbLabel(level)}</th>
                    {comparison.trails.map((trail) => (
                      <td key={trail.trail_id} className="px-3 py-2 font-mono text-xs tabular">
                        {(trail.exposure?.percent_by_krb[`krb_${level}`] ?? 0).toFixed(1)}%
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-3 md:hidden">
            {comparison.trails.map((trail) => (
              <article key={trail.trail_id} className="rounded-lg border border-border bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link to={`/jalur/${trail.trail_id}`} className="text-sm font-semibold hover:underline">{trail.name}</Link>
                    <p className="text-[0.625rem] text-muted-foreground">{trail.mountain}</p>
                  </div>
                  <button type="button" onClick={() => remove(trail.trail_id)} aria-label={`Hapus ${trail.name}`} className="flex size-8 items-center justify-center rounded hover:bg-accent">
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div><dt className="text-muted-foreground">Jarak</dt><dd className="font-mono tabular">{trail.distance_km ?? "—"} km</dd></div>
                  <div><dt className="text-muted-foreground">Tanjakan</dt><dd className="font-mono tabular">{trail.ascent_m != null ? `${Math.round(trail.ascent_m)} m` : "—"}</dd></div>
                  <div><dt className="text-muted-foreground">Estimasi</dt><dd className="font-mono tabular">{formatDuration(Math.round(trail.estimated_hours * 60))}</dd></div>
                  <div><dt className="text-muted-foreground">Validasi</dt><dd>{trail.verified_at ? "terverifikasi" : "belum"}</dd></div>
                </dl>
                <div className="mt-2 flex h-2 overflow-hidden rounded-full" aria-hidden="true">
                  {[0, 1, 2, 3].map((level) => (
                    <span
                      key={level}
                      style={{
                        width: `${trail.exposure?.percent_by_krb[`krb_${level}`] ?? 0}%`,
                        backgroundColor: krbColor(level),
                      }}
                    />
                  ))}
                </div>
                <p className="mt-1 text-[0.625rem] text-muted-foreground">Komposisi panjang per tingkat KRB</p>
              </article>
            ))}
          </div>

          <p className="mt-3 text-[0.625rem] leading-relaxed text-muted-foreground">
            {comparison.note ?? "Tidak ada skor gabungan. Cuaca dan paparan KRB ditampilkan di halaman masing-masing jalur."}
          </p>
        </>
      ) : null}
    </div>
  )
}
