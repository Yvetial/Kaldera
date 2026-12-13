import Dexie, { type EntityTable } from "dexie"
import type {
  Conditions,
  HikeRecordInput,
  OfflineBundle,
  TrailDetail,
  VolcanoSummary,
} from "@/types/api"

export type StoredPackage = {
  key: string
  mountain: string
  magma_code: string
  version: string
  downloaded_at: string
  size_bytes: number
  bundle: OfflineBundle
  volcano: VolcanoSummary
  trails: TrailDetail[]
  trail_conditions: Conditions[]
  /** URL tile yang sudah masuk cache browser (peta tetap tampil offline). */
  tile_urls: string[]
}

export type QueuedEvent = {
  id?: number
  kind: "checkin" | "sos" | "close"
  plan_token: string
  client_event_id: string
  created_at: string
  payload: Record<string, unknown>
  attempts: number
  last_error: string | null
}

/** Unggahan riwayat pendakian yang menunggu akun/jaringan. */
export type QueuedHikeUpload = {
  id?: number
  client_record_id: string
  created_at: string
  attempts: number
  last_error: string | null
  payload: HikeRecordInput
}

const db = new Dexie("kaldera-offline") as Dexie & {
  packages: EntityTable<StoredPackage, "key">
  events: EntityTable<QueuedEvent, "id">
  hikeUploads: EntityTable<QueuedHikeUpload, "id">
}

db.version(1).stores({
  packages: "key, mountain, magma_code, downloaded_at",
  events: "++id, plan_token, kind, client_event_id, created_at",
})

db.version(2).stores({
  hikeUploads: "++id, &client_record_id, created_at",
})

export async function listStoredPackages(): Promise<StoredPackage[]> {
  return db.packages.orderBy("downloaded_at").reverse().toArray()
}

export async function getStoredPackage(key: string): Promise<StoredPackage | undefined> {
  return db.packages.get(key)
}

export async function findStoredPackageForTrail(trailId: number): Promise<StoredPackage | null> {
  const packages = await db.packages.toArray()
  return packages.find((record) => record.trails.some((trail) => trail.id === trailId)) ?? null
}

export async function saveStoredPackage(record: StoredPackage): Promise<void> {
  await db.packages.put(record)
}

export async function deleteStoredPackage(key: string): Promise<number> {
  const record = await db.packages.get(key)
  await db.packages.delete(key)
  const urls = record?.tile_urls ?? []
  if (!urls.length || typeof caches === "undefined") return 0
  // Buang tile paket ini dari semua cache agar kuota kembali terpakai.
  let removed = 0
  for (const name of await caches.keys()) {
    const cache = await caches.open(name)
    for (const url of urls) {
      if (await cache.delete(url)) removed += 1
    }
  }
  return removed
}

export async function queueEvent(event: Omit<QueuedEvent, "id" | "attempts" | "last_error">): Promise<number> {
  const existing = await db.events
    .where("client_event_id")
    .equals(event.client_event_id)
    .first()
  if (existing?.id) return existing.id
  const id = await db.events.add({ ...event, attempts: 0, last_error: null })
  return Number(id)
}

export async function pendingEvents(planToken?: string): Promise<QueuedEvent[]> {
  if (planToken) {
    return db.events.where("plan_token").equals(planToken).sortBy("created_at")
  }
  return db.events.orderBy("created_at").toArray()
}

export async function pendingEventCount(planToken?: string): Promise<number> {
  if (planToken) return db.events.where("plan_token").equals(planToken).count()
  return db.events.count()
}

export async function failEvent(id: number, message: string): Promise<void> {
  const event = await db.events.get(id)
  if (!event) return
  await db.events.update(id, { attempts: event.attempts + 1, last_error: message })
}

export async function removeEvent(id: number): Promise<void> {
  await db.events.delete(id)
}

export async function clearEvents(): Promise<void> {
  await db.events.clear()
}

export async function lastSyncedAt(): Promise<string | null> {
  const latest = await db.packages.orderBy("downloaded_at").last()
  return latest?.downloaded_at ?? null
}

export { db }

export async function queueHikeUpload(payload: HikeRecordInput): Promise<void> {
  const existing = await db.hikeUploads
    .where("client_record_id")
    .equals(payload.client_record_id)
    .first()
  if (existing?.id) {
    await db.hikeUploads.update(existing.id, { payload })
    return
  }
  await db.hikeUploads.add({
    client_record_id: payload.client_record_id,
    created_at: new Date().toISOString(),
    attempts: 0,
    last_error: null,
    payload,
  })
}

export async function pendingHikeUploads(): Promise<QueuedHikeUpload[]> {
  return db.hikeUploads.orderBy("created_at").toArray()
}

export async function failHikeUpload(id: number, message: string): Promise<void> {
  const item = await db.hikeUploads.get(id)
  if (!item) return
  await db.hikeUploads.update(id, { attempts: item.attempts + 1, last_error: message })
}

export async function removeHikeUpload(id: number): Promise<void> {
  await db.hikeUploads.delete(id)
}
