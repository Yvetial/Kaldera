import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { toast } from "@/lib/toast-store"
import { addNotification, saveZone } from "@/lib/notification-center"
import {
  currentPosition,
  loadPushConfig,
  pushEndpoint,
  subscribePush,
  unsubscribePush,
  updatePushPosition,
} from "@/services/push"
import { loadHazardLayer } from "@/services/geo"
import {
  buildPositionAlerts,
  freshAlerts,
  mergeSeen,
  type PositionAlert,
  type SeenMap,
} from "@/lib/hazard-alerts"

/**
 * Peringatan berbasis posisi: memantau gempa MAGMA dan status gunung di sekitar
 * posisi pengguna, lalu memberi tahu lewat toast (dan notifikasi sistem bila
 * tab sedang di latar belakang). Nonaktif secara bawaan; pengguna harus
 * menyalakannya karena butuh izin lokasi.
 */

const ENABLED_KEY = "kaldera.hazard-watch.v1"
const SEEN_KEY = "kaldera.hazard-seen.v1"
const POLL_MS = 5 * 60 * 1000
const DEBOUNCE_MS = 60_000

export type WatchStatus = {
  enabled: boolean
  supported: boolean
  error: string | null
  notifications: "default" | "granted" | "denied" | "unsupported"
}

let status: WatchStatus = { enabled: false, supported: true, error: null, notifications: "default" }
const listeners = new Set<() => void>()

function publish(patch: Partial<WatchStatus>) {
  status = { ...status, ...patch }
  for (const listener of listeners) listener()
}

function readEnabled(): boolean {
  try {
    return window.localStorage.getItem(ENABLED_KEY) === "1"
  } catch {
    return false
  }
}

function readSeen(): SeenMap {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY)
    const parsed = raw ? (JSON.parse(raw) as SeenMap) : {}
    return parsed && typeof parsed === "object" ? parsed : {}
  } catch {
    return {}
  }
}

function writeSeen(seen: SeenMap) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen))
  } catch {
    // Penyimpanan penuh/diblokir: notifikasi tetap jalan, hanya dedupe hilang.
  }
}

function notificationState(): WatchStatus["notifications"] {
  if (typeof Notification === "undefined") return "unsupported"
  return Notification.permission
}

/** Kirim ke toast; bila tab tidak terlihat, sekalian ke notifikasi sistem. */
function deliver(alert: PositionAlert, Notifier: typeof Notification | null) {
  const body = `${alert.description}\n${alert.meta}`
  // Simpan ke pusat notifikasi agar bisa dibaca ulang dari lonceng.
  addNotification({
    key: alert.key,
    tone: alert.tone,
    title: alert.title,
    body: alert.description,
    meta: alert.meta,
    href: alert.href,
  })
  toast[alert.tone]({
    title: alert.title,
    description: alert.description,
    meta: alert.meta,
    action: alert.href ? { label: "Lihat detail", href: alert.href } : undefined,
    timeoutMs: alert.tone === "danger" ? 14000 : 10000,
  })
  if (Notifier && document.visibilityState === "hidden") {
    try {
      new Notifier(titleWithSource(alert), { body, tag: alert.key })
    } catch {
      // Izin dicabut di tengah sesi: biarkan toast yang tampil.
    }
  }
}

function titleWithSource(alert: PositionAlert): string {
  return `KALDERA · ${alert.title}`
}

function watchPushError(message: string) {
  publish({ error: message })
}

/**
 * Pastikan perangkat punya langganan Web Push. Dipanggil saat pemantauan
 * dinyalakan dan saat posisi diperbarui; kegagalan tidak mematikan pemantauan
 * di tab ini.
 */
