import type { ReactNode } from "react"
import { AlertCircle, Inbox, Loader2, RefreshCw } from "lucide-react"
import { cn } from "@/lib/utils"

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: {
  title: string
  description: string
  icon?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-xl border border-dashed border-border bg-card/50 p-6", className)}>
      <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
        {icon ?? <Inbox className="size-4.5" />}
      </span>
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="mt-1 max-w-[52ch] text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  )
}

export function ErrorState({
  title = "Data tidak dapat dimuat",
  message,
  hint,
  onRetry,
  className,
}: {
  title?: string
  message: string
  hint?: string | null
  onRetry?: () => void
  className?: string
}) {
  return (
    <div role="alert" className={cn("rounded-xl border border-status-4/35 bg-status-4/5 p-5", className)}>
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-4.5 shrink-0 text-status-4" aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
          {hint ? <p className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-accent"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Coba lagi
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

export function LoadingBlock({ label = "Memuat data", rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div role="status" aria-live="polite" className="space-y-2.5">
      <span className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        {label}
      </span>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="h-16 animate-pulse rounded-lg bg-muted" />
      ))}
    </div>
  )
}

export function SkeletonLine({ className }: { className?: string }) {
  return <div className={cn("h-3 animate-pulse rounded bg-muted", className)} />
}
