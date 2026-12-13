import { useMemo } from "react"
import { cn } from "@/lib/utils"
import { compactDuration, monthLabel } from "@/lib/hike-stats"
import type { ActivityBucket, HikeMetric } from "@/lib/hike-stats"

const LABEL: Record<HikeMetric, (value: number) => string> = {
  duration: (value) => compactDuration(value),
  distance: (value) => `${value.toFixed(1).replace(".", ",")} km`,
  elevation: (value) => `${Math.round(value)} m`,
}

/**
 * Grafik garis 12 minggu terakhir (jarak) ala training log. Skala sumbu-y
 * selalu mulai dari nol; label atas menampilkan nilai puncak yang nyata,
 * bukan target.
 */
export function WeekSparkline({
  buckets,
  metric = "distance",
  className,
}: {
  buckets: ActivityBucket[]
  metric?: HikeMetric
  className?: string
}) {
  const { points, peak, total, labels } = useMemo(() => {
    const values = buckets.map((bucket) =>
      metric === "distance" ? bucket.distanceKm : metric === "elevation" ? (bucket.elevationM ?? 0) : bucket.durationMin,
    )
    const max = Math.max(1, ...values)
    const width = 320
    const height = 84
    const step = buckets.length > 1 ? width / (buckets.length - 1) : width
    const coords = values.map((value, index) => {
      const x = index * step
      const y = height - (value / max) * (height - 10) - 6
      return [Number(x.toFixed(1)), Number(y.toFixed(1))] as const
    })
    // Label bulan hanya saat berganti bulan agar tidak bertumpuk.
    const monthSpans: { text: string; index: number }[] = []
    buckets.forEach((bucket, index) => {
      const text = monthLabel(bucket.startIndex)
      if (!monthSpans.length || monthSpans[monthSpans.length - 1].text !== text) {
        monthSpans.push({ text, index })
      }
    })
    return {
      points: coords,
      peak: max,
      total: values.reduce((sum, value) => sum + value, 0),
      labels: monthSpans,
    }
  }, [buckets, metric])

  return (
    <div className={cn("flex flex-col", className)}>
      <div className="mb-1 flex items-center justify-between text-[0.625rem] text-muted-foreground">
        <span>12 minggu terakhir</span>
        <span className="font-mono tabular">tertinggi {LABEL[metric](peak)}</span>
      </div>
      <svg viewBox="0 0 320 84" className="h-[84px] w-full" role="img" aria-label={`Grafik 12 minggu, total ${LABEL[metric](total)}`}>
        {[14, 45, 78].map((y) => (
          <line key={y} x1="0" y1={y} x2="320" y2={y} stroke="var(--border)" strokeWidth="1" />
        ))}
        <polyline
          points={points.map(([x, y]) => `${x},${y}`).join(" ")}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map(([x, y], index) => (
          <circle
            key={index}
            cx={x}
            cy={y}
            r={index === points.length - 1 ? 4.5 : 2.6}
            fill="var(--primary)"
            stroke="var(--card)"
            strokeWidth="1"
          />
        ))}
      </svg>
      <div className="relative mt-1 h-3.5" aria-hidden="true">
        {labels.map((entry) => (
          <span
            key={`${entry.text}-${entry.index}`}
            className="absolute top-0 font-mono text-[0.5625rem] text-muted-foreground"
            style={{
              left: `${(entry.index / Math.max(1, buckets.length - 1)) * 100}%`,
              transform: entry.index === 0 ? undefined : "translateX(-50%)",
            }}
          >
            {entry.text}
          </span>
        ))}
      </div>
      <p className="sr-only">
        Total {LABEL[metric](total)} dalam 12 minggu terakhir.
      </p>
    </div>
  )
}
