import type { ShareCardData, ShareCardVariant } from "@/lib/share-card"
import { HYPOTHERMIA_DISCLAIMER, formatCardDate, formatCardDuration, mountainLabel } from "@/lib/share-card"
import { renderMapSnapshot } from "@/lib/share-map"

export const SHARE_CARD_SIZES: Record<ShareCardVariant, { width: number; height: number }> = {
  story: { width: 1080, height: 1920 },
  feed: { width: 1080, height: 1350 },
}

const INK = "#f8f9fa"
const MUTED = "rgba(248,249,250,.64)"
const FAINT = "rgba(248,249,250,.42)"
const EMBER = "#e85d04"
const EMBER_BRIGHT = "#ff8a3d"

const FONT = '"Archivo Variable", Archivo, ui-sans-serif, system-ui, sans-serif'

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string }

export function shareFont(weight: number, size: number): string {
  return `${weight} ${size}px ${FONT}`
}

function setFont(ctx: CanvasRenderingContext2D, weight: number, size: number, spacing = 0) {
  ctx.font = shareFont(weight, size)
  const spaced = ctx as Ctx
  if ("letterSpacing" in spaced) spaced.letterSpacing = `${spacing}px`
}

function resetSpacing(ctx: CanvasRenderingContext2D) {
  const spaced = ctx as Ctx
  if ("letterSpacing" in spaced) spaced.letterSpacing = "0px"
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, h / 2, w / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const base = ctx.createLinearGradient(0, 0, width * 0.35, height)
  base.addColorStop(0, "#0c181b")
  base.addColorStop(0.52, "#0a1417")
  base.addColorStop(1, "#050c0e")
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  const glow = ctx.createRadialGradient(width * 0.6, height * 0.34, 0, width * 0.6, height * 0.34, width * 0.66)
  glow.addColorStop(0, "rgba(232,93,4,.17)")
  glow.addColorStop(0.5, "rgba(232,93,4,.05)")
  glow.addColorStop(1, "rgba(232,93,4,0)")
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  const cx = width * 0.58
  const cy = height * 0.3
  ctx.save()
  ctx.lineWidth = 2
  for (let ring = 0; ring < 17; ring += 1) {
    const radius = width * (0.05 + ring * 0.041)
    ctx.beginPath()
    for (let deg = 0; deg <= 360; deg += 4) {
      const rad = (deg * Math.PI) / 180
      const wobble =
        1 +
        0.055 * Math.sin(rad * 3 + ring * 1.31) +
        0.03 * Math.sin(rad * 7 - ring * 0.7) +
        0.018 * Math.cos(rad * 11 + ring)
      const x = cx + Math.cos(rad) * radius * wobble
      const y = cy + Math.sin(rad) * radius * 0.74 * wobble
      if (deg === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = ring % 4 === 0 ? "rgba(248,249,250,.10)" : "rgba(248,249,250,.042)"
    ctx.stroke()
  }
  ctx.restore()
}

function drawLegibility(ctx: CanvasRenderingContext2D, width: number, height: number, terrain = false) {
  // Latar peta relief tidak boleh tertutup gradasi gelap; cukup tipis di tepi.
  // Peta terang: gradasi atas dibuat lebih pekat agar wordmark dan chip
  // tanggal tetap terbaca di atas medan.
  // Di atas peta, gradasi hanya setipis mungkin: cukup untuk wordmark dan chip
  // tanggal, tanpa menutupi medan yang jadi inti kartu.
  const topHeight = terrain ? height * 0.12 : height * 0.32
  const top = ctx.createLinearGradient(0, 0, 0, topHeight)
  top.addColorStop(0, "rgba(6,13,16,.82)")
  top.addColorStop(0.55, terrain ? "rgba(6,13,16,.34)" : "rgba(6,13,16,.34)")
  top.addColorStop(1, "rgba(6,13,16,0)")
  ctx.fillStyle = top
  ctx.fillRect(0, 0, width, topHeight)

  const fadeStart = terrain ? height * 0.5 : height * 0.4
  const bottom = ctx.createLinearGradient(0, fadeStart, 0, height)
  bottom.addColorStop(0, "rgba(5,11,13,0)")
  bottom.addColorStop(0.4, "rgba(5,11,13,.72)")
  bottom.addColorStop(1, "rgba(5,11,13,.98)")
  ctx.fillStyle = bottom
  ctx.fillRect(0, fadeStart, width, height - fadeStart)

  const vignette = ctx.createRadialGradient(
    width / 2,
    height * 0.42,
    width * 0.22,
    width / 2,
    height * 0.42,
    Math.max(width, height) * 0.72,
  )
  vignette.addColorStop(0, "rgba(3,8,10,0)")
  vignette.addColorStop(1, terrain ? "rgba(3,8,10,.35)" : "rgba(3,8,10,.55)")
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, width, height)
}
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function projectRoute(
  points: { lat: number; lon: number }[],
  box: { x: number; y: number; width: number; height: number },
): { x: number; y: number }[] {
  if (points.length < 2) return []
  const lats = points.map((point) => point.lat)
  const lons = points.map((point) => point.lon)
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLon = Math.min(...lons)
  const maxLon = Math.max(...lons)
  const cosLat = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
  const lonSpan = Math.max((maxLon - minLon) * cosLat, 0.0004)
  const latSpan = Math.max(maxLat - minLat, 0.0004)
  const scale = Math.min(box.width / lonSpan, box.height / latSpan)
  const offsetX = box.x + (box.width - lonSpan * scale) / 2
  const offsetY = box.y + (box.height - latSpan * scale) / 2
  return points.map((point) => ({
    x: offsetX + (point.lon - minLon) * cosLat * scale,
    y: offsetY + (maxLat - point.lat) * scale,
  }))
}

function drawRoute(ctx: CanvasRenderingContext2D, data: ShareCardData, width: number, height: number, variant: ShareCardVariant) {
  const box = variant === "story"
    ? { x: 92, y: height * 0.1, width: width - 184, height: height * 0.44 }
    : { x: 96, y: height * 0.08, width: width - 192, height: height * 0.5 }
  const points = projectRoute(data.track, box)
  if (!points.length) return

  ctx.save()
  ctx.lineJoin = "round"
  ctx.lineCap = "round"

  ctx.beginPath()
  ctx.moveTo(points[0].x, points[0].y)
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1]
    const current = points[index]
    ctx.quadraticCurveTo(previous.x, previous.y, (previous.x + current.x) / 2, (previous.y + current.y) / 2)
  }
  const last = points[points.length - 1]
  ctx.lineTo(last.x, last.y)

  ctx.strokeStyle = "rgba(3,9,11,.72)"
  ctx.lineWidth = 17
  ctx.stroke()

  ctx.shadowColor = "rgba(232,93,4,.5)"
  ctx.shadowBlur = 26
  ctx.strokeStyle = EMBER_BRIGHT
  ctx.lineWidth = 7
  ctx.stroke()
  ctx.shadowBlur = 0

  const start = points[0]
  ctx.beginPath()
  ctx.arc(start.x, start.y, 11, 0, Math.PI * 2)
  ctx.fillStyle = "#0b1417"
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = INK
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(last.x, last.y, 27, 0, Math.PI * 2)
  ctx.fillStyle = "#0b1417"
  ctx.fill()
  ctx.lineWidth = 2.4
  ctx.strokeStyle = "rgba(255,255,255,.8)"
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(last.x, last.y - 12)
  ctx.lineTo(last.x + 12, last.y + 7)
  ctx.lineTo(last.x - 12, last.y + 7)
  ctx.closePath()
  ctx.fillStyle = INK
  ctx.fill()
  ctx.restore()

  const label = (text: string, point: { x: number; y: number }, dx: number, dy: number) => {
    setFont(ctx, 700, 19, 3)
    ctx.fillStyle = "rgba(255,255,255,.78)"
    ctx.textAlign = "left"
    ctx.textBaseline = "middle"
    const x = clamp(point.x + dx, 64, width - 64 - ctx.measureText(text).width)
    const y = clamp(point.y + dy, 150, height * 0.62)
    ctx.strokeStyle = "rgba(255,255,255,.45)"
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x - 26, y)
    ctx.lineTo(x - 8, y)
    ctx.stroke()
    ctx.fillText(text, x, y)
    resetSpacing(ctx)
  }

  label("MULAI", points[0], 22, 34)
  label("SELESAI", last, 34, -34)
}
let markPromise: Promise<HTMLImageElement | null> | null = null

