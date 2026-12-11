export type SavedPlan = {
  token: string
  hiker_name: string
  trail_id: number
  trail_name: string
  mountain: string
  created_at: string
  start_at: string
}

const KEY = "kaldera.plans.v1"

export function listSavedPlans(): SavedPlan[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is SavedPlan =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as SavedPlan).token === "string" &&
        typeof (item as SavedPlan).hiker_name === "string",
    )
  } catch {
    return []
  }
}

export function savePlan(plan: SavedPlan): void {
  const current = listSavedPlans().filter((item) => item.token !== plan.token)
  const next = [plan, ...current].slice(0, 20)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* penyimpanan penuh/diblokir: tautan tetap bisa disalin dari halaman rencana */
  }
}

export function removeSavedPlan(token: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(listSavedPlans().filter((item) => item.token !== token)))
  } catch {
    /* abaikan */
  }
}
