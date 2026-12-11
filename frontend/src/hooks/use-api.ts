import { useCallback, useEffect, useRef, useState } from "react"
import { ApiError } from "@/services/api"

export type AsyncState<T> = {
  data: T | null
  error: ApiError | Error | null
  loading: boolean
  reload: () => void
  lastUpdated: number | null
}

/** Memuat data dengan AbortController. `key` mengubah query, bukan identitas fungsi.
 *  Loader disimpan di ref agar pemanggil tidak wajib memoisasi setiap render.
 */
export function useApi<T>(key: string, loader: (signal: AbortSignal) => Promise<T>): AsyncState<T> {
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<Omit<AsyncState<T>, "reload" | "lastUpdated">>({
    data: null,
    error: null,
    loading: true,
  })
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setState((current) => ({ data: current.data, error: null, loading: true }))
    loaderRef
      .current(controller.signal)
      .then((data) => {
        if (!active) return
        setState({ data, error: null, loading: false })
        setLastUpdated(Date.now())
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) return
        setState({ data: null, error: error instanceof Error ? error : new Error(String(error)), loading: false })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [key, version])

  const reload = useCallback(() => setVersion((value) => value + 1), [])
  return { ...state, reload, lastUpdated }
}
