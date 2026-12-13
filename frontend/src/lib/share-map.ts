/**
 * Latar peta relief untuk kartu bagikan.
 *
 * Sumbernya tile terrarium DEMNAS dari backend KALDERA (origin sama, jadi
 * canvas tidak tercemar dan PNG tetap bisa diekspor). Elevasi didekode dari
 * RGB, lalu diwarnai hipsometrik + hillshade dan dipotong mengikuti kotak
 * jejak GPS. Bila tile tidak tersedia (luring), pemanggil memakai latar lama.
 */

export type TerrainPoint = { lat: number; lon: number }

export type TerrainBounds = { minLat: number; maxLat: number; minLon: number; maxLon: number }

const TILE = 256
const MAX_TILES = 4
const MIN_ZOOM = 8
const MAX_ZOOM = 14

/** Elevasi (meter) dari piksel terrarium: (R*256 + G + B/256) - 32768. */
function decodeElevation(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768
}

function lonToTileX(lon: number, zoom: number): number {
  return ((lon + 180) / 360) * 2 ** zoom
}

function latToTileY(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180
  return ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * 2 ** zoom
}

export function boundsOf(points: TerrainPoint[]): TerrainBounds | null {
  if (!points.length) return null
  let minLat = points[0].lat
  let maxLat = points[0].lat
  let minLon = points[0].lon
  let maxLon = points[0].lon
  for (const point of points) {
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) continue
    minLat = Math.min(minLat, point.lat)
    maxLat = Math.max(maxLat, point.lat)
    minLon = Math.min(minLon, point.lon)
    maxLon = Math.max(maxLon, point.lon)
  }
  // Jejak sangat pendek tetap butuh kotak yang terlihat.
  const padLat = Math.max((maxLat - minLat) * 0.18, 0.004)
  const padLon = Math.max((maxLon - minLon) * 0.18, 0.004)
  return { minLat: minLat - padLat, maxLat: maxLat + padLat, minLon: minLon - padLon, maxLon: maxLon + padLon }
}

type Grid = {
  zoom: number
  x0: number
  y0: number
  canvas: HTMLCanvasElement
  crop: { x: number; y: number; w: number; h: number }
  elevation: Float32Array
  width: number
  height: number
  /** Lintang tengah, untuk menghitung ukuran meter per piksel. */
  centreLat: number
}

async function loadGrid(bounds: TerrainBounds): Promise<Grid | null> {
  let zoom = MIN_ZOOM
  let x0 = 0
  let x1 = 0
  let y0 = 0
  let y1 = 0
  for (let candidate = MAX_ZOOM; candidate >= MIN_ZOOM; candidate -= 1) {
    const xa = Math.floor(lonToTileX(bounds.minLon, candidate))
    const xb = Math.floor(lonToTileX(bounds.maxLon, candidate))
    const ya = Math.floor(latToTileY(bounds.maxLat, candidate))
    const yb = Math.floor(latToTileY(bounds.minLat, candidate))
    if ((xb - xa + 1) * (yb - ya + 1) <= MAX_TILES) {
      zoom = candidate
      x0 = xa
      x1 = xb
      y0 = ya
      y1 = yb
      break
    }
  }

  const requests: { x: number; y: number }[] = []
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) requests.push({ x, y })
  }

  let bitmaps: { x: number; y: number; image: ImageBitmap }[]
  try {
    bitmaps = await Promise.all(
      requests.map(async ({ x, y }) => {
        const response = await fetch(`/api/terrain/demnas/${zoom}/${x}/${y}.png`)
        if (!response.ok) throw new Error(`Tile terrain ${zoom}/${x}/${y} gagal`)
        return { x, y, image: await createImageBitmap(await response.blob()) }
      }),
    )
  } catch {
    return null
  }

  const width = (x1 - x0 + 1) * TILE
  const height = (y1 - y0 + 1) * TILE
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) return null
  for (const { x, y, image } of bitmaps) {
    ctx.drawImage(image, (x - x0) * TILE, (y - y0) * TILE, TILE, TILE)
  }

  const cropX = (lonToTileX(bounds.minLon, zoom) - x0) * TILE
  const cropY = (latToTileY(bounds.maxLat, zoom) - y0) * TILE
  const cropW = (lonToTileX(bounds.maxLon, zoom) - lonToTileX(bounds.minLon, zoom)) * TILE
  const cropH = (latToTileY(bounds.minLat, zoom) - latToTileY(bounds.maxLat, zoom)) * TILE

  const pixels = ctx.getImageData(0, 0, width, height).data
  const elevation = new Float32Array(width * height)
  for (let index = 0; index < elevation.length; index += 1) {
    elevation[index] = decodeElevation(pixels[index * 4], pixels[index * 4 + 1], pixels[index * 4 + 2])
  }

  return {
    zoom,
    x0: x0 * TILE,
    y0: y0 * TILE,
    canvas,
    crop: {
      x: Math.max(0, Math.min(width - 2, cropX)),
      y: Math.max(0, Math.min(height - 2, cropY)),
      w: Math.max(2, Math.min(width, cropW)),
      h: Math.max(2, Math.min(height, cropH)),
    },
    elevation,
    width,
    height,
    centreLat: (bounds.minLat + bounds.maxLat) / 2,
  }
}