function loadMark(): Promise<HTMLImageElement | null> {
  if (markPromise) return markPromise
  markPromise = new Promise((resolve) => {
    if (typeof Image === "undefined") {
      resolve(null)
      return
    }
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = "/brand/kaldera-mark.png"
  })
  return markPromise
}

async function ensureFonts() {
  if (typeof document === "undefined" || !("fonts" in document)) return
  try {
    await Promise.all(
      [500, 600, 700, 800].map((weight) => document.fonts.load(`${weight} 72px "Archivo Variable"`)),
    )
    await document.fonts.ready
  } catch {
    /* font fallback tetap terbaca */
  }
}

function drawBrand(ctx: CanvasRenderingContext2D, width: number, dateLabel: string, mark: HTMLImageElement | null) {
  const x = 56
  const y = 48
  const size = 50
  if (mark) {
    ctx.save()
    roundRect(ctx, x, y, size, size, 13)
    ctx.clip()
    ctx.drawImage(mark, x, y, size, size)
    ctx.restore()
  } else {
    ctx.fillStyle = EMBER
    roundRect(ctx, x, y, size, size, 13)
    ctx.fill()
  }

  setFont(ctx, 800, 25, 5)
  ctx.fillStyle = INK
  ctx.textBaseline = "middle"
  ctx.textAlign = "left"
  ctx.fillText("KALDERA", x + size + 14, y + size / 2 + 1)
  resetSpacing(ctx)

  setFont(ctx, 700, 16, 2.4)
  const text = dateLabel.toUpperCase()
  const chipWidth = ctx.measureText(text).width + 40
  const chipHeight = 44
  const chipX = width - 56 - chipWidth
  const chipY = y + (size - chipHeight) / 2
  roundRect(ctx, chipX, chipY, chipWidth, chipHeight, chipHeight / 2)
  ctx.fillStyle = "rgba(8,17,20,.55)"
  ctx.fill()
  ctx.strokeStyle = "rgba(255,255,255,.2)"
  ctx.lineWidth = 1.6
  ctx.stroke()
  ctx.fillStyle = "rgba(255,255,255,.74)"
  ctx.textAlign = "center"
  ctx.fillText(text, chipX + chipWidth / 2, chipY + chipHeight / 2 + 1)
  resetSpacing(ctx)
}