export async function syncPushSubscription(
  position?: { lat: number; lon: number } | null,
): Promise<boolean> {
  try {
    const config = await loadPushConfig()
    if (!config.enabled) {
      watchPushError("Notifikasi belum tersedia.")
      return false
    }
    const point = position ?? (await currentPosition().catch(() => null))
    const zone = await subscribePush(config, point)
    saveZone(zone)
    publish({ error: null })
    return true
  } catch (error) {
    watchPushError(error instanceof Error ? error.message : "Langganan notifikasi gagal.")
    return false
  }
}

export function enableHazardWatch(): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(ENABLED_KEY, "1")
  } catch {
    // abaikan; status di memori tetap berubah
  }
  publish({ enabled: true, error: null })
  // Izin harus selesai dulu: `pushManager.subscribe` gagal bila diminta sebelum
  // pengguna menjawab, dan langganan latar belakang tidak akan pernah aktif.
  const ask = async () => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        const permission = await Notification.requestPermission()
        publish({ notifications: permission })
      } catch {
        publish({ notifications: notificationState() })
      }
    }
    await syncPushSubscription()
  }
  void ask()
  toast.info({
    key: "hazard-watch-enabled",
    title: "Peringatan posisi aktif",
    description:
      "Anda akan diberi tahu, termasuk saat aplikasi tertutup, bila ada gempa magnitudo 4,5 atau lebih dalam 100 km/24 jam, status gunung naik, atau lokasi Anda masuk jangkauan pemberitahuan.",
    meta: "Gempa: BMKG via MAGMA · status: MAGMA/PVMBG",
  })
}

export function disableHazardWatch(): void {
  try {
    window.localStorage.setItem(ENABLED_KEY, "0")
  } catch {
    // abaikan; status di memori tetap berubah
  }
  publish({ enabled: false, error: null })
  void unsubscribePush()
}

export function useHazardWatchStatus(): WatchStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    () => status,
    () => status,
  )
}

/** Pesan lokasi sekali pakai; toast yang sama tidak diulang dalam 5 menit. */
let lastLocationError = { message: "", at: 0 }

function reportLocationError(message: string) {
  const now = Date.now()
  if (message === lastLocationError.message && now - lastLocationError.at < 5 * 60 * 1000) return
  lastLocationError = { message, at: now }
  toast.warning({
    key: `hazard-watch-location:${message}`,
    title: "Lokasi belum terbaca",
    description: message,
    meta: "Aktifkan izin lokasi untuk peringatan radius.",
    timeoutMs: 12000,
  })
}

function locationMessage(failure: GeolocationPositionError): string {
  if (failure.code === failure.PERMISSION_DENIED) {
    return "Izin lokasi ditolak. Aktifkan lewat pengaturan peramban."
  }
  if (failure.code === failure.POSITION_UNAVAILABLE) {
    return "Lokasi tidak tersedia. Coba di area terbuka."
  }
  return "Lokasi belum terbaca. Peringatan akan dicoba lagi otomatis."
}

/**
 * Posisi untuk peringatan radius cukup kasar (radius 100 km), jadi permintaan
 * dibuat hemat daya: akurasi rendah dan boleh memakai posisi 2 menit terakhir.
 * Mode pendakian tetap memakai GPS presisi tinggi lewat hook terpisah.
 */
