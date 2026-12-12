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
    <div className="mx-auto w-full max-w-5xl px-3 pb-8 pt-4 sm:px-4">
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
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {visible.map((volcano) => {
            const record = storedByCode.get(volcano.code)
            const job = progress[volcano.code]
            const meta = levelMeta(volcano.level, volcano.level_label)
            const check = record ? readiness[record.key] : undefined
            return (
              <section key={volcano.code} className="rounded-lg border border-border bg-card p-3.5" aria-labelledby={`pkg-${volcano.code}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 id={`pkg-${volcano.code}`} className="truncate text-sm font-semibold">{volcano.name}</h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem] text-muted-foreground">
                      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: meta.color }} />
                      {volcano.level_label} · {volcano.province ?? "provinsi tidak tersedia"}
                    </p>
                  </div>
                  {record ? (
                    <span className="inline-flex items-center gap-1 rounded border border-status-1/40 bg-status-1/10 px-1.5 py-0.5 text-[0.625rem]">
                      <HardDriveDownload className="size-3" aria-hidden="true" />
                      tersimpan
                    </span>
                  ) : null}
                </div>

                {record ? (
                  <div className="mt-2 rounded-md border border-border/70 bg-muted/30 px-2.5 py-2 text-[0.6875rem]">
                    <p>Versi {record.version} · diunduh {packageAge(record.downloaded_at)}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      {record.trails.length} jalur · {record.trail_conditions.length} snapshot cuaca · {formatBytes(record.size_bytes)} (perkiraan JSON)
                    </p>
                    <p className="mt-0.5 text-muted-foreground">Snapshot {formatDateTime(record.downloaded_at)}</p>
                  </div>
                ) : (
                  <p className="mt-2 text-[0.6875rem] text-muted-foreground">
                    Ukuran tergantung jumlah jalur dan prakiraan. Unduhan meminta konfirmasi sebelum menulis penyimpanan.
                  </p>
                )}

                {job ? (
                  <div className="mt-2 space-y-1">
                    <Progress value={job.ratio * 100} aria-label={`Unduhan ${volcano.name}`} />
                    <p className="text-[0.625rem] text-muted-foreground" role="status">{job.step} · {Math.round(job.ratio * 100)}%</p>
                  </div>
                ) : null}

                {errors[volcano.code] ? (
                  <p className="mt-2 flex items-start gap-1 text-[0.6875rem] text-status-4">
                    <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                    {errors[volcano.code]}
                  </p>
                ) : null}

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Button size="sm" variant={record ? "outline" : "default"} onClick={() => download(volcano.code)} disabled={Boolean(job)}>
                    {record ? <RefreshCw className="size-3.5" aria-hidden="true" /> : <Download className="size-3.5" aria-hidden="true" />}
                    {record ? "Perbarui paket" : "Unduh paket"}
                  </Button>
                  {record ? (
                    <>
                      <Button size="sm" variant="outline" onClick={() => runCheck(record)} disabled={checking === record.key}>
                        <ShieldCheck className="size-3.5" aria-hidden="true" />
                        {checking === record.key ? "Memeriksa…" : "Cek kesiapan offline"}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(record.key)} aria-label={`Hapus paket ${volcano.name}`}>
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </>
                  ) : null}
                </div>

                {check ? (
                  <ul className="mt-2.5 space-y-1 border-t border-border/60 pt-2 text-[0.6875rem]">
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
                    className="mt-2 inline-block text-[0.625rem] text-primary-ink underline decoration-dotted underline-offset-2"
                  >
                    Buat rencana dan mulai mode pendakian
                  </Link>
                ) : null}
              </section>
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
