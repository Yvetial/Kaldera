import type { Map as MapLibreMap } from "maplibre-gl"
import { overviewStyle } from "@/maps/styles"
import { loadMapLibre } from "@/maps/maplibre"

/**
 * Snapshot peta untuk kartu bagikan.
 *
 * Memakai MapLibre dengan gaya yang sama seperti peta jalur di aplikasi
 * (OpenFreeMap + hillshade), lalu menambahkan jejak GPS sebagai garis oranye.
 * Hasilnya berupa canvas 2D yang bisa diekspor, bukan tangkapan layar WebGL
 * (yang butuh `preserveDrawingBuffer`).
 */

export type MapPoint = { lat: number; lon: number }

export type MapSnapshot = {
  canvas: HTMLCanvasElement
  /** Meter per piksel pada zoom snapshot, untuk label skala. */
  metresPerPixel: number
}

function toLine(points: MapPoint[]) {
  return {
    type: "Feature" as const,
    properties: {},
    geometry: {
      type: "LineString" as const,
      coordinates: points.map((point) => [point.lon, point.lat]),
    },
  }
}

function boundsOf(points: MapPoint[]) {
  let minLat = points[0].lat
  let maxLat = points[0].lat
  let minLon = points[0].lon
  let maxLon = points[0].lon
  for (const point of points) {
    minLat = Math.min(minLat, point.lat)
    maxLat = Math.max(maxLat, point.lat)
    minLon = Math.min(minLon, point.lon)
    maxLon = Math.max(maxLon, point.lon)
  }
  // Jejak yang hampir berupa titik tetap butuh kotak yang terlihat.
  const padLat = Math.max((maxLat - minLat) * 0.25, 0.0025)
  const padLon = Math.max((maxLon - minLon) * 0.25, 0.0025)
  return [
    [minLon - padLon, minLat - padLat],
    [maxLon + padLon, maxLat + padLat],
  ] as [[number, number], [number, number]]
}

/**
 * Tunggu satu bingkai yang benar-benar sudah digambar setelah semua tile
 * termuat. `idle` saja bisa datang sebelum frame baru ditulis ke buffer,
 * jadi setelah itu masih menunggu satu event `render`.
 */
async function waitForPaint(map: MapLibreMap, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  // 1. Tunggu semua tile termuat (bila belum).
  if (!(map.loaded() && map.areTilesLoaded())) {
    await new Promise<void>((resolve) => {
      const finish = () => {
        window.clearTimeout(timer)
        map.off("idle", finish)
        resolve()
      }
      const timer = window.setTimeout(finish, Math.max(0, deadline - Date.now()))
      map.on("idle", finish)
    })
  }
  // 2. Tunggu satu frame render berikutnya agar buffer berisi gambar akhir.
  await new Promise<void>((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      map.off("render", finish)
      resolve()
    }
    const timer = window.setTimeout(finish, 1200)
    map.on("render", finish)
    map.triggerRepaint()
  })
}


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

const RELIEF_LOW: [number, number, number] = [178, 199, 182]
const RELIEF_MID: [number, number, number] = [214, 208, 184]
const RELIEF_HIGH: [number, number, number] = [243, 241, 234]

function reliefTint(t: number): [number, number, number] {
  const clamped = Math.min(1, Math.max(0, t))
  const [from, to, k] = clamped < 0.55
    ? [RELIEF_LOW, RELIEF_MID, clamped / 0.55]
    : [RELIEF_MID, RELIEF_HIGH, (clamped - 0.55) / 0.45]
  return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k]
}

/**
 * Susun satu gambar relief untuk kotak peta: tile terrarium DEMNAS didekode,
 * lalu dihitung hillshade + warna hipsometrik. `null` bila tile tidak tersedia.
 */
