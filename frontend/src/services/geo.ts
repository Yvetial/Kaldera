import { apiFetch } from "./api"
import type { HazardFeature, HazardFeatureCollection } from "@/types/api"

export type HazardLayerId = "quake" | "ground" | "volcano"

export type HazardLayerPayload = {
  features: HazardFeature[]
  count: number
  source: string
  source_time: string | null
  fetched_at: string | null
  stale: boolean
  disclaimer: string
}

/**
 * Lapisan geospasial MAGMA (gempa & gerakan tanah) dari cache backend.
 * Koordinat sudah WGS84 [lon, lat]; titik tanpa koordinat dibuang server.
 */
export async function loadHazardLayer(
  layers: HazardLayerId[] = ["quake", "ground"],
  { limit = 200, signal }: { limit?: number; signal?: AbortSignal } = {},
): Promise<HazardLayerPayload> {
  const params = new URLSearchParams({ layers: layers.join(","), limit: String(limit) })
  const payload = await apiFetch<{
    data: HazardFeatureCollection
    count: number
    source: string
    source_time: string | null
    fetched_at: string | null
    stale: boolean
    disclaimer: string
  }>(`/api/geo/hazards?${params}`, { signal, timeoutMs: 20000 })
  return {
    features: payload.data?.features ?? [],
    count: payload.count ?? 0,
    source: payload.source,
    source_time: payload.source_time,
    fetched_at: payload.fetched_at,
    stale: payload.stale,
    disclaimer: payload.disclaimer,
  }
}