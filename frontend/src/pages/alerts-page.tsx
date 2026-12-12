import { useMemo, useRef, useState } from "react"
import { useMediaQuery } from "@/hooks/use-media-query"
import { AlertTriangle, ArrowUpRight, Clock3, ExternalLink, Radio, X } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { listAlerts, loadAlert } from "@/services/alerts"
import type { AlertDetail, AlertItem } from "@/types/api"
import { formatDateTime, formatRelative } from "@/lib/format"
import { EmptyState, ErrorState, LoadingBlock } from "@/components/shared/feedback"
import { StaleBanner } from "@/components/shared/notices"
import { SourceFooter } from "@/components/shared/source-footer"
import { MagmaActivityPanel } from "@/components/hazards/magma-activity-panel"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { useMagmaActivity } from "@/hooks/use-magma-activity"
import { cn } from "@/lib/utils"

type Filter = "all" | "ven" | "vona"

export function AlertsPage() {
  const [filter, setFilter] = useState<Filter>("all")
  const [selected, setSelected] = useState<string | null>(null)
  const listState = useApi(`alerts:${filter}`, (signal) =>
    listAlerts({ kind: filter === "all" ? undefined : filter, limit: 100 }, signal),
  )
  const detailState = useApi(`alert:${selected ?? "none"}`, (signal) =>
    selected ? loadAlert(selected, signal) : Promise.resolve(null),
  )

  // `lg` adalah ambang tata letak dua kolom; di bawah itu detail dibuka lewat dialog.
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const activity = useMagmaActivity()
  const alerts = useMemo(() => listState.data?.data ?? [], [listState.data])
  const active = alerts.find((item) => item.identifier === selected) ?? null
  // Simpan tombol daftar agar fokus kembali ke peringatan yang dibuka setelah
  // dialog ditutup (dialog mobile dikendalikan manual, tanpa DialogTrigger).
  const itemRefs = useRef(new Map<string, HTMLButtonElement>())
  const closeDetail = () => {
    const previous = selected
    setSelected(null)
    if (previous) requestAnimationFrame(() => itemRefs.current.get(previous)?.focus())
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-8 pt-4 sm:px-4">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
        <div>
          <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">PERINGATAN CAP</p>
          <h1 className="mt-1 text-2xl font-semibold">Peringatan letusan dan abu vulkanik</h1>
          <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">
            Daftar VEN dan VONA dari MAGMA. Peringatan bukan status keseluruhan gunung; baca status resmi di halaman gunung.
          </p>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border p-0.5" role="group" aria-label="Filter jenis peringatan">
          {(["all", "ven", "vona"] as Filter[]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setFilter(value)
                setSelected(null)
              }}
              aria-pressed={filter === value}
              className={cn(
                "min-h-8 rounded px-2.5 text-xs",
                filter === value ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value === "all" ? "Semua" : value.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {listState.data ? (
        <div className="mt-3">
          <StaleBanner
            stale={listState.data.stale}
            fetchedAt={listState.data.fetched_at}
            onRefresh={listState.reload}
            refreshing={listState.loading}
          />
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div>
          {listState.loading && !alerts.length ? (
            <LoadingBlock rows={4} label="Memuat peringatan" />
          ) : listState.error ? (
            <ErrorState message={listState.error.message} onRetry={listState.reload} />
          ) : alerts.length === 0 ? (
            <EmptyState
              title="Belum ada peringatan"
              description="Cache CAP tidak memuat peringatan untuk filter ini. Periksa kembali setelah worker memperbarui data."
              icon={<AlertTriangle className="size-4" />}
            />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {alerts.map((alert) => {
                const isActive = selected === alert.identifier
                return (
                  <li key={alert.identifier}>
                    <button
                      type="button"
                      ref={(node) => {
                        if (node) itemRefs.current.set(alert.identifier, node)
                        else itemRefs.current.delete(alert.identifier)
                      }}
                      onClick={() => setSelected(alert.identifier)}
                      aria-current={isActive ? "true" : undefined}
                      className={cn("flex w-full items-start gap-3 px-3 py-3 text-left hover:bg-accent/40", isActive && "bg-accent/50")}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-1 flex size-7 shrink-0 items-center justify-center rounded-full border",
                          alert.kind === "vona" ? "border-status-3/40 text-status-3" : "border-status-4/40 text-status-4",
                        )}
                      >
                        {alert.kind === "vona" ? <Radio className="size-3.5" /> : <AlertTriangle className="size-3.5" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[0.5625rem] tracking-[0.12em] text-muted-foreground">{alert.kind.toUpperCase()}</span>
                          {alert.expired ? <span className="rounded border border-border px-1 text-[0.5625rem] text-muted-foreground">kedaluwarsa</span> : null}
                          {alert.stale ? <span className="text-[0.5625rem] text-stale">snapshot lama</span> : null}
                        </span>
                        <span className="mt-0.5 block text-sm font-medium leading-snug">{alert.title}</span>
                        <span className="mt-0.5 block line-clamp-2 text-xs text-muted-foreground">{alert.summary}</span>
                        <span className="mt-1 flex items-center gap-1 text-[0.625rem] text-muted-foreground">
                          <Clock3 className="size-3" aria-hidden="true" />
                          {formatDateTime(alert.sent)} · {formatRelative(alert.sent)}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {listState.data ? (
            <SourceFooter
              source={listState.data.source}
              fetchedAt={listState.data.fetched_at}
              stale={listState.data.stale}
              disclaimer={listState.data.disclaimer}
              className="mt-3"
              compact
            />
          ) : null}
        </div>

        {/* Detail menempel di samping daftar pada layar lebar; di ponsel detail
            dibuka sebagai dialog (lihat di bawah) supaya tidak jatuh ke dasar
            halaman setelah seluruh daftar. */}
        <aside className="hidden lg:sticky lg:top-4 lg:block lg:self-start">
          {!selected ? (
            <div className="rounded-lg border border-dashed border-border bg-card/50 p-5 text-sm text-muted-foreground">
              Pilih satu peringatan untuk membaca isi CAP dan detail waktunya.
            </div>
          ) : detailState.loading && !detailState.data ? (
            <LoadingBlock rows={3} label="Memuat detail CAP" />
          ) : detailState.error ? (
            <ErrorState message={detailState.error.message} onRetry={detailState.reload} />
          ) : active && detailState.data ? (
            <AlertDetail active={active} detail={detailState.data} onClose={closeDetail} />
          ) : (
            <EmptyState title="Detail tidak tersedia" description="Peringatan tidak ditemukan di cache." icon={<ArrowUpRight className="size-4" />} />
          )}
        </aside>
      </div>

      <Dialog
        open={!isDesktop && Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) closeDetail()
        }}
      >
        <DialogContent showCloseButton={false} className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogDescription className="sr-only">Isi peringatan CAP dari MAGMA.</DialogDescription>
          {detailState.loading && !detailState.data ? (
            <LoadingBlock rows={3} label="Memuat detail CAP" />
          ) : detailState.error ? (
            <ErrorState message={detailState.error.message} onRetry={detailState.reload} />
          ) : active && detailState.data ? (
            <AlertDetail active={active} detail={detailState.data} onClose={closeDetail} dialog />
          ) : (
            <EmptyState title="Detail tidak tersedia" description="Peringatan tidak ditemukan di cache." icon={<ArrowUpRight className="size-4" />} />
          )}
        </DialogContent>
      </Dialog>

      <MagmaActivityPanel digest={activity.digest} loading={activity.loading} onRefresh={activity.reload} />
    </div>
  )
}

/** Isi satu peringatan CAP. Dipakai di panel samping (layar lebar) dan di dialog (ponsel). */
function AlertDetail({
  active,
  detail,
  onClose,
  dialog = false,
}: {
  active: AlertItem
  detail: AlertDetail
  onClose: () => void
  dialog?: boolean
}) {
  return (
    <section
      className={cn("overflow-hidden rounded-lg border border-border bg-card", dialog && "border-0")}
      aria-labelledby={dialog ? undefined : "alert-detail-title"}
    >
      <div className="flex items-start justify-between gap-2 border-b border-border/70 px-4 py-3">
        <div>
          <p className="font-mono text-[0.5625rem] tracking-[0.14em] text-muted-foreground">{active.kind.toUpperCase()} · CAP</p>
          {dialog ? (
            <DialogTitle className="mt-0.5 text-sm font-semibold leading-snug">{active.title}</DialogTitle>
          ) : (
            <h2 id="alert-detail-title" className="mt-0.5 text-sm font-semibold leading-snug">{active.title}</h2>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup detail"
          className="flex size-8 shrink-0 items-center justify-center rounded hover:bg-accent"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-3 px-4 py-3.5 text-sm">
        <dl className="grid grid-cols-2 gap-2 text-xs">
          <div><dt className="text-muted-foreground">Diterbitkan</dt><dd className="font-mono">{formatDateTime(active.sent)}</dd></div>
          <div><dt className="text-muted-foreground">Berakhir</dt><dd className="font-mono">{formatDateTime(active.expires)}</dd></div>
          <div><dt className="text-muted-foreground">Status</dt><dd>{detail.cap?.status ?? "tidak tersedia"}</dd></div>
          <div><dt className="text-muted-foreground">Tingkat</dt><dd>{detail.cap?.severity ?? "tidak tersedia"}</dd></div>
        </dl>
        <p className="whitespace-pre-line leading-relaxed">{active.summary}</p>
        {detail.cap?.description && detail.cap.description !== active.summary ? (
          <div>
            <p className="text-xs font-medium text-muted-foreground">Deskripsi CAP</p>
            <p className="mt-1 whitespace-pre-line text-[0.8125rem] leading-relaxed">{detail.cap.description}</p>
          </div>
        ) : null}
        {detail.cap?.instruction ? (
          <div className="rounded-md border border-status-2/40 bg-status-2/10 p-2.5">
            <p className="text-xs font-medium">Instruksi sumber</p>
            <p className="mt-1 whitespace-pre-line text-[0.8125rem]">{detail.cap.instruction}</p>
          </div>
        ) : null}
        {active.link ? (
          <a href={active.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary-ink underline decoration-dotted underline-offset-2">
            Buka notis di sumber MAGMA
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        ) : null}
        <SourceFooter
          source="MAGMA Indonesia, PVMBG"
          fetchedAt={active.fetched_at}
          stale={active.stale}
          disclaimer="Isi CAP ditampilkan apa adanya. Peringatan ini tidak menggantikan status resmi gunung."
          compact
        />
      </div>
    </section>
  )
}
