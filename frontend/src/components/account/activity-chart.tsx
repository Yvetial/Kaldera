import { useMemo } from "react"
import { cn } from "@/lib/utils"
import { METRIC_LABEL } from "@/lib/hike-stats"
import { formatMetric } from "@/lib/hike-stats"
import type { ActivityBucket, HikeMetric } from "@/lib/hike-stats"

/** Chip metrik Waktu/Jarak/Elevasi. */
export function MetricChips({
  metric,
  onChange,
  className,
}: {
  metric: HikeMetric
  onChange: (metric: HikeMetric) => void
  className?: string
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)} role="group" aria-label="Metrik aktivitas">
      {(Object.keys(METRIC_LABEL) as HikeMetric[]).map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={metric === key}
          onClick={() => onChange(key)}
          className={cn(
            "min-h-9 rounded-lg border px-2.5 text-xs font-medium transition-colors",
            metric === key
              ? "border-primary/50 bg-primary/12 font-semibold text-foreground"
              : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          {METRIC_LABEL[key]}
        </button>
      ))}
    </div>
  )
}

/**
 * Grafik batang aktivitas. Nilai nol dibuat sebagai garis dasar agar tidak
 * terlihat seperti data hilang; tabel `sr-only` membawa nilai yang sama untuk
 * pembaca layar.
 */
export function ActivityChart({
  buckets,
  metric,
  scope,
  className,
}: {
  buckets: ActivityBucket[]
  metric: HikeMetric
  scope: "week" | "month"
  className?: string
}) {
  const values = useMemo(
    () =>
      buckets.map((bucket) =>
        metric === "distance"
          ? bucket.distanceKm
          : metric === "elevation"
            ? (bucket.elevationM ?? 0)
            : bucket.durationMin,
      ),
    [buckets, metric],
  )
  const peak = Math.max(1, ...values)
  const hasData = values.some((value) => value > 0)

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="relative flex h-28 items-end gap-1.5 border-b border-border/70" aria-hidden="true">
        <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border/60" />
        {hasData ? (
          <span className="pointer-events-none absolute -top-4 right-0 font-mono text-[0.5625rem] text-muted-foreground">
            tertinggi {formatMetric(peak, metric)}
          </span>
        ) : null}
        {buckets.map((bucket, index) => {
          const value = values[index]
          const height = value > 0 ? Math.max(6, Math.round((value / peak) * 100)) : 0
          return (
            <div key={bucket.startIndex} className="flex h-full min-w-0 flex-1 items-end">
              <div
                className={cn(
                  "w-full rounded-t-[3px] transition-[height] duration-300 motion-reduce:transition-none",
                  value > 0 ? "bg-primary/85" : "bg-border",
                )}
                style={{ height: value > 0 ? `${height}%` : "2px" }}
                title={`${bucket.label}: ${formatMetric(value, metric)}`}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-1.5 flex gap-1.5" aria-hidden="true">
        {buckets.map((bucket, index) => (
          <span
            key={bucket.startIndex}
            className="min-w-0 flex-1 truncate text-center font-mono text-[0.5625rem] text-muted-foreground"
          >
            {/* Mingguan: label tiap 3 titik agar tidak bertumpuk di ponsel. */}
            {scope === "month" && index % 3 !== 0 ? "" : bucket.label}
          </span>
        ))}
      </div>

      <table className="sr-only">
        <caption>{`Aktivitas per ${scope === "month" ? "minggu" : "hari"} (${METRIC_LABEL[metric]})`}</caption>
        <thead>
          <tr>
            <th scope="col">Periode</th>
            <th scope="col">Pendakian</th>
            <th scope="col">{METRIC_LABEL[metric]}</th>
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket, index) => (
            <tr key={bucket.startIndex}>
              <th scope="row">{bucket.label}</th>
              <td>{bucket.hikes}</td>
              <td>{formatMetric(values[index], metric)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
