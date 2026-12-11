import { apiFetch } from "@/services/api"
import type { Conditions, OfflineBundle, TrailDetail, VolcanoSummary } from "@/types/api"
import { saveStoredPackage, type StoredPackage } from "./db"

type Progress = (step: string, ratio: number) => void

export async function downloadOfflinePackage(
  volcano: VolcanoSummary,
  onProgress: Progress,
  signal?: AbortSignal,
): Promise<StoredPackage> {
  const key = volcano.code.toLowerCase()
  onProgress("Mengambil paket data gunung", 0.1)
  const bundlePayload = await apiFetch<{ data: OfflineBundle }>(
    `/api/v1/mountains/${encodeURIComponent(volcano.code)}/offline-bundle?hours=24`,
    { signal, timeoutMs: 60000 },
  )
  onProgress("Mengambil geometri jalur", 0.45)
  const trailsPayload = await apiFetch<{ data: { id: number; name: string }[] }>(
    `/api/trails?mountain=${encodeURIComponent(volcano.name)}`,
    { signal },
  )
  const details: TrailDetail[] = []
  const conditions: Conditions[] = []
  const total = trailsPayload.data.length
  for (const [index, trail] of trailsPayload.data.entries()) {
    onProgress(`Menyimpan jalur ${index + 1}/${total}`, 0.5 + (index / Math.max(1, total)) * 0.35)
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

  onProgress("Menulis penyimpanan perangkat", 0.92)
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
  }
  await saveStoredPackage(stored)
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

  items.push({
    id: "bundle",
    label: "Paket data gunung",
    ok: Boolean(stored.bundle?.trails?.length),
    detail: stored.bundle?.trails?.length
      ? `${stored.bundle.trails.length} jalur tersimpan; ${stored.trails.length} geometri lengkap`
      : "Paket data tidak memuat jalur.",
  })
  items.push({
    id: "version",
    label: "Versi paket sesuai",
    ok: Boolean(stored.version),
    detail: `Versi ${stored.version || "tidak diketahui"} · diunduh ${new Date(stored.downloaded_at).toLocaleString("id-ID")}`,
  })
  items.push({
    id: "snapshot-age",
    label: "Umur snapshot status resmi",
    ok: Number.isFinite(snapshotAgeHours) ? snapshotAgeHours <= 48 : false,
    detail: Number.isFinite(snapshotAgeHours)
      ? `${Math.round(snapshotAgeHours)} jam sejak data resmi diambil`
      : "Waktu snapshot resmi tidak tersedia.",
  })
  items.push({
    id: "tiles",
    label: "Tile peta koridor",
    ok: false,
    detail: "Paket tile topografi belum dibuat server untuk gunung ini; peta jalur memakai sketsa geometri tersimpan.",
  })

  let storageOk = false
  let storageDetail = "API penyimpanan persisten tidak tersedia di browser ini."
  if (navigator.storage?.persist) {
    try {
      storageOk = await navigator.storage.persist()
      storageDetail = storageOk
        ? "Browser menyetujui penyimpanan persisten."
        : "Browser belum memberi penyimpanan persisten; paket bisa dihapus saat ruang menipis."
    } catch {
      storageDetail = "Izin penyimpanan persisten ditolak."
    }
  }
  items.push({ id: "storage", label: "Penyimpanan persisten", ok: storageOk, detail: storageDetail })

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
    label: "Snapshot cuaca",
    ok: stored.trail_conditions.length > 0,
    detail:
      stored.trail_conditions.length > 0
        ? `${stored.trail_conditions.length} snapshot kondisi tersimpan; bukan prakiraan langsung.`
        : "Snapshot cuaca tidak tersedia; tampilkan sebagai tidak diketahui saat offline.",
  })

  return items
}

export function packageAge(iso: string): string {
  const hours = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3_600_000))
  if (hours < 1) return "baru saja"
  if (hours < 24) return `${hours} jam lalu`
  return `${Math.round(hours / 24)} hari lalu`
}
