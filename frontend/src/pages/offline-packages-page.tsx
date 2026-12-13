import { useEffect, useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { Download, HardDriveDownload, RefreshCw, Search, ShieldCheck, Trash2, TriangleAlert } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { loadVolcanoIndex } from "@/services/volcanoes"
import { downloadOfflinePackage, checkOfflineReadiness, packageAge, type ReadinessItem } from "@/offline/package-manager"
import { listStoredPackages, deleteStoredPackage, type StoredPackage } from "@/offline/db"
import { formatBytes, formatDateTime } from "@/lib/format"
import { levelMeta } from "@/lib/status"
import { Button } from "@/components/ui/button"
import { PhotoCredit, VolcanoPhoto } from "@/components/volcano/volcano-photo"
import { Progress } from "@/components/ui/progress"
import { ErrorState, LoadingBlock } from "@/components/shared/feedback"
import { cn } from "@/lib/utils"

export function OfflinePackagesPage() {
  const state = useApi("offline-volcanoes", (signal) => loadVolcanoIndex(signal))
  const [searchParams] = useSearchParams()
  const [stored, setStored] = useState<StoredPackage[]>([])
  const [progress, setProgress] = useState<Record<string, { step: string; ratio: number }>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [readiness, setReadiness] = useState<Record<string, ReadinessItem[]>>({})
  const [checking, setChecking] = useState<string | null>(null)
  const [query, setQuery] = useState(searchParams.get("gunung") ?? "")
  const [bulk, setBulk] = useState<{ done: number; total: number; current: string } | null>(null)

  const refresh = async () => setStored(await listStoredPackages())

  useEffect(() => {
    void refresh()
  }, [])

  const download = async (code: string): Promise<boolean> => {
    const volcano = state.data?.volcanoes.find((item) => item.code === code)
    if (!volcano) return false
    setErrors((current) => ({ ...current, [code]: "" }))
    setProgress((current) => ({ ...current, [code]: { step: "Menyiapkan", ratio: 0.02 } }))
    try {
      await downloadOfflinePackage(volcano, (step, ratio) => {
        setProgress((current) => ({ ...current, [code]: { step, ratio } }))
      })
      await refresh()
      setReadiness((current) => {
        const next = { ...current }
        delete next[code]
        return next
      })
      setProgress((current) => {
        const next = { ...current }
        delete next[code]
        return next
      })
      return true
    } catch (error) {
      setErrors((current) => ({ ...current, [code]: error instanceof Error ? error.message : "Unduhan gagal." }))
      setProgress((current) => {
        const next = { ...current }
        delete next[code]
        return next
      })
      return false
    }
  }

  /**
   * Unduh paket secara berurutan dengan dua jalur paralel: cukup cepat untuk
   * puluhan gunung, tanpa membanjiri backend/IndexedDB. Progres dihitung per
   * paket selesai; kegagalan satu paket tidak menghentikan sisanya.
   */
  const downloadAll = async (codes: string[]) => {
    const pending = codes.filter((code) => !storedByCode.has(code))
    if (!pending.length || bulk) return
    setBulk({ done: 0, total: pending.length, current: "" })
    let done = 0
    let index = 0
    const worker = async () => {
      while (index < pending.length) {
        const code = pending[index]
        index += 1
        const volcano = state.data?.volcanoes.find((item) => item.code === code)
        setBulk((current) => (current ? { ...current, current: volcano?.name ?? code } : current))
        await download(code)
        done += 1
        setBulk((current) => (current ? { ...current, done } : current))
      }
    }
    await Promise.all([worker(), worker()])
    setBulk(null)
  }

  const runCheck = async (record: StoredPackage) => {
    setChecking(record.key)
    const result = await checkOfflineReadiness(record)
    setReadiness((current) => ({ ...current, [record.key]: result }))
    setChecking(null)
  }

  const remove = async (key: string) => {
    await deleteStoredPackage(key)
    setReadiness((current) => {
      const next = { ...current }
      delete next[key]
      return next
    })
    await refresh()
  }

  const storedByCode = new Map(stored.map((record) => [record.magma_code, record]))
  const all = useMemo(() => state.data?.volcanoes ?? [], [state.data])
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return all
    return all.filter(
      (volcano) =>
        volcano.name.toLowerCase().includes(needle) ||
        volcano.code.toLowerCase().includes(needle) ||
        (volcano.province ?? "").toLowerCase().includes(needle),
    )
  }, [all, query])
  const missing = visible.filter((volcano) => !storedByCode.has(volcano.code))

  return (
    <div className="mx-auto w-full max-w-[1680px] px-3 pb-8 pt-4 sm:px-4">
      <header className="border-b border-border pb-3">
        <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">PAKET OFFLINE</p>
        <h1 className="mt-1 text-2xl font-semibold">Siapkan data sebelum kehilangan sinyal</h1>
        <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">
          Paket memuat status resmi terakhir, geometri jalur, dan snapshot cuaca. Periksa kesiapan sebelum berangkat; item yang gagal tetap ditampilkan.
        </p>
      </header>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex min-h-10 flex-1 items-center">
          <Search className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">Cari gunung</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari gunung, kode, atau provinsi"
            className="min-h-10 w-full rounded-md border border-input bg-background pl-8 pr-3 text-sm"
          />
        </label>
        <div className="flex items-center gap-2">
          <span className="text-[0.6875rem] text-muted-foreground">
            {storedByCode.size}/{all.length} paket tersimpan
          </span>
          <Button
            type="button"
            variant="outline"
            disabled={!missing.length || Boolean(bulk)}
            onClick={() => void downloadAll(missing.map((volcano) => volcano.code))}
          >
            <Download className="size-4" aria-hidden="true" />
            {bulk ? `Mengunduh ${bulk.done}/${bulk.total}` : `Unduh ${missing.length} paket`}
          </Button>
        </div>
      </div>
      {bulk ? (
        <p className="mt-1.5 text-[0.6875rem] text-muted-foreground" role="status" aria-live="polite">
          Sedang mengunduh {bulk.current} · {bulk.done}/{bulk.total} selesai. Biarkan tab ini terbuka.
        </p>
      ) : null}

      {state.loading && !state.data ? (
        <div className="mt-4"><LoadingBlock rows={3} label="Memuat gunung" /></div>
      ) : state.error ? (
        <div className="mt-4"><ErrorState message={state.error.message} onRetry={state.reload} /></div>
      ) : (
        <div className="mt-4 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visible.map((volcano) => {
            const record = storedByCode.get(volcano.code)
            const job = progress[volcano.code]
            const meta = levelMeta(volcano.level, volcano.level_label)
            const check = record ? readiness[record.key] : undefined
            const hasExtras = Boolean(record || job || errors[volcano.code] || check)
            return (
              <article
                key={volcano.code}
                className="overflow-hidden rounded-2xl border border-border bg-card"
                aria-labelledby={`pkg-${volcano.code}`}
              >
                <div className="relative h-[280px]">
                  <div className="absolute inset-0">
                    <VolcanoPhoto code={volcano.code} level={volcano.level} />
                  </div>
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[linear-gradient(to_top,rgba(10,9,8,0.96)_0%,rgba(16,16,16,0.35)_55%,transparent_100%)]"
                  />

                  <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-[18px]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor: meta.onPhoto,
                            boxShadow: `0 0 0 3px color-mix(in srgb, ${meta.onPhoto} 28%, transparent)`,
                          }}
                        />
                        <span className="rounded-full bg-black/40 px-2 py-[3px] text-[0.75rem] text-[#e7e5e4]">
                          Level {meta.short} · {meta.description}
                        </span>
                      </div>
                      {record ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/45 px-2 py-1 text-[0.6875rem] text-white">
                          <HardDriveDownload className="size-3" aria-hidden="true" />
                          tersimpan
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <h2
                          id={`pkg-${volcano.code}`}
                          className="text-[1.375rem] font-bold leading-tight text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]"
                        >
                          {volcano.name}
                        </h2>
                        <p className="text-[0.8125rem] text-[#d6d3d1]">{volcano.province ?? "provinsi tidak tersedia"}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => download(volcano.code)}
                          disabled={Boolean(job)}
                          className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-70"
                        >
                          {record ? <RefreshCw className="size-4" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
                          {record ? "Perbarui paket" : "Unduh paket"}
                        </button>
                        {record ? (
                          <>
                            <button
                              type="button"
                              onClick={() => runCheck(record)}
                              disabled={checking === record.key}
                              aria-label={`Cek kesiapan offline ${volcano.name}`}
                              title="Cek kesiapan offline"
                              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-[10px] border border-white/25 bg-black/35 px-3 text-[0.8125rem] font-medium text-white hover:bg-black/50 sm:justify-start"
                            >
                              <ShieldCheck className="size-4" aria-hidden="true" />
                              <span className="hidden sm:inline">{checking === record.key ? "Memeriksa…" : "Cek kesiapan"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => remove(record.key)}
                              aria-label={`Hapus paket ${volcano.name}`}
                              title="Hapus paket"
                              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] border border-white/25 bg-black/35 text-white hover:bg-black/50"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <PhotoCredit code={volcano.code} className="absolute bottom-1 right-3 rounded bg-black/35 px-1 text-[0.5625rem] text-white/70" />
                </div>

                {hasExtras ? (
                  <div className="space-y-2 bg-card px-4 py-3 text-[0.6875rem]">
                    {record ? (
                      <div className="rounded-md border border-border/70 bg-muted/30 px-2.5 py-2">
                        <p>Versi {record.version} · diunduh {packageAge(record.downloaded_at)}</p>
                        <p className="mt-0.5 text-muted-foreground">
                          {record.trails.length} jalur · {record.trail_conditions.length} snapshot cuaca · {formatBytes(record.size_bytes)} (perkiraan JSON)
                        </p>
                        <p className="mt-0.5 text-muted-foreground">Snapshot {formatDateTime(record.downloaded_at)}</p>
                      </div>
                    ) : null}

                    {job ? (
                      <div className="space-y-1">
                        <Progress value={job.ratio * 100} aria-label={`Unduhan ${volcano.name}`} />
                        <p className="text-muted-foreground" role="status">{job.step} · {Math.round(job.ratio * 100)}%</p>
                      </div>
                    ) : null}

                    {errors[volcano.code] ? (
                      <p className="flex items-start gap-1 text-status-4">
                        <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                        {errors[volcano.code]}
                      </p>
                    ) : null}

                    {check ? (
                      <ul className="space-y-1 border-t border-border/60 pt-2">
                        {check.map((item) => (
                          <li key={item.id} className="flex items-start gap-1.5">
                            <span
                              aria-hidden="true"
                              className={cn("mt-1 size-1.5 shrink-0 rounded-full", item.ok ? "bg-status-1" : "bg-status-4")}
                            />
                            <span className="min-w-0">
                              <span className="font-medium">{item.label}</span>
                              <span className={cn("ml-1", item.ok ? "text-muted-foreground" : "text-status-4")}>
                                {item.ok ? "berhasil" : "gagal"}
                              </span>
                              <span className="block text-muted-foreground">{item.detail}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}

                    {record ? (
                      <Link
                        to={`/rencana?gunung=${volcano.code}`}
                        className="inline-block text-[0.625rem] text-primary-ink underline decoration-dotted underline-offset-2"
                      >
                        Buat rencana dan mulai mode pendakian
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </article>
            )
          })}
        </div>
      )}

      <p className="mt-4 text-[0.625rem] leading-relaxed text-muted-foreground">
        Paket disimpan di IndexedDB perangkat ini. Menghapus data situs akan menghapus paket. Tile topografi belum dibundel
        server; peta mode pendakian memakai sketsa geometri jalur yang tersimpan.
      </p>
    </div>
  )
}
