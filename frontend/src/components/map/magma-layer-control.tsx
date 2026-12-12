import { Activity } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Tombol nyala/mati lapisan MAGMA untuk peta jalur.
 * Legenda warna hanya muncul saat lapisan aktif agar tidak menutupi peta.
 */
export function MagmaLayerToggle({
  on,
  onToggle,
  loading = false,
  className,
}: {
  on: boolean
  onToggle: (next: boolean) => void
  loading?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Sembunyikan lapisan MAGMA (gempa & gerakan tanah)" : "Tampilkan lapisan MAGMA (gempa & gerakan tanah)"}
      onClick={() => onToggle(!on)}
      className={cn(
        "inline-flex min-h-11 items-center gap-1.5 rounded-md border px-2.5 text-[0.6875rem] font-medium transition-colors",
        on ? "border-primary/60 bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground hover:bg-muted",
        className,
      )}
    >
      <Activity className={cn("size-3.5", loading && "animate-pulse")} aria-hidden="true" />
      MAGMA
    </button>
  )
}

/**
 * Legenda lapisan MAGMA; ditampilkan saat lapisan aktif.
 * `tone="map"` memakai warna panel gelap agar terbaca di atas peta.
 */
export function MagmaLayerLegend({
  className,
  tone = "card",
}: {
  className?: string
  tone?: "card" | "map"
}) {
  const onMap = tone === "map"
  return (
    <div
      className={cn(
        "pointer-events-none space-y-1 rounded-md border px-2 py-1.5 text-[0.5625rem] leading-tight shadow-sm",
        onMap ? "border-white/12 bg-map-deep/92 text-white/75" : "border-border bg-card/95 text-muted-foreground",
        className,
      )}
    >
      <p className={cn("font-semibold uppercase tracking-[0.1em]", onMap && "text-white/60")}>Lapisan MAGMA</p>
      <p className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#DC2626]" />
        Gempa &lt; 30 km
      </p>
      <p className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#F97316]" />
        Gempa 30–70 km
      </p>
      <p className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#EAB308]" />
        Gempa &gt; 70 km
      </p>
      <p className="flex items-center gap-1.5">
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#2D6A4F]" />
        Gerakan tanah
      </p>
      <p>Ukuran lingkaran mengikuti magnitudo. Data MAGMA/PVMBG, bukan peringatan resmi.</p>
    </div>
  )
}
