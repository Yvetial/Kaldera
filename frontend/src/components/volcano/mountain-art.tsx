import { useId } from "react"
import { cn } from "@/lib/utils"

/**
 * Ilustrasi gunung pengganti saat foto gunung tidak tersedia di
 * `public/volcanoes`. Bentuk dan langit diturunkan dari kode gunung supaya
 * setiap gunung punya siluet yang konsisten antar kunjungan, dan tidak ada
 * gambar yang diklaim sebagai foto asli.
 */

const SKIES = [
  ["#3b2f55", "#1b1917"],
  ["#2d3b55", "#1b1917"],
  ["#5a3a24", "#1b1917"],
  ["#5a2f24", "#1b1917"],
  ["#2b3b33", "#1b1917"],
]

const RIDGES = [
  { back: "-40,260 380,60 500,150 640,30 1140,260", front: "100,260 440,95 560,190 720,70 1150,260" },
  { back: "-40,260 330,120 480,200 620,65 1150,260", front: "220,260 520,155 640,230 760,125 1150,260" },
  { back: "-20,280 220,60 300,140 400,30 640,280", front: "80,280 270,105 350,190 440,80 650,280" },
  { back: "-40,260 300,140 480,40 700,180 1150,260", front: "260,260 560,110 700,190 880,60 1150,260" },
]

function seedOf(code: string): number {
  let seed = 0
  for (let index = 0; index < code.length; index += 1) {
    seed = (seed * 31 + code.charCodeAt(index)) % 9973
  }
  return seed
}

export function MountainArt({
  code,
  level = 1,
  className,
}: {
  code: string
  level?: number | null
  className?: string
}) {
  // `useId` menghasilkan karakter ":" yang tidak valid di dalam `url(#…)`.
  const uid = useId().replace(/:/g, "")
  const seed = seedOf(code)
  const [skyTop, skyBottom] = SKIES[seed % SKIES.length]
  const ridge = RIDGES[(seed >> 3) % RIDGES.length]
  const craterX = 260 + (seed % 90)
  const craterY = 120 + (seed % 50)

  return (
    <svg
      viewBox="0 0 600 280"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      className={cn("h-full w-full", className)}
    >
      <defs>
        <linearGradient id={`sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={skyTop} />
          <stop offset="1" stopColor={skyBottom} />
        </linearGradient>
        <linearGradient id={`fade-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#101010" stopOpacity="0" />
          <stop offset=".55" stopColor="#101010" stopOpacity="0" />
          <stop offset="1" stopColor="#0a0908" stopOpacity=".96" />
        </linearGradient>
      </defs>
      <rect width="600" height="280" fill={`url(#sky-${uid})`} />
      <polygon points={ridge.back} fill="#2b2420" />
      <polygon points={ridge.front} fill="#3a302a" />
      {(level ?? 1) >= 2 ? <circle cx={craterX} cy={craterY} r="5" fill="#fb923c" opacity=".8" /> : null}
      <rect width="600" height="280" fill={`url(#fade-${uid})`} />
    </svg>
  )
}