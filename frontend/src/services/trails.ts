import { apiFetch } from "./api"
import type { Conditions, TrailDetail, TrailSummary } from "@/types/api"

export async function listTrails(mountain?: string, signal?: AbortSignal): Promise<TrailSummary[]> {
  const query = mountain ? `?mountain=${encodeURIComponent(mountain)}` : ""
  const payload = await apiFetch<{ data: TrailSummary[] }>(`/api/trails${query}`, { signal })
  return payload.data
}

export async function loadTrail(id: number, signal?: AbortSignal): Promise<TrailDetail> {
  const payload = await apiFetch<{ data: TrailDetail }>(`/api/trails/${id}`, { signal })
  return payload.data
}

export async function loadConditions(
  id: number,
  { hours = 6, start }: { hours?: number; start?: string } = {},
  signal?: AbortSignal,
): Promise<Conditions> {
  const params = new URLSearchParams({ hours: String(hours) })
  if (start) params.set("start", start)
  const payload = await apiFetch<{ data: Conditions }>(`/api/trails/${id}/conditions?${params}`, {
    signal,
    timeoutMs: 25000,
  })
  return payload.data
}

export type TrailComparison = {
  trails: {
    trail_id: number
    name: string
    mountain: string
    distance_km: number | null
    ascent_m: number | null
    estimated_hours: number
    exposure: {
      total_length_km: number
      percent_by_krb: Record<string, number>
      max_krb_level: number
      ground_movement_zones: string[]
      distance_to_crater_m: number | null
      point_count: number
    } | null
    facilities: number
    closed_by_manager: boolean
    data_source: string
    verified_at: string | null
  }[]
  note?: string
}

export async function compareTrails(ids: number[], signal?: AbortSignal): Promise<TrailComparison> {
  const payload = await apiFetch<{ data: TrailComparison }>(
    `/api/compare?trails=${ids.join(",")}`,
    { signal },
  )
  return payload.data
}