const PALETTE: [number, [number, number, number]][] = [
  [0, [26, 66, 58]],
  [0.18, [52, 88, 62]],
  [0.4, [96, 104, 70]],
  [0.62, [138, 116, 84]],
  [0.8, [172, 160, 146]],
  [0.94, [206, 200, 192]],
  [1, [240, 240, 236]],
]

function tint(t: number): [number, number, number] {
  for (let index = 1; index < PALETTE.length; index += 1) {
    if (t <= PALETTE[index][0]) {
      const [t0, c0] = PALETTE[index - 1]
      const [t1, c1] = PALETTE[index]
      const k = (t - t0) / (t1 - t0 || 1)
      return [c0[0] + (c1[0] - c0[0]) * k, c0[1] + (c1[1] - c0[1]) * k, c0[2] + (c1[2] - c0[2]) * k]
    }
  }
  return PALETTE[PALETTE.length - 1][1]
}

/** Hillshade + warna hipsometrik + garis kontur tiap 100 m. */
function shade(grid: Grid, crop: { x: number; y: number; w: number; h: number }) {
  const metresPerPixel =
    (156543.03392 * Math.cos((grid.centreLat * Math.PI) / 180)) / 2 ** grid.zoom
  const ctx = grid.canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) return
  const image = ctx.getImageData(0, 0, grid.width, grid.height)
  const data = image.data
  const { elevation, width } = grid

  let min = Infinity
  let max = -Infinity
  for (let y = Math.floor(crop.y); y < Math.floor(crop.y + crop.h); y += 1) {
    for (let x = Math.floor(crop.x); x < Math.floor(crop.x + crop.w); x += 1) {
      const value = elevation[y * width + x]
      if (!Number.isFinite(value)) continue
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return
  const span = Math.max(1, max - min)

  // Cahaya dari barat laut (az 315°, tinggi 45°), sama seperti hillshade peta.
  const azimuth = (315 * Math.PI) / 180
  const altitude = (45 * Math.PI) / 180
  const lightX = Math.cos(altitude) * Math.sin(azimuth)
  const lightY = Math.cos(altitude) * Math.cos(azimuth)
  const lightZ = Math.sin(altitude)
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      const value = elevation[index]
      const left = elevation[index - (x > 0 ? 1 : 0)]
      const right = elevation[index + (x < width - 1 ? 1 : 0)]
      const up = elevation[index - (y > 0 ? width : 0)]
      const down = elevation[index + (y < grid.height - 1 ? width : 0)]
      const dzdx = (right - left) / (2 * metresPerPixel)
      const dzdy = (down - up) / (2 * metresPerPixel)
      const norm = Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1)
      const shade = Math.max(
        0,
        (lightX * -dzdx + lightY * -dzdy + lightZ) / norm,
      )
      const [r, g, b] = tint((value - min) / span)
      const light = 0.42 + 0.9 * shade
      let outR = r * light
      let outG = g * light
      let outB = b * light
      // Garis kontur: batas tiap 100 m elevasi.
      if (Math.floor(value / 100) !== Math.floor(left / 100)) {
        outR *= 0.62
        outG *= 0.62
        outB *= 0.62
      }
      data[index * 4] = Math.min(255, outR)
      data[index * 4 + 1] = Math.min(255, outG)
      data[index * 4 + 2] = Math.min(255, outB)
      data[index * 4 + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)
}

export type TerrainBackdrop = {
  canvas: HTMLCanvasElement
  project: (point: TerrainPoint) => { x: number; y: number } | null
  metresPerPixel: number
}

/**
 * Render latar relief seukuran `width × height`, dipotong agar jejak memenuhi
 * bingkai, lalu gambar jejak GPS + penanda puncak.
 */
const cache = new Map<string, Promise<TerrainBackdrop | null>>()

