import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Database, Search } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { loadSource } from "@/services/source"
import { formatDateTime } from "@/lib/format"
import { levelMeta } from "@/lib/status"
import { LoadingBlock, ErrorState, EmptyState } from "@/components/shared/feedback"
import { SourceFooter } from "@/components/shared/source-footer"
import { StaleBanner } from "@/components/shared/notices"

export function SourcePage() {
  const [params, setParams] = useSearchParams()
  const code = params.get("code") ?? ""
  const [draft, setDraft] = useState(code)
  const state = useApi(`source:${code}`, (signal) => loadSource(code || undefined, 5, signal))

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const next = new URLSearchParams()
    if (draft.trim()) next.set("code", draft.trim().toUpperCase())
    setParams(next)
  }

  const payload = state.data

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-8 pt-4 sm:px-4">
      <header className="border-b border-border pb-3">
        <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">PENCOCOKAN SUMBER</p>
        <h1 className="mt-1 text-2xl font-semibold">Nilai mentah MAGMA dan representasi KALDERA</h1>
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">
          Halaman ini menampilkan nilai sumber berdampingan dengan label yang dipakai KALDERA. Tidak ada perubahan level, tanggal, atau rekomendasi.
        </p>
        <form onSubmit={submit} className="mt-3 flex flex-wrap items-center gap-2">
          <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-background px-2.5 sm:max-w-xs">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">Kode gunung</span>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Kode gunung, mis. KRA"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-sm uppercase placeholder:normal-case focus:outline-none"
            />
          </label>
          <button type="submit" className="min-h-10 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground">
            Tampilkan
          </button>
          {code ? (
            <Link to="/sumber" className="text-xs text-muted-foreground underline decoration-dotted underline-offset-2">
              Tampilkan semua
            </Link>
          ) : null}
        </form>
      </header>

      {state.loading && !payload ? (
        <div className="mt-4"><LoadingBlock rows={3} label="Memuat nilai sumber" /></div>
      ) : state.error ? (
        <div className="mt-4"><ErrorState message={state.error.message} onRetry={state.reload} /></div>
      ) : !payload ? (
        <div className="mt-4">
          <EmptyState title="Belum ada data sumber" description="Cache MAGMA belum memuat gunung. Jalankan sinkronisasi lebih dulu." icon={<Database className="size-4" />} />
        </div>
      ) : (
        <>
          <div className="mt-3">
            <StaleBanner stale={payload.stale} fetchedAt={payload.fetched_at} sourceTime={payload.source_time} onRefresh={state.reload} refreshing={state.loading} />
          </div>

          <div className="mt-4 space-y-3">
            {payload.data.volcanoes.map((volcano) => {
              const meta = levelMeta(volcano.ga_status, volcano.level_label_from_source)
              const raw = volcano.raw
              const varRows = payload.data.var?.[volcano.code] ?? []
              return (
                <section key={volcano.code} className="overflow-hidden rounded-lg border border-border bg-card">
                  <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-2.5">
                    <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                    <h2 className="text-sm font-semibold">{volcano.name}</h2>
                    <span className="font-mono text-[0.625rem] text-muted-foreground">{volcano.code}</span>
                    <Link to={`/gunung/${volcano.code}`} className="ml-auto text-[0.6875rem] text-primary-ink underline decoration-dotted underline-offset-2">
                      Buka detail
                    </Link>
                  </div>

                  <div className="grid gap-0 sm:grid-cols-2">
                    <div className="border-b border-border/60 px-3 py-3 sm:border-b-0 sm:border-r">
                      <p className="font-mono text-[0.5625rem] tracking-[0.12em] text-muted-foreground">SUMBER MENTAH</p>
                      <dl className="mt-2 space-y-1 text-xs">
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">ga_status</dt><dd className="font-mono">{String(raw.ga_status ?? "—")}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">ga_nama_gapi</dt><dd className="truncate font-mono">{String(raw.ga_nama_gapi ?? "—")}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">ga_elev_gapi</dt><dd className="font-mono">{String(raw.ga_elev_gapi ?? "—")}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">ga_lat_gapi</dt><dd className="font-mono">{String(raw.ga_lat_gapi ?? "—")}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">ga_lon_gapi</dt><dd className="font-mono">{String(raw.ga_lon_gapi ?? "—")}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">has_vona</dt><dd className="font-mono">{String(raw.has_vona ?? "—")}</dd></div>
                      </dl>
                    </div>
                    <div className="px-3 py-3">
                      <p className="font-mono text-[0.5625rem] tracking-[0.12em] text-muted-foreground">REPRESENTASI KALDERA</p>
                      <dl className="mt-2 space-y-1 text-xs">
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Label level</dt><dd>{volcano.level_label_from_source ?? "—"}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Berlaku sejak</dt><dd className="font-mono">{volcano.level_since ?? "—"}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Diambil</dt><dd className="font-mono">{formatDateTime(volcano.fetched_at)}</dd></div>
                        <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Pemetaan level</dt><dd>tidak diubah</dd></div>
                      </dl>
                      <p className="mt-2 text-[0.625rem] leading-relaxed text-muted-foreground">
                        KALDERA hanya memberi label visual. Nilai sumber di kiri tetap otoritatif.
                      </p>
                    </div>
                  </div>

                  {varRows.length ? (
                    <div className="border-t border-border/60 px-3 py-2.5">
                      <p className="font-mono text-[0.5625rem] tracking-[0.12em] text-muted-foreground">VAR TERAKHIR (MENTAH)</p>
                      <ul className="mt-1.5 space-y-1.5">
                        {varRows.slice(0, 3).map((row, index) => (
                          <li key={row.noticenumber ?? index} className="rounded border border-border/60 bg-muted/25 p-2 text-[0.6875rem]">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono">{row.noticenumber ?? "—"}</span>
                              <span className="text-muted-foreground">{row.tanggal ?? "—"}</span>
                              <span className="ml-auto font-mono">level {row.level ?? "—"}</span>
                            </div>
                            <p className="mt-1 line-clamp-2 whitespace-pre-line text-muted-foreground">
                              {row.recommendation_raw?.trim() || "Teks rekomendasi tidak tersedia."}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </section>
              )
            })}
          </div>

          <SourceFooter
            source={payload.source}
            sourceTime={payload.source_time}
            fetchedAt={payload.fetched_at}
            stale={payload.stale}
            disclaimer={payload.disclaimer}
            extra={payload.note}
            className="mt-4"
          />
        </>
      )}
    </div>
  )
}
