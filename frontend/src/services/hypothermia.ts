import { apiFetch } from "./api"

export type HypothermiaSummary = {
  code: number
  label: string
  windChillC: number | null
  confidence: number | null
  forecastTime: string | null
  factors: string[]
  trailName: string | null
  disclaimer: string
}

type SummaryRisk = {
  hypothermia_risk_code: number
  hypothermia_risk_label: string
  confidence: number | null
  effective_wind_chill_c: number | null
  forecast_time: string | null
  primary_factors?: string[]
  trail_name?: string | null
}

type SummaryResponse = {
  risk: SummaryRisk | null
  model_available: boolean
  disclaimer: string
  note?: string | null
}

const TTL_MS = 10 * 60 * 1000
const NEGATIVE_TTL_MS = 60 * 1000
const cache = new Map<string, { expires: number; value: Promise<HypothermiaSummary | null> }>()

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
}

function toSummary(response: SummaryResponse): HypothermiaSummary | null {
  const risk = response.risk
  if (!risk) return null
  return {
    code: risk.hypothermia_risk_code,
    label: risk.hypothermia_risk_label,
    windChillC: Number.isFinite(risk.effective_wind_chill_c) ? risk.effective_wind_chill_c : null,
    confidence: Number.isFinite(risk.confidence) ? risk.confidence : null,
    forecastTime: risk.forecast_time,
    factors: risk.primary_factors ?? [],
    trailName: risk.trail_name ?? null,
    disclaimer: response.disclaimer,
  }
}

/**
 * Ringkasan risiko hipotermia dari endpoint ringan KALDERA. Hasil null
 * (belum tersedia) di-cache singkat agar hover berulang tidak membanjiri server.
 */
export function loadHypothermiaSummary(
  mountainName: string,
  signal?: AbortSignal,
): Promise<HypothermiaSummary | null> {
  const key = slugify(mountainName)
  const hit = cache.get(key)
  if (hit && hit.expires > Date.now()) return hit.value
  if (signal?.aborted) return Promise.resolve(null)

  const request = apiFetch<{ data: SummaryResponse }>(
    `/api/v1/mountains/${encodeURIComponent(key)}/hypothermia-summary?hours=6`,
    { timeoutMs: 15000 },
  )
    .then(({ data }) => toSummary(data))
    .catch(() => null)

  const entry = { expires: Date.now() + TTL_MS, value: request }
  cache.set(key, entry)
  request.then((result) => {
    if (!result && cache.get(key) === entry) entry.expires = Date.now() + NEGATIVE_TTL_MS
  })
  return request
}