async function buildRelief(
  bounds: [[number, number], [number, number]],
): Promise<{ url: string; coordinates: [[number, number], [number, number], [number, number], [number, number]] } | null> {
  const [west, south] = bounds[0]
  const [east, north] = bounds[1]
  const span = Math.max(east - west, north - south)
  // Zoom dipilih agar kotak peta tertutup sekitar 3x3 tile.
  const zoom = Math.min(14, Math.max(9, Math.round(Math.log2(360 / Math.max(span, 1e-4)))))
  const x0 = Math.floor(lonToTileX(west, zoom))
  const x1 = Math.floor(lonToTileX(east, zoom))
  const y0 = Math.floor(latToTileY(north, zoom))
  const y1 = Math.floor(latToTileY(south, zoom))
  if ((x1 - x0 + 1) * (y1 - y0 + 1) > 16) return null

  const TILE = 256
  const width = (x1 - x0 + 1) * TILE
  const height = (y1 - y0 + 1) * TILE
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext("2d", { willReadFrequently: true })
  if (!ctx) return null

  try {
    const tiles = await Promise.all(
      Array.from({ length: (x1 - x0 + 1) * (y1 - y0 + 1) }, (_, index) => {
        const tx = x0 + (index % (x1 - x0 + 1))
        const ty = y0 + Math.floor(index / (x1 - x0 + 1))
        return fetch(`/api/terrain/demnas/${zoom}/${tx}/${ty}.png`).then(async (response) => {
          if (!response.ok) throw new Error("tile")
          return { tx, ty, image: await createImageBitmap(await response.blob()) }
        })
      }),
    )
    for (const tile of tiles) {
      ctx.drawImage(tile.image, (tile.tx - x0) * TILE, (tile.ty - y0) * TILE, TILE, TILE)
    }
  } catch {
    return null
  }

  const image = ctx.getImageData(0, 0, width, height)
  const data = image.data
  const elevation = new Float32Array(width * height)
  let min = Infinity
  let max = -Infinity
  for (let index = 0; index < elevation.length; index += 1) {
    const value = decodeElevation(data[index * 4], data[index * 4 + 1], data[index * 4 + 2])
    elevation[index] = value
    if (value > -1000) {
      min = Math.min(min, value)
      max = Math.max(max, value)
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null
  const spanElev = Math.max(60, max - min)

  const metresPerPixel = (156543.03392 * Math.cos((((north + south) / 2) * Math.PI) / 180)) / 2 ** zoom
  const azimuth = (315 * Math.PI) / 180
  const altitude = (45 * Math.PI) / 180
  const lx = Math.cos(altitude) * Math.sin(azimuth)
  const ly = Math.cos(altitude) * Math.cos(azimuth)
  const lz = Math.sin(altitude)

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x
      const value = elevation[index]
      const left = elevation[index - (x > 0 ? 1 : 0)]
      const right = elevation[index + (x < width - 1 ? 1 : 0)]
      const up = elevation[index - (y > 0 ? width : 0)]
      const down = elevation[index + (y < height - 1 ? width : 0)]
      const dzdx = (right - left) / (2 * metresPerPixel)
      const dzdy = (down - up) / (2 * metresPerPixel)
      const norm = Math.sqrt(dzdx * dzdx + dzdy * dzdy + 1)
      const shade = Math.max(0, (lx * -dzdx + ly * -dzdy + lz) / norm)
      const [r, g, b] = reliefTint((value - min) / spanElev)
      // Bayangan tetap terang agar medan terbaca sebagai peta, bukan bidang gelap.
      const light = 0.42 + 1.05 * shade
      data[index * 4] = Math.min(255, r * light)
      data[index * 4 + 1] = Math.min(255, g * light)
      data[index * 4 + 2] = Math.min(255, b * light)
      data[index * 4 + 3] = 255
    }
  }
  ctx.putImageData(image, 0, 0)

  const westEdge = (x0 / 2 ** zoom) * 360 - 180
  const eastEdge = ((x1 + 1) / 2 ** zoom) * 360 - 180
  const northEdge = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y0) / 2 ** zoom))) * 180) / Math.PI
  const southEdge = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y1 + 1)) / 2 ** zoom))) * 180) / Math.PI
  return {
    url: canvas.toDataURL("image/png"),
    coordinates: [
      [westEdge, northEdge],
      [eastEdge, northEdge],
      [eastEdge, southEdge],
      [westEdge, southEdge],
    ],
  }
}

const cache = new Map<string, Promise<MapSnapshot | null>>()

