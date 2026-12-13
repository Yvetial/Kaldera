import { ApiError } from "@/services/api"
import { checkIn, closePlan, sendSos } from "@/services/plans"
import { isSignedIn, uploadHike } from "@/services/account"
import {
  queueEvent,
  pendingEvents,
  failEvent,
  removeEvent,
  pendingEventCount,
  queueHikeUpload,
  pendingHikeUploads,
  failHikeUpload,
  removeHikeUpload,
  type QueuedEvent,
} from "./db"
import { hikeRecordId, markHikeSynced, readCachedPlan, readCachedTrack } from "@/lib/plan-store"
import type { HikeRecordInput, Plan } from "@/types/api"

export type SyncResult = { sent: number; failed: number; pending: number }

export { pendingEventCount }

async function deliver(event: QueuedEvent): Promise<void> {
  if (event.kind === "checkin") {
    await checkIn(event.plan_token, {
      client_event_id: event.client_event_id,
      checked_at: String(event.payload.checked_at ?? event.created_at),
      latitude: typeof event.payload.latitude === "number" ? event.payload.latitude : null,
      longitude: typeof event.payload.longitude === "number" ? event.payload.longitude : null,
      kind: "offline-queue",
    })
    return
  }
  if (event.kind === "sos") {
    await sendSos(event.plan_token, {
      client_event_id: event.client_event_id,
      latitude: typeof event.payload.latitude === "number" ? event.payload.latitude : null,
      longitude: typeof event.payload.longitude === "number" ? event.payload.longitude : null,
      client_time: String(event.payload.client_time ?? event.created_at),
    })
    return
  }
  await closePlan(event.plan_token)
}

/** Batas percobaan sebelum event ditandai gagal permanen dan dilewati. */
const MAX_ATTEMPTS = 10

/**
 * Kirim antrean berurutan. Kegagalan jaringan disimpan untuk dicoba lagi;
 * galat 4xx (mis. rencana sudah ditutup) bersifat permanen agar antrean tidak
 * berputar selamanya dan menghalangi event berikutnya.
 */
export async function syncPendingEvents(planToken?: string): Promise<SyncResult> {
  const events = await pendingEvents(planToken)
  let sent = 0
  let failed = 0
  for (const event of events) {
    if (!event.id) continue
    if (event.attempts >= MAX_ATTEMPTS) {
      failed += 1
      continue
    }
    try {
      await deliver(event)
      await removeEvent(event.id)
      sent += 1
    } catch (error) {
      const permanent =
        error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 429
      const message = error instanceof Error ? error.message : "Gagal mengirim"
      if (permanent) {
        // Tidak akan pernah berhasil: buang agar antrean tetap maju.
        await removeEvent(event.id)
      } else {
        await failEvent(event.id, message)
      }
      failed += 1
    }
  }
  return { sent, failed, pending: events.length - sent }
}

export async function enqueueCheckin(
  planToken: string,
  payload: { latitude: number | null; longitude: number | null; checked_at: string },
): Promise<void> {
  await queueEvent({
    kind: "checkin",
    plan_token: planToken,
    client_event_id: crypto.randomUUID().replace(/-/g, "").slice(0, 32),
    created_at: new Date().toISOString(),
    payload,
  })
}

export async function enqueueSos(
  planToken: string,
  payload: { latitude: number | null; longitude: number | null; client_time: string },
): Promise<void> {
  await queueEvent({
    kind: "sos",
    plan_token: planToken,
    client_event_id: crypto.randomUUID().replace(/-/g, "").slice(0, 32),
    created_at: new Date().toISOString(),
    payload,
  })
}

export async function enqueueClose(planToken: string): Promise<void> {
  await queueEvent({
    kind: "close",
    plan_token: planToken,
    client_event_id: crypto.randomUUID().replace(/-/g, "").slice(0, 32),
    created_at: new Date().toISOString(),
    payload: {},
  })
}

