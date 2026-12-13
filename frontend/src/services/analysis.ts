import { apiFetch } from "./api"
import type { VolcanoAnalysis } from "@/types/api"

const cache = new Map<string, { at: number; promise: Promise<VolcanoAnalysis> }>()
const TTL_MS = 120_000

/**
 * Analisis realtime per gunung (cuaca puncak + model hipotermia + data MAGMA
 * terbaru). Tersedia untuk semua gunung, bukan hanya yang punya jalur.
 *
 * Cache di sisi klien sengaja TIDAK memakai signal pemanggil: satu request
 * dibagi antar-hover, dan `abort` hanya berarti "abaikan hasilnya" di pemanggil.
 */
export function loadVolcanoAnalysis(
  code: string,
  { hours = 6 }: { hours?: number; signal?: AbortSignal } = {},
): Promise<VolcanoAnalysis> {
  const key = `${code}:${hours}`
  const cached = cache.get(key)
  if (cached && Date.now() - cached.at < TTL_MS) return cached.promise
  const promise = apiFetch<{ data: VolcanoAnalysis }>(
    `/api/volcanoes/${encodeURIComponent(code)}/analysis?hours=${hours}`,
    { timeoutMs: 30000 },
  ).then((payload) => payload.data)
  promise.catch(() => cache.delete(key))
  cache.set(key, { at: Date.now(), promise })
  return promise
}