function drawRiskPill(ctx: CanvasRenderingContext2D, data: ShareCardData, x: number, y: number) {
  if (!data.riskLabel || data.riskCode === null) return
  setFont(ctx, 700, 17, 2.2)
  const text = `${data.riskLabel} · Kode ${data.riskCode}`.toUpperCase()
  const width = ctx.measureText(text).width + 56
  const height = 46
  roundRect(ctx, x, y, width, height, height / 2)
  ctx.fillStyle = "rgba(249,115,22,.15)"
  ctx.fill()
  ctx.strokeStyle = "rgba(249,115,22,.42)"
  ctx.lineWidth = 1.6
  ctx.stroke()

  ctx.save()
  ctx.shadowColor = EMBER_BRIGHT
  ctx.shadowBlur = 14
  ctx.beginPath()
  ctx.arc(x + 26, y + height / 2, 5, 0, Math.PI * 2)
  ctx.fillStyle = EMBER_BRIGHT
  ctx.fill()
  ctx.restore()

  ctx.fillStyle = "#ffb27a"
  ctx.textAlign = "left"
  ctx.textBaseline = "middle"
  ctx.fillText(text, x + 40, y + height / 2 + 1)
  resetSpacing(ctx)
}

function drawTitle(ctx: CanvasRenderingContext2D, text: string, x: number, baseline: number, maxWidth: number, startSize: number) {
  let size = startSize
  setFont(ctx, 800, size, -1.4)
  while (size > 44 && ctx.measureText(text).width > maxWidth) {
    size -= 4
    setFont(ctx, 800, size, -1.4)
  }
  ctx.fillStyle = INK
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  ctx.fillText(text, x, baseline)
  resetSpacing(ctx)
}

