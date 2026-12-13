import { useCallback, useEffect, useState } from "react"
import { BellRing, Loader2, MapPin, RefreshCw, Satellite } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatRelative } from "@/lib/format"
import { useZoneReport } from "@/lib/notification-center"
import { loadPushConfig, type PushConfig } from "@/services/push"
import {
  disableHazardWatch,
  enableHazardWatch,
  syncPushSubscription,
  useHazardWatchStatus,
} from "@/hooks/use-hazard-watch"
import { Button } from "@/components/ui/button"

/**
 * Pengaturan notifikasi perangkat: peringatan posisi (Web Push) dan status
 * jangkauan pemberitahuan KALDERA. Tidak ada klaim "aman" di sini — hanya
 * status apakah posisi berada di dalam jangkauan radius pemberitahuan.
 */
export function PushSettings({ className }: { className?: string }) {
  const watch = useHazardWatchStatus()
  const zone = useZoneReport()
  const [config, setConfig] = useState<PushConfig | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    loadPushConfig()
      .then((value) => {
        if (!cancelled) setConfig(value)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const refresh = useCallback(async () => {
    setBusy(true)
    try {
      await syncPushSubscription()
    } finally {
      setBusy(false)
    }
  }, [])

  const enabled = watch.enabled

  return (
    <section className={cn("rounded-2xl border border-border bg-card p-4 sm:p-5", className)} aria-labelledby="push-settings-title">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
            aria-hidden="true"
          >
            <BellRing className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h2 id="push-settings-title" className="text-sm font-semibold">
              Notifikasi HP
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              Peringatan gempa &amp; status gunung dikirim ke perangkat, termasuk saat aplikasi
              tertutup. Kanal ini bukan pengganti informasi resmi PVMBG/BMKG.
            </p>
          </div>
        </div>
      </div>

      <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
        <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
          <dt className="text-muted-foreground">Peringatan posisi</dt>
          <dd className={cn("mt-0.5 font-medium", enabled ? "text-status-1" : "text-foreground")}>
            {enabled ? "Aktif" : "Nonaktif"}
          </dd>
        </div>
        <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
          <dt className="text-muted-foreground">Izin notifikasi perangkat</dt>
          <dd className="mt-0.5 font-medium">
            {watch.notifications === "granted"
              ? "Diberikan"
              : watch.notifications === "denied"
                ? "Ditolak"
                : watch.notifications === "unsupported"
                  ? "Tidak didukung"
                  : "Belum diminta"}
          </dd>
        </div>
        <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 sm:col-span-2">
          <dt className="text-muted-foreground">Notifikasi latar belakang (server)</dt>
          <dd className="mt-0.5 font-medium">
            {config === null
              ? "Memeriksa…"
              : config.enabled
                ? "Tersedia"
                : "Belum tersedia di server ini"}
          </dd>
        </div>
      </dl>

      {watch.error ? (
        <p className="mt-2 rounded-lg bg-status-2/10 px-3 py-2 text-xs text-status-2">{watch.error}</p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          className="min-h-11 rounded-xl px-3.5"
          onClick={() => refresh()}
          disabled={busy || !watch.supported}
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <MapPin className="size-3.5" aria-hidden="true" />
          )}
          Perbarui posisi
        </Button>
        <Button
          variant="outline"
          className="min-h-11 rounded-xl px-3.5"
          onClick={() => {
            if (enabled) {
              disableHazardWatch()
              return
            }
            enableHazardWatch()
            void refresh()
          }}
          disabled={busy || !watch.supported}
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          {enabled ? "Matikan peringatan" : "Nyalakan peringatan"}
        </Button>
      </div>

      {zone ? (
        <div
          className={cn(
            "mt-3 flex items-start gap-2 rounded-lg border px-3 py-2",
            zone.state === "inside"
              ? "border-status-2/40 bg-status-2/10"
              : "border-border/70 bg-muted/30",
          )}
        >
          <Satellite
            className={cn(
              "mt-0.5 size-3.5 shrink-0",
              zone.state === "inside" ? "text-status-2" : "text-muted-foreground",
            )}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium leading-snug">{zone.text}</p>
            <p className="mt-1 text-[0.6875rem] leading-relaxed text-muted-foreground">
              {zone.disclaimer}
            </p>
            <p className="mt-1 text-[0.6875rem] text-muted-foreground">
              Sumber: {zone.source}
              {zone.source_time ? ` · waktu sumber ${formatRelative(zone.source_time)}` : ""} ·
              dinilai {formatRelative(new Date(zone.evaluated_at).toISOString())}
              {zone.stale ? " · data belum terkini" : ""}
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[0.6875rem] leading-relaxed text-muted-foreground">
          Status jangkauan akan muncul setelah posisi diperbarui. KALDERA tidak menetapkan status
          aman; radius pemberitahuan hanya ambang pemberitahuan kami.
        </p>
      )}
    </section>
  )
}
