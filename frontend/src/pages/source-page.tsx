import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Database, Info, Search } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { loadSource } from "@/services/source"
import { formatDate, formatNumber, formatTime } from "@/lib/format"
import { levelMeta } from "@/lib/status"
import { LoadingBlock, ErrorState, EmptyState } from "@/components/shared/feedback"
import { SourceFooter } from "@/components/shared/source-footer"
import { StaleBanner } from "@/components/shared/notices"
import { PhotoCredit, VolcanoPhoto } from "@/components/volcano/volcano-photo"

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

          <div className="mt-5 space-y-[22px]">
            {payload.data.volcanoes.map((volcano) => {
              const meta = levelMeta(volcano.ga_status, volcano.level_label_from_source)
              const raw = volcano.raw
              const varRows = payload.data.var?.[volcano.code] ?? []
              const levelText = volcano.ga_status ? `Level ${meta.short} · ${meta.description}` : "Level tidak diketahui"
              const statusText = volcano.ga_status ? `${meta.description} (Level ${meta.short})` : "tidak diketahui"
              const elevation = typeof raw.ga_elev_gapi === "number" ? formatNumber(raw.ga_elev_gapi) : "—"
              const lat = typeof raw.ga_lat_gapi === "number" ? raw.ga_lat_gapi.toFixed(3).replace(".", ",") : "—"
              const lon = typeof raw.ga_lon_gapi === "number" ? raw.ga_lon_gapi.toFixed(3).replace(".", ",") : "—"

              return (
                <article
                  key={volcano.code}
                  className="overflow-hidden rounded-2xl border border-border bg-card"
                  aria-labelledby={`sumber-${volcano.code}`}
                >
                  <div className="relative h-[240px] sm:h-[260px]">
                    <div className="absolute inset-0">
                      <VolcanoPhoto code={volcano.code} level={volcano.ga_status} />
                    </div>
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_0%,transparent_58%,var(--card)_100%)]"
                    />

                    <div className="absolute left-4 top-4 flex items-center gap-2 sm:left-5">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: meta.onPhoto,
                          boxShadow: `0 0 0 3px color-mix(in srgb, ${meta.onPhoto} 25%, transparent)`,
                        }}
                      />
                      <span className="rounded-full bg-black/35 px-2 py-[3px] text-[0.6875rem] uppercase tracking-[0.06em] text-[#d6d3d1]">
                        {volcano.code} · {raw.ga_prov_gapi ?? "provinsi tidak tersedia"}
                      </span>
                    </div>

                    <div className="absolute inset-x-4 bottom-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 sm:inset-x-5">
                      <h2
                        id={`sumber-${volcano.code}`}
                        className="text-[1.375rem] font-bold leading-tight text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.55)] sm:text-[1.625rem]"
                      >
                        {volcano.name}
                      </h2>
                      <span
                        className="rounded-full bg-black/45 px-3 py-1 text-[0.8125rem] font-semibold"
                        style={{ color: meta.onPhoto }}
                      >
                        {levelText}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
                    <ul className="grid gap-x-7 gap-y-2.5 text-sm leading-relaxed text-muted-foreground sm:grid-cols-2">
                      <li className="flex gap-2.5">
                        <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
                        <span>Status <strong className="font-semibold text-foreground">{statusText}</strong>, berlaku sejak {formatDate(volcano.level_since)}</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
                        <span>Elevasi <strong className="font-semibold text-foreground">{elevation} mdpl</strong></span>
                      </li>
                      <li className="flex gap-2.5">
                        <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
                        <span>Koordinat <strong className="font-semibold text-foreground">{lat}, {lon}</strong></span>
                      </li>
                      <li className="flex gap-2.5">
                        <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
                        <span>Kabupaten/Kota: <strong className="font-semibold text-foreground">{raw.ga_kab_gapi ?? "tidak tercatat"}</strong></span>
                      </li>
                      <li className="flex gap-2.5">
                        <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
                        <span>Sumber data: <strong className="font-semibold text-foreground">MAGMA (ESDM)</strong></span>
                      </li>
                      <li className="flex gap-2.5">
                        <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
                        <span>Snapshot diambil {formatDate(volcano.fetched_at)}, pukul {formatTime(volcano.fetched_at)} WIB</span>
                      </li>
                      <li className="flex gap-2.5">
                        <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
                        <span>Peringatan VONA: <strong className="font-semibold text-foreground">{raw.has_vona ? "tersedia" : "tidak tercatat"}</strong></span>
                      </li>
                      <li className="flex gap-2.5">
                        <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
                        <span>Pemetaan level: <strong className="font-semibold text-foreground">tidak diubah</strong></span>
                      </li>
                    </ul>

                    {varRows.length ? (
                      <details className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
                        <summary className="cursor-pointer text-xs text-muted-foreground">
                          Catatan VAR terakhir (nilai mentah, {varRows.length} laporan)
                        </summary>
                        <ul className="mt-2 space-y-1.5">
                          {varRows.slice(0, 3).map((row, index) => (
                            <li key={row.noticenumber ?? index} className="rounded border border-border/60 bg-card/60 p-2 text-[0.6875rem]">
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
                      </details>
                    ) : null}

                    <div className="flex flex-wrap items-start justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
                      <p className="flex items-start gap-1.5">
                        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        <span>Label visual KALDERA — nilai sumber (MAGMA) tetap yang otoritatif</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <PhotoCredit code={volcano.code} className="text-[0.625rem] text-muted-foreground" />
                        <Link
                          to={`/gunung/${volcano.code}`}
                          className="inline-flex min-h-11 items-center rounded-md border border-primary/45 bg-primary/12 px-3 text-[0.75rem] font-semibold text-primary-ink hover:bg-primary/20 sm:min-h-8 sm:text-[0.6875rem]"
                        >
                          Detail
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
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
            className="mt-5"
          />
        </>
      )}
    </div>
  )
}