function drawSubtitle(ctx: CanvasRenderingContext2D, data: ShareCardData, x: number, baseline: number) {
  const parts: string[] = []
  if (data.trailName) parts.push(`Via ${data.trailName}`)
  if (data.province) parts.push(data.province)
  const elevation = data.elevationM ? `${new Intl.NumberFormat("id-ID").format(data.elevationM)} mdpl` : null
  const prefix = parts.length ? `${parts.join(" · ")} · ` : ""
  setFont(ctx, 500, 26)
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  ctx.fillStyle = MUTED
  ctx.fillText(prefix, x, baseline)
  if (elevation) {
    const offset = ctx.measureText(prefix).width
    setFont(ctx, 700, 26)
    ctx.fillStyle = "rgba(248,249,250,.92)"
    ctx.fillText(elevation, x + offset, baseline)
  }
}

function drawFooter(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const baseline = height - 50
  ctx.textAlign = "left"
  ctx.textBaseline = "alphabetic"
  setFont(ctx, 500, 19)
  ctx.fillStyle = "rgba(248,249,250,.46)"
  const maxWidth = width - 112 - 150
  const words = HYPOTHERMIA_DISCLAIMER.split(" ")
  let line = ""
  let y = baseline - 22
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, 56, y)
      line = word
      y += 24
    } else {
      line = next
    }
  }
  if (line) ctx.fillText(line, 56, y)

  setFont(ctx, 700, 19, 1.2)
  ctx.fillStyle = "rgba(248,249,250,.72)"
  ctx.textAlign = "right"
  ctx.fillText("kaldera.id", width - 56, baseline)
  resetSpacing(ctx)
}
type Stat = { value: string; unit: string | null; label: string }

function drawStats(
  ctx: CanvasRenderingContext2D,
  stats: Stat[],
  x: number,
  width: number,
  valueBaseline: number,
  labelBaseline: number,
) {
  if (!stats.length) return
  const column = width / stats.length
  stats.forEach((stat, index) => {
    const columnX = x + index * column
    setFont(ctx, 800, 46, -0.6)
    ctx.textAlign = "left"
    ctx.textBaseline = "alphabetic"
    ctx.fillStyle = INK
    ctx.fillText(stat.value, columnX, valueBaseline)
    if (stat.unit) {
      const offset = ctx.measureText(stat.value).width + 7
      setFont(ctx, 600, 21)
      ctx.fillStyle = "rgba(248,249,250,.72)"
      ctx.fillText(stat.unit, columnX + offset, valueBaseline - 1)
    }
    setFont(ctx, 600, 17, 1.6)
    ctx.fillStyle = FAINT
    ctx.fillText(stat.label.toUpperCase(), columnX, labelBaseline)
    resetSpacing(ctx)
  })
}

function drawProfile(
  ctx: CanvasRenderingContext2D,
  data: ShareCardData,
  box: { x: number; y: number; width: number; height: number },
  metaBaseline: number,
) {
  const samples = data.profile
  if (samples.length < 3) return
  const elevations = samples.map((sample) => sample.elevationM)
  const min = Math.min(...elevations)
  const max = Math.max(...elevations)
  const maxKm = samples[samples.length - 1].km
  if (max - min < 40 || maxKm <= 0) return

  const xOf = (km: number) => box.x + (km / maxKm) * box.width
  const yOf = (elevation: number) => box.y + box.height - ((elevation - min) / (max - min)) * box.height

  if (min < 2600 && max > 2600) {
    const y = yOf(2600)
    ctx.save()
    ctx.setLineDash([6, 8])
    ctx.strokeStyle = "rgba(248,249,250,.22)"
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(box.x, y)
    ctx.lineTo(box.x + box.width, y)
    ctx.stroke()
    ctx.restore()
  }

  ctx.beginPath()
  ctx.moveTo(xOf(0), yOf(samples[0].elevationM))
  for (const sample of samples.slice(1)) ctx.lineTo(xOf(sample.km), yOf(sample.elevationM))
  ctx.lineTo(xOf(maxKm), box.y + box.height)
  ctx.lineTo(box.x, box.y + box.height)
  ctx.closePath()
  const fill = ctx.createLinearGradient(0, box.y, 0, box.y + box.height)
  fill.addColorStop(0, "rgba(232,93,4,.22)")
  fill.addColorStop(1, "rgba(232,93,4,.01)")
  ctx.fillStyle = fill
  ctx.fill()

  const stroke = ctx.createLinearGradient(box.x, 0, box.x + box.width, 0)
  stroke.addColorStop(0, "#2d6a4f")
  stroke.addColorStop(0.55, "#b45309")
  stroke.addColorStop(1, "#f97316")
  ctx.beginPath()
  ctx.moveTo(xOf(0), yOf(samples[0].elevationM))
  for (const sample of samples.slice(1)) ctx.lineTo(xOf(sample.km), yOf(sample.elevationM))
  ctx.strokeStyle = stroke
  ctx.lineWidth = 3.4
  ctx.lineJoin = "round"
  ctx.lineCap = "round"
  ctx.stroke()

  setFont(ctx, 600, 16, 1.2)
  ctx.fillStyle = FAINT
  ctx.textBaseline = "alphabetic"
  ctx.textAlign = "left"
  ctx.fillText(`Mulai ${Math.round(min)} m`, box.x, metaBaseline)
  ctx.textAlign = "center"
  ctx.fillText("Batas vegetasi 2.600 m", box.x + box.width / 2, metaBaseline)
  ctx.textAlign = "right"
  ctx.fillText(`Tertinggi ${Math.round(data.elevationM ?? max)} m`, box.x + box.width, metaBaseline)
  resetSpacing(ctx)
}

