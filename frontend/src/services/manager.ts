import { apiFetch, setManagerToken } from "./api"
import type { ManagerOverview, ManagerPlan, ManagerSos, Plan, TrailSummary } from "@/types/api"

export async function managerLogin(email: string, password: string): Promise<{ token: string; role: string; volcano_codes: string[] }> {
  const payload = await apiFetch<{
    data: { token: string; role: string; volcano_codes: string[] }
  }>("/api/auth/login", { method: "POST", body: { email, password } })
  setManagerToken(payload.data.token)
  return payload.data
}

export async function managerOverview(signal?: AbortSignal): Promise<ManagerOverview> {
  const payload = await apiFetch<{ data: ManagerOverview }>("/api/manager/overview", {
    auth: true,
    signal,
  })
  return payload.data
}

export async function managerPlans(signal?: AbortSignal): Promise<ManagerPlan[]> {
  const payload = await apiFetch<{ data: ManagerPlan[] }>("/api/manager/plans", { auth: true, signal })
  return payload.data
}

export async function managerSos(signal?: AbortSignal): Promise<ManagerSos[]> {
  const payload = await apiFetch<{ data: ManagerSos[] }>("/api/manager/sos", { auth: true, signal })
  return payload.data
}

export async function closeManagerSos(id: number): Promise<ManagerSos> {
  const payload = await apiFetch<{ data: ManagerSos }>(`/api/manager/sos/${id}/close`, {
    method: "POST",
    body: {},
    auth: true,
  })
  return payload.data
}

export async function setTrailClosure(
  trailId: number,
  closed: boolean,
  reason: string | null,
): Promise<TrailSummary | { trail_id: number; name: string; closed: boolean; reason: string | null }> {
  const payload = await apiFetch<{ data: TrailSummary }>(
    `/api/manager/trails/${trailId}/closure`,
    { method: "POST", body: { closed, reason }, auth: true },
  )
  return payload.data
}

export async function managerSosDetail(planToken: string): Promise<Plan> {
  const payload = await apiFetch<{ data: Plan }>(`/api/plans/${encodeURIComponent(planToken)}`, {
    auth: true,
  })
  return payload.data
}
