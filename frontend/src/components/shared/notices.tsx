import type { ReactNode } from "react"
import { AlertTriangle, CloudOff, FlaskConical, RefreshCw, Wifi } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatDateTime } from "@/lib/format"

type BannerTone = "warning" | "danger" | "info" | "neutral"

const TONES: Record<BannerTone, string> = {
  warning: "border-status-2/45 bg-status-2/10 text-foreground",
  danger: "border-status-4/45 bg-status-4/10 text-foreground",
  info: "border-border bg-card text-foreground",
  neutral: "border-border bg-muted/60 text-foreground",
}

export function InlineBanner({
  tone = "info",
  icon,
  title,
  children,
  action,
  className,
}: {
  tone?: BannerTone
  icon?: ReactNode
  title: string
  children?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-start gap-3 rounded-lg border px-3.5 py-2.5 text-sm",
        TONES[tone],
        className,
      )}
    >
      {icon ? <span className="mt-0.5 shrink-0" aria-hidden="true">{icon}</span> : null}
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {children ? <div className="mt-0.5 text-[0.8125rem] text-muted-foreground">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

/** Data resmi yang sudah melewati ambang kesegaran tidak boleh tampil sebagai data terkini. */
export function StaleBanner({
  stale,
  fetchedAt,
  sourceTime,
  onRefresh,
  refreshing,
  className,
}: {
  stale: boolean
  fetchedAt?: string | null
  sourceTime?: string | null
  onRefresh?: () => void
  refreshing?: boolean
  className?: string
}) {
  if (!stale) return null
  const stamp = sourceTime
    ? `waktu data resmi ${formatDateTime(sourceTime)}`
    : fetchedAt
      ? `snapshot diambil ${formatDateTime(fetchedAt)}`
      : "waktu snapshot tidak diketahui"
  return (
    <InlineBanner
      tone="warning"
      icon={<AlertTriangle className="size-4" />}
      title="Data ini bukan data terkini"
      action={
        onRefresh ? (
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium hover:bg-accent disabled:opacity-60"
          >
            <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden="true" />
            Muat ulang
          </button>
        ) : null
      }
      className={className}
    >
      Snapshot ini {stamp}. Kondisi di lapangan dapat berubah; periksa MAGMA atau pengelola jalur.
    </InlineBanner>
  )
}

export function DemoModeBanner({ visible, className }: { visible: boolean; className?: string }) {
  if (!visible) return null
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2 border-b border-status-2/40 bg-status-2/15 px-3 py-1.5 text-center text-xs font-medium text-foreground sm:justify-center",
        className,
      )}
    >
      <FlaskConical className="size-3.5 shrink-0" aria-hidden="true" />
      Mode demo — sebagian data adalah contoh, bukan data terkini.
    </div>
  )
}

export function OfflineBadge({
  online,
  queued = 0,
  className,
}: {
  online: boolean
  queued?: number
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex min-h-7 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        online
          ? "border-status-1/40 bg-status-1/10 text-foreground"
          : "border-status-2/50 bg-status-2/15 text-foreground",
        className,
      )}
    >
      {online ? <Wifi className="size-3.5" aria-hidden="true" /> : <CloudOff className="size-3.5" aria-hidden="true" />}
      {online ? "Terhubung" : "Offline"}
      {!online && queued > 0 ? <span className="tabular">· {queued} tertunda</span> : null}
    </span>
  )
}