/**
 * Simpan riwayat pendakian ke akun. Bila sedang offline atau belum masuk,
 * catatan masuk antrean IndexedDB dan dikirim otomatis saat keduanya siap.
 */
export async function saveHikeToAccount(
  payload: HikeRecordInput,
): Promise<"synced" | "queued"> {
  const online = typeof navigator === "undefined" ? true : navigator.onLine
  if (isSignedIn() && online) {
    try {
      await uploadHike(payload)
      return "synced"
    } catch {
      /* jaringan putus di tengah jalan: simpan ke antrean */
    }
  }
  await queueHikeUpload(payload)
  return "queued"
}

export type TrackPoint = { lat: number; lon: number; at: number }

function haversineKm(a: TrackPoint, b: TrackPoint): number {
  const toRad = Math.PI / 180
  const dLat = (b.lat - a.lat) * toRad
  const dLon = (b.lon - a.lon) * toRad
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** Jarak dan durasi dari jejak yang benar-benar direkam perangkat. */
export function trackSummary(track: TrackPoint[], fallbackStart: string | null) {
  let km = 0
  for (let index = 1; index < track.length; index += 1) km += haversineKm(track[index - 1], track[index])
  const startedAt = track.length ? new Date(track[0].at).toISOString() : (fallbackStart ?? new Date().toISOString())
  const endedAt = track.length ? new Date(track[track.length - 1].at).toISOString() : new Date().toISOString()
  const durationMin = Math.max(0, Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60000))
  return { distanceKm: km, startedAt, endedAt, durationMin }
}

/** Payload riwayat dari rencana + jejak tersimpan; `null` bila jejak terlalu pendek. */
export function buildHikePayload(
  token: string,
  plan: Plan | null,
  track: TrackPoint[],
): HikeRecordInput | null {
  if (track.length < 2) return null
  const { distanceKm, startedAt, endedAt, durationMin } = trackSummary(track, plan?.start_at ?? null)
  return {
    client_record_id: hikeRecordId(token),
    plan_token: token,
    trail_id: plan?.trail?.id ?? null,
    mountain_name: null,
    trail_name: plan?.trail?.name ?? null,
    started_at: startedAt,
    ended_at: endedAt,
    track: track.map((point) => ({ lat: point.lat, lon: point.lon, at: point.at })),
    stats: {
      distance_km: Number(distanceKm.toFixed(3)),
      duration_min: durationMin,
      points: track.length,
    },
  }
}

/**
 * Simpan riwayat dari cache perangkat (dipakai saat rencana ditutup dan saat
 * aplikasi kembali online). Idempoten: kunci `client_record_id` tetap sama
 * sehingga unggahan berulang memperbarui catatan yang sama.
 */
export async function archiveCachedHike(
  token: string,
  plan?: Plan | null,
): Promise<"synced" | "queued" | "empty"> {
  const payload = buildHikePayload(token, plan ?? readCachedPlan<Plan>(token), readCachedTrack<TrackPoint>(token))
  if (!payload) return "empty"
  const result = await saveHikeToAccount(payload)
  markHikeSynced(token, result === "synced" ? new Date().toISOString() : null)
  return result
}

/** Kirim antrean unggahan riwayat; item gagal tetap menunggu percobaan berikutnya. */
export async function syncPendingHikes(): Promise<{ sent: number; pending: number }> {
  const items = await pendingHikeUploads()
  if (!isSignedIn() || !items.length) return { sent: 0, pending: items.length }

  let sent = 0
  for (const item of items) {
    if (!item.id) continue
    try {
      await uploadHike(item.payload)
      await removeHikeUpload(item.id)
      if (item.payload.plan_token) markHikeSynced(item.payload.plan_token, new Date().toISOString())
      sent += 1
    } catch (error) {
      await failHikeUpload(item.id, error instanceof Error ? error.message : "Gagal mengunggah")
    }
  }
  return { sent, pending: items.length - sent }
}
