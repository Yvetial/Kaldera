import { useEffect, useState } from "react"
import { loadHazardLayer } from "@/services/geo"
import type { HazardFeature } from "@/types/api"

let cached: HazardFeature[] | null = null
let inflight: Promise<HazardFeature[]> | null = null

async function fetchOnce(): Promise<HazardFeature[]> {
  if (cached) return cached
  if (!inflight) {
    inflight = loadHazardLayer(["quake", "ground"], { limit: 300 })
      .then((payload) => {
        cached = payload.features
        return cached
      })
      .finally(() => {
        inflight = null
      })
  }
  return inflight
}

/**
 * Lapisan MAGMA (gempa & gerakan tanah) untuk peta mana pun.
 *
 * Data diambil sekali per sesi lalu dibagi ke semua peta: mengaktifkan lapisan
 * di beberapa peta tidak menambah permintaan ke backend.
 */
export function useMagmaLayer(enabled: boolean): {
  features: HazardFeature[]
  loading: boolean
  error: string | null
} {
  const [features, setFeatures] = useState<HazardFeature[]>(cached ?? [])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || cached) {
      if (cached) setFeatures(cached)
      return
    }
    let alive = true
    setLoading(true)
    fetchOnce()
      .then((list) => {
        if (alive) setFeatures(list)
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : "Lapisan MAGMA gagal dimuat.")
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [enabled])

  return { features, loading, error }
}
