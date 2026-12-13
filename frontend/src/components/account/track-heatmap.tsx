import { useMemo } from "react"
import { cn } from "@/lib/utils"
import { hikeDayIndex, todayIndex, weekStartIndex } from "@/lib/hike-stats"
import type { HikeRecord } from "@/types/api"

/**
 * Peta jejak gabungan: semua titik GPS dari riwayat mode offline, diproyeksikan
 * sederhana (equirectangular) dan dinormalisasi ke kotak gambar. Titik diambil
 * sampel agar tetap ringan walau riwayat berisi ribuan titik.
 */
export function TrackHeatmap({ hikes, className }: { hikes: HikeRecord[]; className?: string }) {
  const { paths, points, total } = useMemo(() => {
    const all: { lat: number; lon: number }[] = []
    for (const hike of hikes) {
      const stride = Math.max(1, Math.ceil(hike.track.length / 220))
      for (let index = 0; index < hike.track.length; index += stride) {
        const point = hike.track[index]
        if (typeof point?.lat !== "number" || typeof point?.lon !== "number") continue
        all.push({ lat: point.lat, lon: point.lon })
      }
    }
    if (!all.length) return { paths: [], points: [], total: 0 }

    let minLat = Infinity
    let maxLat = -Infinity
    let minLon = Infinity
    let maxLon = -Infinity
    for (const point of all) {
      minLat = Math.min(minLat, point.lat)
      maxLat = Math.max(maxLat, point.lat)
      minLon = Math.min(minLon, point.lon)
      maxLon = Math.max(maxLon, point.lon)
    }
    // Rentang minimum supaya satu titik tidak membagi nol.
    const spanLat = Math.max(maxLat - minLat, 0.01)
    const spanLon = Math.max(maxLon - minLon, 0.01)
    const span = Math.max(spanLat, spanLon)
    const project = (lat: number, lon: number) => {
      const x = ((lon - minLon) / span) * 300 + 10
      const y = 110 - ((lat - minLat) / span) * 100
      return [Number(x.toFixed(1)), Number(y.toFixed(1))] as const
    }

    const byHike: { key: number; d: string }[] = []
    for (const hike of hikes) {
      const stride = Math.max(1, Math.ceil(hike.track.length / 220))
      const coords: string[] = []
      for (let index = 0; index < hike.track.length; index += stride) {
        const point = hike.track[index]
        if (typeof point?.lat !== "number" || typeof point?.lon !== "number") continue
        const [x, y] = project(point.lat, point.lon)
        coords.push(`${x},${y}`)
      }
      if (coords.length > 1) byHike.push({ key: hike.id, d: `M${coords.join(" L")}` })
    }

    return {
      paths: byHike,
      points: all.slice(0, 400).map((point) => project(point.lat, point.lon)),
      total: all.length,
    }
  }, [hikes])

  if (!paths.length) {
    return (
      <div
        className={cn(
          "flex h-[168px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center",
          className,
        )}
      >
        <svg viewBox="0 0 320 120" className="h-16 w-full max-w-[220px]" aria-hidden="true">
          <path d="M0 100 L60 60 L110 82 L170 34 L230 74 L320 44" fill="none" stroke="var(--border)" strokeWidth="2" strokeDasharray="4 4" />
        </svg>
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted-foreground">
          Belum ada jejak tersimpan. Simpan pendakian dari mode offline agar peta ini terisi.
        </p>
      </div>
    )
  }

  return (
    <div className={cn("relative overflow-hidden rounded-xl border border-border bg-muted/25", className)}>
      <svg viewBox="0 0 320 120" className="h-[168px] w-full" role="img" aria-label="Peta jejak pendakian dari riwayat tersimpan">
        <defs>
          <pattern id="track-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" stroke="var(--border)" strokeWidth="0.6" opacity="0.55" />
          </pattern>
        </defs>
        <rect width="320" height="120" fill="url(#track-grid)" />
        {paths.map((path) => (
          <path key={path.key} d={path.d} fill="none" stroke="var(--primary)" strokeWidth="1.6" strokeOpacity="0.65" strokeLinecap="round" />
        ))}
        {points.map(([x, y], index) => (
          <circle key={index} cx={x} cy={y} r="1.1" fill="var(--primary)" opacity="0.35" />
        ))}
      </svg>
      <p className="absolute bottom-1.5 right-2 rounded bg-card/85 px-1.5 py-0.5 font-mono text-[0.5625rem] text-muted-foreground">
        {paths.length} jalur · {total} titik
      </p>
    </div>
  )
}

export type DayActivity = { index: number; hikes: number }

/**
 * Baris titik harian M–S (training log). Hari dengan pendakian diisi warna
 * primer; hari lain hanya garis tepi. Minggu yang ditampilkan mengikuti
 * `weeks` terakhir agar tetap ringkas di ponsel.
 */
export function TrainingDots({
  hikes,
  weeks = 1,
  now,
  className,
}: {
  hikes: HikeRecord[]
  weeks?: number
  /** Waktu acuan; pemanggil mengirim nilai stabil agar render tetap murni. */
  now: Date
  className?: string
}) {
  const days = useMemo(() => {
    const counts = new Map<number, number>()
    for (const hike of hikes) {
      const day = hikeDayIndex(hike)
      if (day !== null) counts.set(day, (counts.get(day) ?? 0) + 1)
    }
    const currentWeek = weekStartIndex(todayIndex(now))
    const start = currentWeek - (weeks - 1) * 7
    return Array.from({ length: weeks * 7 }, (_, offset) => {
      const index = start + offset
      return { index, hikes: counts.get(index) ?? 0 }
    })
  }, [hikes, weeks, now])

  return (
    <div className={cn("flex flex-wrap gap-x-1.5 gap-y-2", className)} role="list" aria-label="Rutinitas harian pendakian">
      {days.map((day) => (
        <div key={day.index} role="listitem" className="flex flex-col items-center gap-1">
          <span className="font-mono text-[0.5625rem] text-muted-foreground">
            {new Intl.DateTimeFormat("id-ID", { weekday: "narrow", timeZone: "UTC" }).format(
              new Date(day.index * 86_400_000),
            )}
          </span>
          <span
            className={cn(
              "flex size-[22px] items-center justify-center rounded-full border font-mono text-[0.5rem] font-bold",
              day.hikes > 0
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-transparent",
            )}
            aria-label={day.hikes > 0 ? `${day.hikes} pendakian` : "tidak ada pendakian"}
          >
            {day.hikes > 1 ? day.hikes : ""}
          </span>
        </div>
      ))}
    </div>
  )
}
