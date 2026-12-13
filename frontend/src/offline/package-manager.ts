import { apiFetch } from "@/services/api"
import type { Conditions, OfflineBundle, TrailDetail, VolcanoSummary } from "@/types/api"
import { deleteStoredPackage, listStoredPackages, saveStoredPackage, type StoredPackage } from "./db"

type Progress = (step: string, ratio: number) => void

const TILEJSON_URL = "https://tiles.openfreemap.org/planet"
const DEMNAS_URL = "/api/terrain/demnas/{z}/{x}/{y}.png"
/** Zona yang diunduh: puncak + jalur (radius kecil agar hemat kuota). */
const TILE_ZOOM = [10, 11, 12]
const TILE_BOX_DEG = 0.07
const TILE_CONCURRENCY = 4

function tileRange(lat: number, lon: number, zoom: number) {
  const n = 2 ** zoom
  const xOf = (value: number) => Math.floor(((value + 180) / 360) * n)
  const yOf = (value: number) => {
    const rad = (value * Math.PI) / 180
    return Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n)
  }
  return {
    minX: xOf(lon - TILE_BOX_DEG),
    maxX: xOf(lon + TILE_BOX_DEG),
    minY: yOf(lat + TILE_BOX_DEG),
    maxY: yOf(lat - TILE_BOX_DEG),
  }
}

/**
 * Unduh tile peta di sekitar gunung ke Cache Storage (lewat service worker /
 * HTTP cache) supaya peta masih tampil tanpa sinyal. Kegagalan tile tidak
 * membatalkan paket: jumlah tile berhasil dilaporkan apa adanya.
 */
async function prefetchTiles(
  volcano: VolcanoSummary,
  onProgress: Progress,
  signal?: AbortSignal,
): Promise<string[]> {
  const lat = volcano.latitude
  const lon = volcano.longitude
  if (lat == null || lon == null) return []

  const urls: string[] = []
  try {
    const tilejson = await fetch(TILEJSON_URL, { signal }).then((response) => response.json())
    const template: string | undefined = tilejson?.tiles?.[0]
    const minZoom: number = tilejson?.minzoom ?? 0
    const maxZoom: number = tilejson?.maxzoom ?? 14
    if (template) {
      for (const zoom of TILE_ZOOM) {
        if (zoom < minZoom || zoom > maxZoom) continue
        const { minX, maxX, minY, maxY } = tileRange(lat, lon, zoom)
        for (let x = minX; x <= maxX; x += 1) {
          for (let y = minY; y <= maxY; y += 1) {
            urls.push(template.replace("{z}", String(zoom)).replace("{x}", String(x)).replace("{y}", String(y)))
          }
        }
      }
    }
  } catch {
    /* TileJSON gagal: lanjut ke terrain saja. */
  }
  for (const zoom of TILE_ZOOM) {
    const { minX, maxX, minY, maxY } = tileRange(lat, lon, zoom)
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        urls.push(DEMNAS_URL.replace("{z}", String(zoom)).replace("{x}", String(x)).replace("{y}", String(y)))
      }
    }
  }

  const unique = [...new Set(urls)]
  const stored: string[] = []
  let index = 0
  const worker = async () => {
    while (index < unique.length) {
      if (signal?.aborted) return
      const url = unique[index]
      index += 1
      try {
        const response = await fetch(url, { signal })
        if (response.ok) stored.push(url)
      } catch {
        /* satu tile gagal bukan alasan membatalkan paket */
      }
      onProgress(
        `Mengunduh peta ${stored.length}/${unique.length}`,
        0.45 + (stored.length / Math.max(1, unique.length)) * 0.42,
      )
    }
  }
  await Promise.all(Array.from({ length: TILE_CONCURRENCY }, worker))
  return stored
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === "QuotaExceededError" || error.code === 22)
}

/** Simpan paket; bila kuota penuh, buang paket tertua lalu coba sekali lagi. */
async function persistPackage(record: StoredPackage): Promise<void> {
  try {
    await saveStoredPackage(record)
    return
  } catch (error) {
    if (!isQuotaError(error)) throw error
    const oldest = (await listStoredPackages()).at(-1)
    if (!oldest) throw new Error("Ruang penyimpanan penuh; hapus paket lain lalu coba lagi.")
    await deleteStoredPackage(oldest.key)
    await saveStoredPackage(record)
  }
}

export async function downloadOfflinePackage(
  volcano: VolcanoSummary,
  onProgress: Progress,
  signal?: AbortSignal,
): Promise<StoredPackage> {
  const key = volcano.code.toLowerCase()
  // Minta penyimpanan permanen sebelum mengunduh supaya paket tidak dibuang
  // browser saat ruang menipis.
  try {
    await navigator.storage?.persist?.()
  } catch {
    /* izin ditolak: unduhan tetap jalan */
  }
  onProgress("Mengambil paket data gunung", 0.05)
  const bundlePayload = await apiFetch<{ data: OfflineBundle }>(
    `/api/v1/mountains/${encodeURIComponent(volcano.code)}/offline-bundle?hours=24`,
    { signal, timeoutMs: 60000 },
  )
  onProgress("Mengambil jalur", 0.2)
  const trailsPayload = await apiFetch<{ data: { id: number; name: string }[] }>(
    `/api/trails?mountain=${encodeURIComponent(volcano.name)}`,
    { signal },
  )
  const details: TrailDetail[] = []
  const conditions: Conditions[] = []
  const total = trailsPayload.data.length
  for (const [index, trail] of trailsPayload.data.entries()) {
    onProgress(`Menyimpan jalur ${index + 1}/${total}`, 0.22 + (index / Math.max(1, total)) * 0.2)
    const detail = await apiFetch<{ data: TrailDetail }>(`/api/trails/${trail.id}`, { signal })
    details.push(detail.data)
    try {
      const condition = await apiFetch<{ data: Conditions }>(
        `/api/trails/${trail.id}/conditions?hours=6`,
        { signal, timeoutMs: 30000 },
      )
      conditions.push(condition.data)
    } catch {
      /* cuaca bukan syarat paket; kegagalan dicatat saat pemeriksaan kesiapan */
    }
  }

  const tileUrls = await prefetchTiles(volcano, onProgress, signal)

  onProgress("Menyimpan ke perangkat", 0.94)
  const stored: StoredPackage = {
    key,
    mountain: volcano.name,
    magma_code: volcano.code,
    version: bundlePayload.data.mountain.package_version ?? "1",
    downloaded_at: new Date().toISOString(),
    size_bytes: new Blob([JSON.stringify(bundlePayload.data)]).size,
    bundle: bundlePayload.data,
    volcano,
    trails: details,
    trail_conditions: conditions,
    tile_urls: tileUrls,
  }
  await persistPackage(stored)
  onProgress("Paket tersimpan", 1)
  return stored
}

