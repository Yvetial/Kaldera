import { apiFetch } from "./api"
import type { SourcePayload } from "@/types/api"

export type SourceResponse = {
  data: SourcePayload
  source: string
  source_url: string
  source_time: string | null
  fetched_at: string
  stale: boolean
  disclaimer: string
  note: string
}

export async function loadSource(code: string | undefined, limit: number, signal?: AbortSignal): Promise<SourceResponse> {
  const params = new URLSearchParams({ limit: String(limit) })
  if (code) params.set("code", code)
  return apiFetch<SourceResponse>(`/api/source?${params}`, { signal })
}