function useCoarsePosition(enabled: boolean) {
  const [position, setPosition] = useState<{ lat: number; lon: number } | null>(null)
  useEffect(() => {
    if (!enabled || !("geolocation" in navigator)) return
    let cancelled = false
    let gotFix = false
    let pendingFailure: GeolocationPositionError | null = null
    let notifyTimer = 0
    const options: PositionOptions = { enableHighAccuracy: false, maximumAge: 120_000, timeout: 30_000 }

    const onOk = (value: GeolocationPosition) => {
      if (cancelled) return
      gotFix = true
      window.clearTimeout(notifyTimer)
      pendingFailure = null
      setPosition({ lat: value.coords.latitude, lon: value.coords.longitude })
      lastLocationError = { message: "", at: 0 }
      publish({ error: null })
    }
    // watchPosition lazim mengirim galat sesaat sebelum fix pertama (mis.
    // "lokasi tidak diketahui" pada perangkat tanpa GPS), jadi galat baru
    // dilaporkan bila 20 detik berlalu tanpa satu pun posisi.
    const onError = (failure: GeolocationPositionError) => {
      if (cancelled) return
      const message = locationMessage(failure)
      if (failure.code === failure.PERMISSION_DENIED) {
        publish({ error: message })
        reportLocationError(message)
        return
      }
      if (gotFix) return
      pendingFailure = failure
      if (notifyTimer) return
      notifyTimer = window.setTimeout(() => {
        if (cancelled || gotFix) return
        const late = pendingFailure ? locationMessage(pendingFailure) : message
        publish({ error: late })
        reportLocationError(late)
      }, 20_000)
    }

    const watchId = navigator.geolocation.watchPosition(onOk, onError, options)
    // Cadangan bila watchPosition tidak memberi hasil (umum pada perangkat tanpa GPS).
    const starter = window.setTimeout(() => {
      if (!cancelled) navigator.geolocation.getCurrentPosition(onOk, onError, options)
    }, 4000)
    return () => {
      cancelled = true
      window.clearTimeout(starter)
      window.clearTimeout(notifyTimer)
      navigator.geolocation.clearWatch(watchId)
    }
  }, [enabled])
  // Saat dimatikan, posisi terakhir diabaikan tanpa perlu setState di effect.
  return enabled ? position : null
}

/** Dipasang sekali di AppShell; menjalankan pemantauan selama aplikasi terbuka. */
export function useHazardWatch(): void {
  const enabled = useHazardWatchStatus().enabled
  const position = useCoarsePosition(enabled)
  const lastRun = useRef(0)
  const inFlight = useRef(false)

  useEffect(() => {
    publish({ supported: "geolocation" in navigator, notifications: notificationState() })
  }, [enabled])

  useEffect(() => {
    if (!enabled || !position) return

    let cancelled = false
    const run = async () => {
      if (inFlight.current) return
      const now = Date.now()
      if (now - lastRun.current < DEBOUNCE_MS) return
      lastRun.current = now
      inFlight.current = true
      try {
        const layer = await loadHazardLayer(["quake", "volcano"], { limit: 400 })
        if (cancelled) return
        const alerts = buildPositionAlerts({ lat: position.lat, lon: position.lon }, layer.features, now)
        const seen = readSeen()
        const fresh = freshAlerts(alerts, seen, now)
        if (fresh.length) {
          writeSeen(mergeSeen(seen, fresh, now))
          const notification = typeof Notification !== "undefined" ? Notification : null
          for (const alert of fresh) deliver(alert, notification)
        }
        // Segarkan posisi di server agar push latar belakang tetap relevan.
        const endpoint = await pushEndpoint().catch(() => null)
        if (endpoint) {
          // Bulatkan sebelum dikirim: server hanya perlu akurasi ~1 km.
          const coarse = {
            lat: Math.round(position.lat * 100) / 100,
            lon: Math.round(position.lon * 100) / 100,
          }
          const zone = await updatePushPosition(endpoint, coarse).catch(
            () => null,
          )
          if (zone) saveZone(zone)
        }
      } catch {
        // Jaringan buruk: coba lagi pada putaran berikutnya tanpa mengganggu UI.
      } finally {
        inFlight.current = false
      }
    }

    void run()
    const timer = window.setInterval(run, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === "visible") void run()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [enabled, position?.lat, position?.lon]) // eslint-disable-line react-hooks/exhaustive-deps
}

// Status awal dibaca sekali saat modul dimuat supaya sakelar langsung benar
// tanpa kedipan nonaktif pada kunjungan berikutnya.
if (typeof window !== "undefined") {
  status = {
    enabled: readEnabled(),
    supported: "geolocation" in navigator,
    error: null,
    notifications: notificationState(),
  }
}