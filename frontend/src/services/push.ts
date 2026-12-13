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
    const current = await navigator.serviceWorker.getRegistration()
    if (current?.active) return current
    // `ready` tidak pernah selesai bila pendaftaran SW gagal (mode privat,
    // kebijakan perangkat). Batasi tunggu agar UI tidak menggantung.
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4000)),
    ])
  } catch {
    return null
  }
}

/** Kunci VAPID bisa berganti setelah deploy; langganan lama harus diganti. */
function sameKey(left: ArrayBuffer | null | undefined, right: Uint8Array<ArrayBuffer>): boolean {
  if (!left) return false
  const bytes = new Uint8Array(left)
  if (bytes.length !== right.length) return false
  return bytes.every((value, index) => value === right[index])
}

export async function subscribePush(
  config: PushConfig,
  position: { lat: number; lon: number } | null,
): Promise<ZoneStatus | null> {
  if (!config.enabled || !config.public_key) throw new Error("Notifikasi belum tersedia.")
  const reg = await registration()
  if (!reg) throw new Error("Notifikasi belum siap. Coba lagi.")

  const key = base64ToBytes(config.public_key)
  const existing = await reg.pushManager.getSubscription()
  if (existing && !sameKey(existing.options?.applicationServerKey, key)) {
    await existing.unsubscribe().catch(() => undefined)
  }
  const sub =
    (existing && sameKey(existing.options?.applicationServerKey, key) ? existing : null) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))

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