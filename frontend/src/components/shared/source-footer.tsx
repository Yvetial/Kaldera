import { Link } from "react-router-dom"
import { formatDate, formatDateTime } from "@/lib/format"
import { Database, Info } from "lucide-react"
import { cn } from "@/lib/utils"

type SourceFooterProps = {
  source: string
  sourceTime?: string | null
  fetchedAt?: string | null
  stale?: boolean
  disclaimer?: string
  extra?: string
  className?: string
  compact?: boolean
}

/** Satu-satunya tempat atribusi kebencanaan ditulis. Jangan mengarang nilai. */
export function SourceFooter({
  source,
  sourceTime,
  fetchedAt,
  stale,
  disclaimer,
  extra,
  className,
  compact = false,
}: SourceFooterProps) {
  return (
    <footer
      className={cn(
        "flex flex-col gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground",
        compact ? "gap-1" : "gap-2",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Database aria-hidden="true" className="size-3.5 shrink-0" />
        <span>
          Sumber: <span className="text-foreground">{source}</span>
        </span>
        {sourceTime ? <span aria-hidden="true">·</span> : null}
        {sourceTime ? <span>waktu data {formatDate(sourceTime)}</span> : null}
        {fetchedAt ? (
          <>
            <span aria-hidden="true">·</span>
            <span>diambil {formatDateTime(fetchedAt)}</span>
          </>
        ) : null}
        {stale ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-status-2/50 bg-status-2/10 px-2 py-0.5 text-[0.6875rem] text-foreground">
            <Info aria-hidden="true" className="size-3" />
            data sudah lama
          </span>
        ) : null}
      </div>
      {extra ? <p>{extra}</p> : null}
      {disclaimer ? <p className="max-w-[70ch]">{disclaimer}</p> : null}
      <p>
        <Link to="/bantuan" className="underline decoration-dotted underline-offset-2 hover:text-foreground">
          Batasan data
        </Link>
      </p>
    </footer>
  )
}
