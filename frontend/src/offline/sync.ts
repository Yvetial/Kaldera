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
import type { HikeRecordInput } from "@/types/api"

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

/** Kirim antrean berurutan. Event yang gagal tetap tersimpan agar bisa dicoba lagi. */
export async function syncPendingEvents(planToken?: string): Promise<SyncResult> {
  const events = await pendingEvents(planToken)
  let sent = 0
  let failed = 0
  for (const event of events) {
    if (!event.id) continue
    try {
      await deliver(event)
      await removeEvent(event.id)
      sent += 1
    } catch (error) {
      await failEvent(event.id, error instanceof Error ? error.message : "Gagal mengirim")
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
      sent += 1
    } catch (error) {
      await failHikeUpload(item.id, error instanceof Error ? error.message : "Gagal mengunggah")
    }
  }
  return { sent, pending: items.length - sent }
}
