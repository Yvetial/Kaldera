import { apiFetch } from "./api"
import type { FetchMeta, TrailSummary, VolcanoDetail, VolcanoSummary } from "@/types/api"

export type VolcanoCollection = {
  data: VolcanoSummary[]
  fetched_at: string | null
  stale: boolean
  source: string
  source_time: string | null
  disclaimer: string
  note?: string
}

export async function loadVolcanoIndex(signal?: AbortSignal): Promise<{
  volcanoes: VolcanoSummary[]
  trails: TrailSummary[]
  trailCounts: Map<string, number>
  demo: boolean
  meta: FetchMeta & { source: string; source_time: string | null; disclaimer: string; note?: string }
}> {
  const [collection, trails] = await Promise.all([
    apiFetch<VolcanoCollection>("/api/volcanoes", { signal }),
    apiFetch<{ data: TrailSummary[] }>("/api/trails", { signal }),
  ])
  const trailCounts = new Map<string, number>()
  for (const trail of trails.data) {
    trailCounts.set(trail.magma_code, (trailCounts.get(trail.magma_code) ?? 0) + 1)
  }
  const demo = trails.data.some((trail) =>
    (trail.data_source ?? "").toLowerCase().includes("contoh"),
  )
  return {
    volcanoes: collection.data,
    trails: trails.data,
    trailCounts,
    demo,
    meta: {
      fetched_at: collection.fetched_at,
      stale: collection.stale,
      source: collection.source,
      source_time: collection.source_time,
      disclaimer: collection.disclaimer,
      note: collection.note,
    },
  }
}

/**
 * Satu permintaan detail per kode dipakai bersama: halaman detail memanggil
 * `loadVolcano` dan `loadVolcanoTrails` sekaligus, dan keduanya butuh data yang
 * sama. Hasil disimpan singkat agar tidak ada GET ganda.
 */
const detailCache = new Map<string, { at: number; promise: Promise<VolcanoDetail> }>()
const DETAIL_TTL_MS = 60_000

export async function loadVolcano(code: string, signal?: AbortSignal): Promise<VolcanoDetail> {
  const cached = detailCache.get(code)
  if (cached && Date.now() - cached.at < DETAIL_TTL_MS) return cached.promise
  const promise = apiFetch<{ data: VolcanoDetail }>(`/api/volcanoes/${encodeURIComponent(code)}`, {
    signal,
  }).then((payload) => payload.data)
  promise.catch(() => detailCache.delete(code))
  detailCache.set(code, { at: Date.now(), promise })
  return promise
}

export async function loadVolcanoTrails(code: string, signal?: AbortSignal): Promise<TrailSummary[]> {
  const volcano = await loadVolcano(code, signal)
  const payload = await apiFetch<{ data: TrailSummary[] }>(
    `/api/trails?mountain=${encodeURIComponent(volcano.name)}`,
    { signal },
  )
  return payload.data
}
/** Daftar gunung dari cache MAGMA (dipakai katalog dinamis, tanpa hardcode). */
export async function loadVolcanoCatalog(signal?: AbortSignal): Promise<VolcanoSummary[]> {
  const collection = await apiFetch<VolcanoCollection>("/api/volcanoes", { signal })
  return collection.data
}