function distanceValue(km: number): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(km)
}

function climbValue(metres: number | null): string {
  if (!metres || !Number.isFinite(metres)) return "—"
  return `+${new Intl.NumberFormat("id-ID").format(Math.round(metres))}`
}

export type ShareCardOptions = {
  /** Latar peta relief gunung (jaringan) alih-alih pola kontur abstrak. */
  terrain?: boolean
}

export async function renderShareCard(
  canvas: HTMLCanvasElement,
  data: ShareCardData,
  variant: ShareCardVariant,
  options: ShareCardOptions = {},
): Promise<void> {
  const { width, height } = SHARE_CARD_SIZES[variant]
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d")
  if (!ctx) return

  await ensureFonts()
  const mark = await loadMark()

  const band = variant === "story" ? Math.round(height * 0.66) : Math.round(height * 0.64)
  const backdrop =
    options.terrain === false
      ? null
      : await renderMapSnapshot({
          track: data.track,
          summit: data.summit ?? null,
          width,
          height: band,
        }).catch(() => null)

  ctx.clearRect(0, 0, width, height)
  if (backdrop) {
    // Peta + jejak GPS sudah digambar seukuran bingkai; bagian bawah melebur
    // ke warna kartu agar teks tetap terbaca.
    ctx.drawImage(backdrop.canvas, 0, 0)
    const fade = ctx.createLinearGradient(0, band * 0.72, 0, band)
    fade.addColorStop(0, "rgba(8,17,20,0)")
    fade.addColorStop(1, "rgba(8,17,20,1)")
    ctx.fillStyle = fade
    ctx.fillRect(0, band * 0.72, width, band * 0.28)
    ctx.fillStyle = "#081114"
    ctx.fillRect(0, band, width, height - band)
  } else {
    drawBackground(ctx, width, height)
    drawRoute(ctx, data, width, height, variant)
  }
  drawLegibility(ctx, width, height, Boolean(backdrop))
  drawBrand(ctx, width, `Selesai · ${formatCardDate(data.finishedAt)}`, mark)

  const stats: Stat[] = [
    { value: distanceValue(data.distanceKm), unit: "km", label: "Jarak" },
    { value: climbValue(data.ascentM), unit: data.ascentM ? "m" : null, label: "Pendakian" },
    { value: formatCardDuration(data.durationMin), unit: null, label: "Durasi" },
  ]
  if (data.windChillC !== null) {
    stats.push({
      value: new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(data.windChillC),
      unit: "°C",
      label: "Wind chill",
    })
  }

  if (variant === "story") {
    drawRiskPill(ctx, data, 56, height - 650)
    drawTitle(ctx, mountainLabel(data.mountain), 56, height - 550, width - 112, 76)
    drawSubtitle(ctx, data, 56, height - 500)
    drawProfile(ctx, data, { x: 56, y: height - 470, width: width - 112, height: 160 }, height - 268)
    drawStats(ctx, stats, 56, width - 112, height - 186, height - 140)
    drawFooter(ctx, width, height)
  } else {
    drawRiskPill(ctx, data, 56, height - 390)
    drawTitle(ctx, mountainLabel(data.mountain), 56, height - 292, width - 112, 74)
    drawSubtitle(ctx, data, 56, height - 242)
    drawStats(ctx, stats, 56, width - 112, height - 160, height - 114)
    drawFooter(ctx, width, height)
  }
}