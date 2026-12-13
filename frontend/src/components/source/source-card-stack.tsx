import { useMemo, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { SourcePeekCard, SourceVolcanoCard } from "@/components/source/source-volcano-card"
import type { SourceVarRow, SourceVolcano } from "@/types/api"

const EASE = [0.22, 1, 0.36, 1] as const

// Offset sengaja cukup besar agar badge kartu belakang benar-benar terbaca.
const DEPTH = [
  { y: 0, scale: 1, rotate: 0, opacity: 1, z: 30 },
  { y: -34, scale: 0.965, rotate: 1.5, opacity: 0.8, z: 20 },
  { y: -64, scale: 0.93, rotate: 3, opacity: 0.6, z: 10 },
]

// 6 titik × 44 px = 264 px, muat di 366 px tanpa membuat target sentuh kecil.
const MAX_DOTS = 6

/**
 * Carousel kartu bertumpuk untuk ponsel: kartu depan tampil penuh, dua kartu
 * berikutnya mengintip di belakang. Geser (drag) kiri/kanan atau pakai tombol
 * panah; transisi hanya memakai transform dan berhenti bila pengguna meminta
 * `prefers-reduced-motion`.
 */
export function SourceCardStack({
  volcanoes,
  varByCode,
  className,
}: {
  volcanoes: SourceVolcano[]
  varByCode: Record<string, SourceVarRow[]>
  className?: string
}) {
  const [index, setIndex] = useState(0)
  const reduced = useReducedMotion()
  const count = volcanoes.length

  const go = (delta: number) => {
    if (count < 2) return
    setIndex((current) => (current + delta + count) % count)
  }

  // Hanya tiga kartu teratas yang dirender agar DOM tetap ringan pada daftar
  // panjang; kartu lain tetap bisa dipilih lewat penanda di bawah.
  // Jendela titik pagination di sekitar kartu aktif; daftar 69 gunung tidak
  // mungkin ditampilkan sebagai titik semua.
  const visibleDots = useMemo(() => {
    if (count <= MAX_DOTS) return volcanoes.map((_, position) => position)
    const start = Math.min(Math.max(index - Math.floor(MAX_DOTS / 2), 0), count - MAX_DOTS)
    return Array.from({ length: MAX_DOTS }, (_, offset) => start + offset)
  }, [volcanoes, index, count])

  const layers = useMemo(
    () =>
      DEPTH.map((_, depth) => {
        const position = (index + depth) % count
        return { volcano: volcanoes[position], depth, position }
      }),
    [volcanoes, index, count],
  )

  return (
    <div className={cn("flex flex-col", className)}>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Geser kartu untuk melihat gunung lain. Satu tumpukan = satu gunung, kartu di belakang
        mengintip sebagai petunjuk.
      </p>

      <div
        role="group"
        aria-roledescription="carousel"
        aria-label="Kartu gunung"
        className="relative mt-[68px]"
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") {
            event.preventDefault()
            go(1)
          }
          if (event.key === "ArrowLeft") {
            event.preventDefault()
            go(-1)
          }
        }}
      >
        <p aria-live="polite" className="sr-only">
          {volcanoes[index]?.name}, kartu {index + 1} dari {count}
        </p>

        {layers.map(({ volcano, depth }) => {
          const layer = DEPTH[depth]
          const isFront = depth === 0
          return (
            <motion.div
              key={volcano.code}
              initial={false}
              animate={{ y: layer.y, scale: layer.scale, rotate: layer.rotate, opacity: layer.opacity }}
              transition={reduced ? { duration: 0 } : { duration: 0.28, ease: EASE }}
              style={{ zIndex: layer.z }}
              className={cn(isFront ? "relative" : "pointer-events-none absolute inset-0")}
              aria-hidden={!isFront}
            >
              {isFront ? (
                <motion.div
                  drag={count > 1 ? "x" : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  dragMomentum={false}
                  onDragEnd={(_event, info) => {
                    if (info.offset.x < -60 || info.velocity.x < -420) go(1)
                    else if (info.offset.x > 60 || info.velocity.x > 420) go(-1)
                  }}
                  className="touch-pan-y"
                >
                  <SourceVolcanoCard
                    volcano={volcano}
                    varRows={varByCode[volcano.code] ?? []}
                    className="cursor-grab overflow-hidden rounded-3xl border border-border bg-card shadow-[0_18px_40px_-24px_rgba(2,8,16,0.55)] active:cursor-grabbing"
                  />
                </motion.div>
              ) : (
                <div
                  className={cn(
                    "h-full rounded-3xl border",
                    depth === 1 ? "border-border bg-card" : "border-border bg-muted/70",
                  )}
                >
                  <SourcePeekCard volcano={volcano} className="pl-3.5 pt-2.5" />
                </div>
              )}
            </motion.div>
          )
        })}
      </div>

      <div className="mt-6 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => go(-1)}
          disabled={count < 2}
          aria-label="Gunung sebelumnya"
          className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => go(1)}
          disabled={count < 2}
          aria-label="Gunung berikutnya"
          className="flex size-11 items-center justify-center rounded-full border border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 flex flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Pilih gunung">
          {visibleDots.map((position) => (
            <button
              key={volcanoes[position].code}
              type="button"
              aria-label={`Tampilkan ${volcanoes[position].name}`}
              aria-current={position === index ? "true" : undefined}
              onClick={() => setIndex(position)}
              className="flex size-11 items-center justify-center"
            >
              <span
                className={cn(
                  "block h-2.5 rounded-full transition-all",
                  position === index ? "w-5 bg-primary" : "w-2.5 bg-border",
                )}
              />
            </button>
          ))}
        </div>
        {count > MAX_DOTS ? (
          <p className="font-mono text-[0.6875rem] text-muted-foreground tabular">
            {index + 1} / {count}
          </p>
        ) : null}
        <p className="text-[0.6875rem] text-muted-foreground">← Geser untuk gunung lain →</p>
      </div>
    </div>
  )
}
