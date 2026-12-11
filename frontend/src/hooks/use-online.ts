import { useEffect, useState } from "react"

/** Status koneksi + waktu berubah, dipakai banner offline dan antrean event. */
export function useOnlineStatus(): { online: boolean; since: number } {
  const [online, setOnline] = useState(() => navigator.onLine)
  const [since, setSince] = useState(() => Date.now())

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true)
      setSince(Date.now())
    }
    const handleOffline = () => {
      setOnline(false)
      setSince(Date.now())
    }
    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)
    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [])

  return { online, since }
}