function cacheKey(track: MapPoint[], summit: MapPoint | null | undefined, width: number, height: number) {
  const first = track[0]
  const last = track[track.length - 1]
  const round = (value: number) => value.toFixed(3)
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

/** Snapshot peta + jejak. `null` bila WebGL/tile tidak tersedia (mis. luring). */
export function renderMapSnapshot(options: {
  track: MapPoint[]
  summit?: MapPoint | null
  width: number
  height: number
}): Promise<MapSnapshot | null> {
  const key = cacheKey(options.track, options.summit, options.width, options.height)
  const hit = cache.get(key)
  if (hit) return hit
  const pending = buildSnapshot(options)
  cache.set(key, pending)
  void pending.then((value) => {
    // Kegagalan tidak di-cache agar percobaan berikutnya masih bisa memuat.
    if (!value) cache.delete(key)
  })
  return pending
}

async function buildSnapshot(options: {
  track: MapPoint[]
  summit?: MapPoint | null
  width: number
  height: number
}): Promise<MapSnapshot | null> {
  const { track, summit, width, height } = options
  if (track.length < 2) return null

  const maplibregl = await loadMapLibre()
  const container = document.createElement("div")
  container.style.cssText = `position:fixed;left:-9999px;top:0;width:${width}px;height:${height}px;pointer-events:none`
  document.body.appendChild(container)

  let map: MapLibreMap | null = null
  try {
    map = new maplibregl.Map({
      container,
      style: overviewStyle(false),
      bounds: boundsOf(summit ? [...track, summit] : track),
      // Zoom dibatasi agar konteks (pantai, jalan, kontur) tetap terlihat;
      // tanpa batas ini peta hanya menampilkan bidang medan tanpa rujukan.
      fitBoundsOptions: { padding: 0, maxZoom: 13.2 },
      attributionControl: false,
      interactive: false,
      canvasContextAttributes: { preserveDrawingBuffer: true },
      fadeDuration: 0,
    })

    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("Peta tidak siap")), 12_000)
      map?.once("load", () => {
        window.clearTimeout(timer)
        resolve()
      })
    })
    if (!map) return null

    map.addSource("snapshot-track", { type: "geojson", data: toLine(track) })
    map.addLayer({
      id: "snapshot-track-casing",
      type: "line",
      source: "snapshot-track",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#081114", "line-width": 12, "line-opacity": 0.6 },
    })
    map.addLayer({
      id: "snapshot-track-line",
      type: "line",
      source: "snapshot-track",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#ff8a3d", "line-width": 7, "line-opacity": 1 },
    })

    const start = track[0]
    const end = track[track.length - 1]
    const pointSource = (points: MapPoint[]) => ({
      type: "FeatureCollection" as const,
      features: points.map((point) => ({
        type: "Feature" as const,
        properties: {},
        geometry: { type: "Point" as const, coordinates: [point.lon, point.lat] },
      })),
    })
    map.addSource("snapshot-start", { type: "geojson", data: pointSource([start]) })
    map.addLayer({
      id: "snapshot-start",
      type: "circle",
      source: "snapshot-start",
      paint: {
        "circle-radius": 8,
        "circle-color": "#081114",
        "circle-stroke-width": 2,
        "circle-stroke-color": "#f8f9fa",
      },
    })
    map.addSource("snapshot-end", { type: "geojson", data: pointSource([end]) })
    map.addLayer({
      id: "snapshot-end",
      type: "circle",
      source: "snapshot-end",
      paint: {
        "circle-radius": 10,
        "circle-color": "#ff8a3d",
        "circle-stroke-width": 2,
        "circle-stroke-color": "rgba(8,17,20,.85)",
      },
    })
    if (summit) {
      map.addSource("snapshot-summit", { type: "geojson", data: pointSource([summit]) })
      map.addLayer({
        id: "snapshot-summit",
        type: "circle",
        source: "snapshot-summit",
        paint: {
          "circle-radius": 8,
          "circle-color": "rgba(248,249,250,.92)",
          "circle-stroke-width": 2,
          "circle-stroke-color": "rgba(8,17,20,.7)",
        },
      })
    }

    // Relief: tile DEMNAS didekode sendiri menjadi bayangan medan (terrarium
    // mentah terlihat seperti noise RGB), lalu dipasang sebagai image source
    // di bawah jalan/label supaya gunung tidak tampak rata.
    const relief = await buildRelief(map.getBounds().toArray() as [[number, number], [number, number]])
    if (relief) {
      map.addSource("snapshot-relief", { type: "image", url: relief.url, coordinates: relief.coordinates })
      // Relief diletakkan di atas tutupan lahan tetapi di bawah air, jalan,
      // dan label: medan terlihat, sementara laut tetap biru dan jalan putih.
      const layers = map.getStyle().layers ?? []
      const before =
        layers.find((layer) => layer.id === "water")?.id ??
        layers.find((layer) => layer.type === "line")?.id ??
        layers.find((layer) => layer.type === "symbol")?.id
      map.addLayer(
        {
          id: "snapshot-relief",
          type: "raster",
          source: "snapshot-relief",
          paint: { "raster-opacity": 0.95, "raster-saturation": -0.3, "raster-contrast": 0.12 },
        },
        before,
      )
    }

    await waitForPaint(map)

    const gl = map.getCanvas()
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) return null
    ctx.drawImage(gl, 0, 0, width, height)

    const zoom = map.getZoom()
    const centre = map.getCenter()
    const metresPerPixel =
      (156543.03392 * Math.cos((centre.lat * Math.PI) / 180)) / 2 ** zoom

    return { canvas, metresPerPixel }
  } catch {
    return null
  } finally {
    map?.remove()
    container.remove()
  }
}
