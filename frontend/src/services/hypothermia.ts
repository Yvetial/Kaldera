import { apiFetch } from "./api"
import type { OfflineBundle } from "@/types/api"

export type HypothermiaSummary = {
  code: number
  label: string
  windChillC: number | null
  confidence: number | null
  forecastTime: string | null
}

const cache = new Map<string, Promise<HypothermiaSummary | null>>()

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
}

/**
 * Ringkasan risiko hipotermia dari model backend. Hanya tersedia untuk gunung
 * yang terdaftar di paket offline; selain itu mengembalikan null (bukan menebak).
 */
export function loadHypothermiaSummary(mountainName: string, signal?: AbortSignal): Promise<HypothermiaSummary | null> {
  const key = slugify(mountainName)
  const cached = cache.get(key)
  if (cached) return cached

  const request = apiFetch<{ data: OfflineBundle }>(
    `/api/v1/mountains/${encodeURIComponent(key)}/offline-bundle?hours=6`,
    { signal, timeoutMs: 30000 },
  )
    .then(({ data }) => {
      const points = data.trails.flatMap((trail) =>
        trail.segment_hypothermia_risk.map((risk) => ({ ...risk, modelAvailable: trail.model_available })),
      )
      if (!points.length) return null
      const worst = points.reduce((a, b) => (b.hypothermia_risk_code > a.hypothermia_risk_code ? b : a))
      return {
        code: worst.hypothermia_risk_code,
        label: worst.hypothermia_risk_label,
        windChillC: Number.isFinite(worst.effective_wind_chill_c) ? worst.effective_wind_chill_c : null,
        confidence: Number.isFinite(worst.confidence) ? worst.confidence : null,
        forecastTime: worst.forecast_time ?? null,
      }
    })
    .catch(() => null)
    .then((result) => {
      if (!result) cache.delete(key)
      return result
    })

  cache.set(key, request)
  return request
}
