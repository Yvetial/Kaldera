import { apiFetch } from "./api"
import type { Plan, SosReceipt } from "@/types/api"

export type PlanInput = {
  trail_id: number
  hiker_name: string
  start_at: string
  expected_down_at: string
  tolerance_minutes?: number
  contact: { name: string; email: string | null; phone: string | null }
}

export async function createPlan(input: PlanInput): Promise<Plan> {
  const payload = await apiFetch<{ data: Plan }>("/api/plans", { method: "POST", body: input })
  return payload.data
}

export async function loadPlan(token: string, signal?: AbortSignal): Promise<Plan> {
  const payload = await apiFetch<{ data: Plan }>(`/api/plans/${encodeURIComponent(token)}`, { signal })
  return payload.data
}

export async function checkIn(
  token: string,
  body: { client_event_id: string; checked_at: string; latitude: number | null; longitude: number | null; kind?: string },
  signal?: AbortSignal,
): Promise<Plan> {
  const payload = await apiFetch<{ data: Plan; duplicate?: boolean }>(
    `/api/plans/${encodeURIComponent(token)}/checkin`,
    { method: "POST", body, signal },
  )
  return payload.data
}

export async function closePlan(token: string): Promise<Plan> {
  const payload = await apiFetch<{ data: Plan }>(`/api/plans/${encodeURIComponent(token)}/close`, {
    method: "POST",
    body: {},
  })
  return payload.data
}

export async function sendSos(
  token: string,
  body: { client_event_id: string; latitude: number | null; longitude: number | null; client_time: string },
): Promise<SosReceipt> {
  return apiFetch<SosReceipt>("/api/sos", { method: "POST", body: { token, ...body } })
}
