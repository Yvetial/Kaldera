import { apiFetch } from "./api"

export type HazardRecord = {
  id: string
  title: string
  volcano_code: string | null
  occurred_at: string | null
  fetched_at: string | null
  stale: boolean
  data: Record<string, unknown> | null
}

export type MagmaStatistics = HazardRecord & { data: { var?: number; ven?: number; vona?: number } | null }

export type MagmaRecommendation = { date: string | null; context: string; url: string | null }

export type HazardDigest = {
  ground_movement: HazardRecord[]
  earthquake: HazardRecord[]
  statistics: MagmaStatistics | null
  rektek: (HazardRecord & { data: Record<string, MagmaRecommendation> | null }) | null
  source: string
  source_time: string | null
  fetched_at: string | null
  stale: boolean
  disclaimer: string
}

/** Gempa, gerakan tanah, statistik aktivitas, dan rekomendasi teknis dari cache MAGMA. */
export async function loadHazards(
  { limit = 5, signal }: { limit?: number; signal?: AbortSignal } = {},
): Promise<HazardDigest> {
  const payload = await apiFetch<{ data: Omit<HazardDigest, "source" | "source_time" | "fetched_at" | "stale" | "disclaimer"> } & HazardDigest>(
    `/api/hazards?limit=${limit}`,
    { signal, timeoutMs: 20000 },
  )
  return {
    ground_movement: payload.data?.ground_movement ?? [],
    earthquake: payload.data?.earthquake ?? [],
    statistics: payload.data?.statistics ?? null,
    rektek: payload.data?.rektek ?? null,
    source: payload.source,
    source_time: payload.source_time,
    fetched_at: payload.fetched_at,
    stale: payload.stale,
    disclaimer: payload.disclaimer,
  }
}

/** Rombak `rektek.data` berbentuk objek berkategori menjadi daftar terurut terbaru. */
export function recommendations(digest: HazardDigest | null): Array<MagmaRecommendation & { category: string }> {
  const raw = digest?.rektek?.data
  if (!raw) return []
  return Object.entries(raw)
    .filter(([, value]) => value && typeof value === "object" && typeof value.context === "string")
    .map(([category, value]) => ({ category, ...value }))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
}
