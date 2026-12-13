import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"

type TerrainThumbProps = {
  latitude: number
  longitude: number
  className?: string
}

type TerrainPreview = { src: string; source: string }

const cache = new Map<string, Promise<TerrainPreview>>()
const SIZE = 256
const ZOOM = 13

function tileOf(latitude: number, longitude: number) {
  const n = 2 ** ZOOM
  const xf = ((longitude + 180) / 360) * n
  const latRad = (latitude * Math.PI) / 180
  const yf = ((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n
  return {
    x: Math.floor(xf),
    y: Math.floor(yf),
    px: Math.round((xf - Math.floor(xf)) * SIZE),
    py: Math.round((yf - Math.floor(yf)) * SIZE),
  }
}

function colorAt(t: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [
    [0, [30, 96, 78]],
    [0.16, [45, 106, 79]],
    [0.38, [104, 112, 74]],
    [0.58, [154, 133, 100]],
    [0.76, [184, 174, 158]],
    [0.88, [214, 210, 202]],
    [1, [248, 250, 249]],
  ]
  for (let index = 1; index < stops.length; index += 1) {
    if (t <= stops[index][0]) {
      const [t0, c0] = stops[index - 1]
      const [t1, c1] = stops[index]
      const k = (t - t0) / (t1 - t0 || 1)
      return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k]
    }
  }
  return stops[stops.length - 1][1]
}

async function toBitmap(blob: Blob): Promise<CanvasImageSource> {
  if (typeof createImageBitmap === "function") return createImageBitmap(blob)
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Relief hillshade dari tile DEMNAS yang sama dengan peta 3D. Hasil di-cache per gunung. */
async function buildPreview(latitude: number, longitude: number): Promise<TerrainPreview> {
  const { x, y, py } = tileOf(latitude, longitude)
  const response = await fetch(`/api/terrain/demnas/${ZOOM}/${x}/${y}.png`)
  if (!response.ok) throw new Error("Relief medan tidak tersedia")
  const source = response.headers.get("X-Terrain-Source") ?? "DEMNAS, BIG"
  const bitmap = await toBitmap(await response.blob())

  const tile = document.createElement("canvas")
  tile.width = SIZE
  tile.height = SIZE
  const context = tile.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("Pratinjau tidak tersedia")
  context.drawImage(bitmap, 0, 0, SIZE, SIZE)
  const image = context.getImageData(0, 0, SIZE, SIZE)
  const pixels = image.data

  const elevation = new Float32Array(SIZE * SIZE)
  const sample: number[] = []
  for (let index = 0; index < elevation.length; index += 1) {
    const offset = index * 4
    const value = pixels[offset] * 256 + pixels[offset + 1] + pixels[offset + 2] / 256 - 32768
    const safe = Number.isFinite(value) && value > -400 && value < 9000 ? value : 0
    elevation[index] = safe
    if (index % 7 === 0) sample.push(safe)
  }
  sample.sort((a, b) => a - b)
  const low = sample[Math.floor(sample.length * 0.02)] ?? 0
  let high = sample[Math.floor(sample.length * 0.98)] ?? 0
  if (high - low < 40) high = low + 40

  const output = context.createImageData(SIZE, SIZE)
  const out = output.data
  const lightX = -0.55
  const lightY = -0.55
  const lightZ = 0.63
  const exaggeration = 2.1

  for (let y0 = 0; y0 < SIZE; y0 += 1) {
    for (let x0 = 0; x0 < SIZE; x0 += 1) {
      const index = y0 * SIZE + x0
      const value = elevation[index]
      const left = elevation[y0 * SIZE + Math.max(0, x0 - 1)]
      const right = elevation[y0 * SIZE + Math.min(SIZE - 1, x0 + 1)]
      const up = elevation[Math.max(0, y0 - 1) * SIZE + x0]
      const down = elevation[Math.min(SIZE - 1, y0 + 1) * SIZE + x0]
      const dx = (right - left) * exaggeration
      const dy = (down - up) * exaggeration
      const length = Math.hypot(dx, dy, 1)
      const nx = -dx / length
      const ny = -dy / length
      const nz = 1 / length
      const light = Math.max(0, nx * lightX + ny * lightY + nz * lightZ)
      const shade = Math.min(1.12, 0.46 + 0.78 * light)

      let red: number
      let green: number
      let blue: number
      if (value <= 0.5) {
        red = 20
        green = 62
        blue = 84
      } else {
        const t = Math.max(0, Math.min(1, (value - low) / (high - low)))
        ;[red, green, blue] = colorAt(t)
        if (t > 0.88) {
          const snow = Math.min(1, (t - 0.88) / 0.12)
          red += (248 - red) * snow * 0.55
          green += (250 - green) * snow * 0.55
          blue += (249 - blue) * snow * 0.55
        }
        const contour = value % 200
        if (contour < 3) {
          red *= 0.9
          green *= 0.9
          blue *= 0.9
        }
      }

      const offset = index * 4
      out[offset] = Math.max(0, Math.min(255, red * shade))
      out[offset + 1] = Math.max(0, Math.min(255, green * shade))
      out[offset + 2] = Math.max(0, Math.min(255, blue * shade))
      out[offset + 3] = 255
    }
  }

  context.putImageData(output, 0, 0)
  const crop = document.createElement("canvas")
  crop.width = SIZE
  crop.height = 144
  const cropContext = crop.getContext("2d")
  if (!cropContext) throw new Error("Pratinjau tidak tersedia")
  cropContext.imageSmoothingQuality = "high"
  const start = Math.max(0, Math.min(SIZE - 144, py - 72))
  cropContext.drawImage(tile, 0, start, SIZE, 144, 0, 0, SIZE, 144)
  return { src: crop.toDataURL("image/jpeg", 0.86), source }
}

export function TerrainThumb({ latitude, longitude, className }: TerrainThumbProps) {
  const [preview, setPreview] = useState<TerrainPreview | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    const key = `${latitude.toFixed(4)},${longitude.toFixed(4)}`
    setPreview(null)
    setFailed(false)
    let promise = cache.get(key)
    if (!promise) {
      promise = buildPreview(latitude, longitude)
      cache.set(key, promise)
    }
    promise
      .then((value) => {
        if (!cancelled) setPreview(value)
      })
      .catch(() => {
        cache.delete(key)
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
    }
  }, [latitude, longitude])

  if (preview) {
    return (
      <img
        src={preview.src}
        alt=""
        title={`Relief medan: ${preview.source}`}
        draggable={false}
        className={cn("h-full w-full object-cover", className)}
      />
    )
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative flex h-full w-full items-end justify-center overflow-hidden bg-map",
        !failed && "animate-pulse",
        className,
      )}
    >
      <svg viewBox="0 0 320 144" className="h-full w-full" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="thumb-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0b1c2c" />
            <stop offset="1" stopColor="#27404f" />
          </linearGradient>
        </defs>
        <rect width="320" height="144" fill="url(#thumb-sky)" />
        <path d="M0 118 42 92 72 104 108 70 140 92 176 58 210 88 244 74 278 96 320 78V144H0Z" fill="#243a3a" />
        <path d="M0 132 52 112 92 122 132 100 176 118 216 104 262 122 320 108V144H0Z" fill="#101b1e" />
      </svg>
      <span className="absolute bottom-3 left-4 text-[0.5625rem] text-white/55">
        {failed ? "Relief medan tidak tersedia" : "Menyiapkan relief medan…"}
      </span>
    </div>
  )
}