/** Kunci cache: ukuran kartu + jejak (dua desimal ≈ 1 km) + puncak. */
function cacheKey(track: TerrainPoint[], summit: TerrainPoint | null | undefined, width: number, height: number): string {
  const first = track[0]
  const last = track[track.length - 1]
  const round = (value: number) => value.toFixed(2)
  return [
    width,
    height,
    track.length,
    round(first.lat),
    round(first.lon),
    round(last.lat),
    round(last.lon),
    summit ? `${round(summit.lat)},${round(summit.lon)}` : "-",
  ].join("|")
}

export function renderTerrainBackdrop(options: {
  track: TerrainPoint[]
  summit?: TerrainPoint | null
  width: number
  height: number
}): Promise<TerrainBackdrop | null> {
  const { track, width, height } = options
  const key = cacheKey(track, options.summit, width, height)
  const hit = cache.get(key)
  if (hit) return hit
  const pending = buildTerrainBackdrop(options)
  cache.set(key, pending)
  void pending.then((value) => {
    // Kegagalan tidak di-cache agar percobaan berikutnya (mis. kembali online)
    // masih bisa memuat tile.
    if (!value) cache.delete(key)
  })
  return pending
}

async function buildTerrainBackdrop(options: {
  track: TerrainPoint[]
  summit?: TerrainPoint | null
  width: number
  height: number
}): Promise<TerrainBackdrop | null> {
  const { track, summit, width, height } = options
  if (track.length < 2) return null

  const points = summit ? [...track, summit] : track
  const bounds = boundsOf(points)
  if (!bounds) return null

  const grid = await loadGrid(bounds)
  if (!grid) return null

  shade(grid, grid.crop)

  const scale = Math.max(width / grid.crop.w, height / grid.crop.h)
  const drawW = grid.crop.w * scale
  const drawH = grid.crop.h * scale
  const offsetX = (width - drawW) / 2
  const offsetY = (height - drawH) / 2

  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = "high"
  ctx.fillStyle = "#0a1417"
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(grid.canvas, grid.crop.x, grid.crop.y, grid.crop.w, grid.crop.h, offsetX, offsetY, drawW, drawH)

  const project = (point: TerrainPoint) => {
    const x = (lonToTileX(point.lon, grid.zoom) * TILE - grid.x0 - grid.crop.x) * scale + offsetX
    const y = (latToTileY(point.lat, grid.zoom) * TILE - grid.y0 - grid.crop.y) * scale + offsetY
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null
    return { x, y }
  }

  const projected = track.map(project).filter((point): point is { x: number; y: number } => point !== null)

  if (projected.length > 1) {
    ctx.save()
    ctx.lineJoin = "round"
    ctx.lineCap = "round"
    ctx.beginPath()
    ctx.moveTo(projected[0].x, projected[0].y)
    for (let index = 1; index < projected.length; index += 1) ctx.lineTo(projected[index].x, projected[index].y)
    ctx.strokeStyle = "rgba(4,10,12,.72)"
    ctx.lineWidth = 26
    ctx.stroke()
    ctx.shadowColor = "rgba(255,138,61,.55)"
    ctx.shadowBlur = 34
    ctx.strokeStyle = "#ff8a3d"
    ctx.lineWidth = 10
    ctx.stroke()
    ctx.shadowBlur = 0

    const start = projected[0]
    const end = projected[projected.length - 1]
    ctx.beginPath()
    ctx.arc(start.x, start.y, 11, 0, Math.PI * 2)
    ctx.fillStyle = "#081114"
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = "#f8f9fa"
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(end.x, end.y, 15, 0, Math.PI * 2)
    ctx.fillStyle = "#ff8a3d"
    ctx.fill()
    ctx.lineWidth = 5
    ctx.strokeStyle = "rgba(8,17,20,.85)"
    ctx.stroke()
    ctx.restore()
  }

  if (summit) {
    const marker = project(summit)
    if (marker) {
      ctx.save()
      ctx.translate(marker.x, marker.y)
      ctx.beginPath()
      ctx.moveTo(0, -16)
      ctx.lineTo(14, 10)
      ctx.lineTo(-14, 10)
      ctx.closePath()
      ctx.fillStyle = "#f8f9fa"
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = "rgba(8,17,20,.8)"
      ctx.stroke()
      ctx.restore()
    }
  }

  // Skala kasar: membantu membaca ukuran medan tanpa klaim presisi.
  const metresPerPixel = (156543.03392 * Math.cos((grid.centreLat * Math.PI) / 180)) / 2 ** grid.zoom / scale
  return { canvas, project, metresPerPixel }
}
