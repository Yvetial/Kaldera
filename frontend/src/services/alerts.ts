import { apiFetch } from "./api"
import type { AlertDetail, AlertItem } from "@/types/api"

export type AlertList = {
  data: AlertItem[]
  source: string
  fetched_at: string | null
  stale: boolean
  disclaimer: string
}

export async function listAlerts(options: { kind?: "ven" | "vona"; limit?: number } = {}, signal?: AbortSignal) {
  const params = new URLSearchParams()
  if (options.kind) params.set("kind", options.kind)
  if (options.limit) params.set("limit", String(options.limit))
  const suffix = params.size ? `?${params}` : ""
  return apiFetch<AlertList>(`/api/alerts${suffix}`, { signal })
}

export async function loadAlert(identifier: string, signal?: AbortSignal): Promise<AlertDetail> {
  const payload = await apiFetch<{ data: AlertDetail }>(`/api/alerts/${encodeURIComponent(identifier)}`, {
    signal,
  })
  return payload.data
}
