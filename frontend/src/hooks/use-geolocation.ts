import { useEffect, useState } from "react"

export type GeoPoint = {
  lat: number
  lon: number
  accuracyM: number
  at: number
}

export function useGeolocation(active: boolean): {
  position: GeoPoint | null
  error: string | null
  supported: boolean
  request: () => void
} {
  const [position, setPosition] = useState<GeoPoint | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [requested, setRequested] = useState(false)
  const supported = typeof navigator !== "undefined" && "geolocation" in navigator

  useEffect(() => {
    if (!active || !requested || !supported) return
    let watchId: number | null = null
    watchId = navigator.geolocation.watchPosition(
      (value) => {
        setPosition({
          lat: value.coords.latitude,
          lon: value.coords.longitude,
          accuracyM: value.coords.accuracy,
          at: value.timestamp,
        })
        setError(null)
      },
      (failure) => {
        setError(
          failure.code === failure.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Mode pendakian tetap dapat dipakai tanpa GPS."
            : failure.code === failure.POSITION_UNAVAILABLE
              ? "Lokasi tidak tersedia. Cari area terbuka atau periksa pengaturan perangkat."
              : "GPS melewati batas waktu. Posisi terakhir tetap ditampilkan.",
        )
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 },
    )
    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId)
    }
  }, [active, requested, supported])

  return { position, error, supported, request: () => setRequested(true) }
}