export type ReadinessItem = {
  id: string
  label: string
  ok: boolean
  detail: string
}

export async function checkOfflineReadiness(stored: StoredPackage): Promise<ReadinessItem[]> {
  const items: ReadinessItem[] = []
  const fetchedAt = stored.bundle.official_magma.fetched_at
  const snapshotAgeHours = fetchedAt
    ? (Date.now() - new Date(fetchedAt).getTime()) / 3_600_000
    : Number.POSITIVE_INFINITY

  const trailCount = stored.trails.length
  const hasSummit = Boolean(stored.bundle.summit_analysis)
  items.push({
    id: "bundle",
    label: "Paket data gunung",
    ok: trailCount > 0 || hasSummit,
    detail: trailCount
      ? `${trailCount} jalur tersimpan lengkap`
      : hasSummit
        ? "Belum ada jalur; paket memuat status resmi dan cuaca puncak."
        : "Paket tidak memuat jalur maupun analisis puncak.",
  })
  items.push({
    id: "version",
    label: "Versi paket sesuai",
    ok: Boolean(stored.version),
    detail: `Versi ${stored.version || "tidak diketahui"} · diunduh ${new Date(stored.downloaded_at).toLocaleString("id-ID")}`,
  })
  items.push({
    id: "snapshot-age",
    label: "Usia data status resmi",
    ok: Number.isFinite(snapshotAgeHours) ? snapshotAgeHours <= 48 : false,
    detail: Number.isFinite(snapshotAgeHours)
      ? `${Math.round(snapshotAgeHours)} jam sejak data resmi diambil`
      : "Waktu data resmi tidak tersedia.",
  })
  // Verifikasi ke Cache Storage: tile bisa sudah dievict atau tidak pernah
  // masuk cache, dan pengguna di lapangan bergantung pada laporan ini.
  let tilesOnDevice = 0
  if (stored.tile_urls.length && typeof caches !== "undefined") {
    for (const url of stored.tile_urls) {
      try {
        if (await caches.match(url)) tilesOnDevice += 1
      } catch {
        /* cache tidak tersedia: anggap belum tersimpan */
      }
    }
  }
  items.push({
    id: "tiles",
    label: "Peta area jalur",
    ok: tilesOnDevice > 0,
    detail: stored.tile_urls.length
      ? `${tilesOnDevice} dari ${stored.tile_urls.length} bagian peta terverifikasi di perangkat.`
      : "Peta belum tersimpan; jalur memakai sketsa.",
  })

  let storageOk = false
  let storageDetail = "Penyimpanan permanen tidak tersedia di browser ini."
  if (navigator.storage?.persist) {
    try {
      storageOk = await navigator.storage.persist()
      storageDetail = storageOk
        ? "Penyimpanan permanen diizinkan."
        : "Penyimpanan permanen belum diizinkan; paket bisa terhapus saat ruang menipis."
    } catch {
      storageDetail = "Izin penyimpanan permanen ditolak."
    }
  }
  items.push({ id: "storage", label: "Penyimpanan permanen", ok: storageOk, detail: storageDetail })

  let locationOk = false
  let locationDetail = "Izin lokasi belum diberikan atau tidak didukung."
  if (navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({ name: "geolocation" })
      locationOk = status.state === "granted"
      locationDetail =
        status.state === "granted"
          ? "Izin lokasi aktif."
          : status.state === "denied"
            ? "Izin lokasi ditolak; GPS tidak akan tersedia di Mode Pendakian."
            : "Izin lokasi belum diminta; GPS baru aktif setelah diizinkan."
    } catch {
      /* browser tanpa Permissions API */
    }
  }
  items.push({ id: "location", label: "Izin lokasi", ok: locationOk, detail: locationDetail })

  items.push({
    id: "weather",
    label: "Data cuaca",
    ok: stored.trail_conditions.length > 0 || Boolean(stored.bundle.summit_analysis?.hourly?.length),
    detail:
      stored.trail_conditions.length > 0
        ? `${stored.trail_conditions.length} data kondisi tersimpan, bukan prakiraan langsung.`
        : stored.bundle.summit_analysis?.hourly?.length
          ? "Data cuaca puncak tersimpan, bukan prakiraan langsung."
          : "Data cuaca tidak tersedia; ditampilkan sebagai tidak diketahui saat offline.",
  })

  return items
}

export function packageAge(iso: string): string {
  const hours = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000))
  if (hours < 1) return "baru saja"
  if (hours < 24) return `${hours} jam lalu`
  return `${Math.round(hours / 24)} hari lalu`
}