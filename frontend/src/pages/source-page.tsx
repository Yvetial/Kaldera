import { useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Database, Search } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { useMediaQuery } from "@/hooks/use-media-query"
import { loadSource } from "@/services/source"
import { LoadingBlock, ErrorState, EmptyState } from "@/components/shared/feedback"
import { SourceFooter } from "@/components/shared/source-footer"
import { StaleBanner } from "@/components/shared/notices"
import { SourceCardStack } from "@/components/source/source-card-stack"
import { SourceVolcanoCard } from "@/components/source/source-volcano-card"

export function SourcePage() {
  const [params, setParams] = useSearchParams()
  const code = params.get("code") ?? ""
  const [draft, setDraft] = useState(code)
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const state = useApi(`source:${code}`, (signal) => loadSource(code || undefined, 5, signal))

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const next = new URLSearchParams()
    if (draft.trim()) next.set("code", draft.trim().toUpperCase())
    setParams(next)
  }

  const payload = state.data
  const volcanoes = payload?.data.volcanoes ?? []
  const varByCode = payload?.data.var ?? {}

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
      ) : !volcanoes.length ? (
        <div className="mt-4">
          <EmptyState
            title="Kode gunung tidak ditemukan"
            description="Tidak ada gunung dengan kode itu di cache MAGMA. Periksa kembali kode tiga hurufnya, mis. KRA, MER, atau AGU."
            icon={<Database className="size-4" />}
          />
        </div>
      ) : (
        <>
          <div className="mt-3">
            <StaleBanner stale={payload.stale} fetchedAt={payload.fetched_at} sourceTime={payload.source_time} onRefresh={state.reload} refreshing={state.loading} />
          </div>

          {isDesktop ? (
            <div className="mt-5 space-y-[22px]">
              {volcanoes.map((volcano) => (
                <SourceVolcanoCard key={volcano.code} volcano={volcano} varRows={varByCode[volcano.code] ?? []} />
              ))}
            </div>
          ) : (
            <SourceCardStack volcanoes={volcanoes} varByCode={varByCode} className="pb-2" />
          )}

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
