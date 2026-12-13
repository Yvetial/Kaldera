import { useApi } from "@/hooks/use-api"
import { loadHazards } from "@/services/hazards"

/** Ringkasan geohazard MAGMA (statistik + rekomendasi teknis) untuk panel Aktivitas MAGMA. */
export function useMagmaActivity() {
  const state = useApi("hazards:digest", (signal) => loadHazards({ limit: 6, signal }))
  return { digest: state.data, loading: state.loading, error: state.error, reload: state.reload }
}
