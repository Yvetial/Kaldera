/** Klien langganan Web Push. Tidak butuh akun; satu perangkat satu langganan. */

import { apiFetch } from "./api"

export type PushConfig = {
  enabled: boolean
  public_key: string | null
  digest_hours: number
  disclaimer: string
}

export type ZoneStatus = {
  zone: { state: "inside" | "outside"; text: string; disclaimer: string }
  alerts: { key: string; tone: string; title: string }[]
  source: string
  source_time: string | null
  fetched_at: string | null
  stale: boolean
  disclaimer: string
}

export function loadPushConfig(signal?: AbortSignal): Promise<PushConfig> {
  return apiFetch<{ data: PushConfig }>("/api/push/config", { signal }).then((payload) => payload.data)
}
function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")
  const raw = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index)
  return bytes
}

/** Posisi dibulatkan ~1 km: cukup untuk menilai jangkauan, minim data pribadi. */
export function coarsePosition(position: GeolocationPosition): { lat: number; lon: number } {
  return {
    lat: Math.round(position.coords.latitude * 100) / 100,
    lon: Math.round(position.coords.longitude * 100) / 100,
  }
}

export function currentPosition(): Promise<{ lat: number; lon: number }> {
  const { promise, resolve, reject } = Promise.withResolvers<{ lat: number; lon: number }>()
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    reject(new Error("Perangkat tidak mendukung lokasi."))
    return promise
  }
  navigator.geolocation.getCurrentPosition(
    (position) => resolve(coarsePosition(position)),
    () => reject(new Error("Izin lokasi ditolak.")),
    { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60 * 1000 },
  )
  return promise
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null
  try {
    return await navigator.serviceWorker.ready
  } catch {
    return null
  }
}

export async function subscribePush(
  config: PushConfig,
  position: { lat: number; lon: number } | null,
): Promise<ZoneStatus | null> {
  if (!config.enabled || !config.public_key) throw new Error("Notifikasi belum tersedia.")
  const reg = await registration()
  if (!reg) throw new Error("Notifikasi belum siap. Coba lagi.")

  const existing = await reg.pushManager.getSubscription()
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64ToBytes(config.public_key),
    }))

  const payload = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } }
  if (!payload.endpoint || !payload.keys?.p256dh || !payload.keys.auth) {
    throw new Error("Pendaftaran notifikasi tidak lengkap.")
  }

  const result = await apiFetch<{ data: { zone: ZoneStatus | null } }>("/api/push/subscribe", {
    method: "POST",
    body: { endpoint: payload.endpoint, keys: payload.keys, position },
  })
  return result.data.zone
}

export async function updatePushPosition(
  endpoint: string,
  position: { lat: number; lon: number },
): Promise<ZoneStatus | null> {
  const result = await apiFetch<{ data: { zone: ZoneStatus | null } }>("/api/push/position", {
    method: "POST",
    body: { endpoint, lat: position.lat, lon: position.lon },
  })
  return result.data.zone
}

export async function unsubscribePush(): Promise<void> {
  const reg = await registration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  const endpoint = sub.endpoint
  await sub.unsubscribe().catch(() => undefined)
  await apiFetch("/api/push/subscribe", { method: "DELETE", body: { endpoint } }).catch(() => undefined)
}

export async function pushEndpoint(): Promise<string | null> {
  const reg = await registration()
  const sub = await reg?.pushManager.getSubscription()
  return sub?.endpoint ?? null
}