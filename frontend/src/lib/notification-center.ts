/**
 * Pusat notifikasi di aplikasi: daftar ringkas peringatan dengan status
 * dibaca/belum. Dipisah dari toast (yang sementara) agar pengguna bisa
 * menengok kembali peringatan terakhir dari lonceng.
 */
import { useSyncExternalStore } from "react"

export type NotificationTone = "info" | "success" | "warning" | "danger"

export type AppNotification = {
  /** Kunci stabil peristiwa; notifikasi dengan kunci sama tidak diduplikasi. */
  key: string
  tone: NotificationTone
  title: string
  body?: string
  meta?: string
  href?: string
  at: number
  read: boolean
}

const STORAGE_KEY = "kaldera.notifications.v1"
const DIGEST_KEY = "kaldera.zone.v1"
const MAX_ITEMS = 40

let items: AppNotification[] = []
let loaded = false
const listeners = new Set<() => void>()

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    /* mode privat: daftar tetap hidup di memori sesi ini */
  }
}

function publish() {
  for (const listener of listeners) listener()
}

function load(): AppNotification[] {
  if (loaded || typeof window === "undefined") return items
  loaded = true
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return items
    const parsed = JSON.parse(raw) as AppNotification[]
    if (Array.isArray(parsed)) {
      items = parsed
        .filter((item) => typeof item?.key === "string" && typeof item?.title === "string")
        .slice(-MAX_ITEMS)
    }
  } catch {
    items = []
  }
  return items
}

function snapshot(): AppNotification[] {
  return load()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Tambah notifikasi; kunci yang sama diperbarui, bukan diduplikasi.
 *
 * Kembalikan `true` bila ini peristiwa baru — dipakai agar push yang sama tidak
 * memunculkan toast dua kali.
 */
export function addNotification(
  input: Omit<AppNotification, "at" | "read"> & { at?: number },
): boolean {
  const current = load()
  const existing = current.find((item) => item.key === input.key)
  // Peristiwa yang sama (mis. daftar CAP yang dipungut ulang tiap 10 menit)
  // tidak boleh mengembalikan status "belum dibaca" yang sudah dibaca.
  const next: AppNotification = {
    key: input.key,
    tone: input.tone,
    title: input.title,
    body: input.body,
    meta: input.meta,
    href: input.href,
    at: input.at ?? existing?.at ?? Date.now(),
    read: existing?.read ?? false,
  }
  const isNew = existing === undefined
  items = [next, ...current.filter((item) => item.key !== next.key)].slice(0, MAX_ITEMS)
  persist()
  publish()
  return isNew
}

export function markRead(key: string): void {
  items = load().map((item) => (item.key === key ? { ...item, read: true } : item))
  persist()
  publish()
}

export function markAllRead(): void {
  items = load().map((item) => (item.read ? item : { ...item, read: true }))
  persist()
  publish()
}

export function clearNotifications(): void {
  items = []
  persist()
  publish()
}

export function useNotifications(): AppNotification[] {
  return useSyncExternalStore(subscribe, snapshot, () => [])
}

export function unreadCount(list: AppNotification[]): number {
  return list.reduce((total, item) => (item.read ? total : total + 1), 0)
}

/* ---------- Status jangkauan pemberitahuan (bukan radius aman) ---------- */

export type ZoneReport = {
  state: "inside" | "outside"
  text: string
  disclaimer: string
  source: string
  source_time: string | null
  stale: boolean
  evaluated_at: number
}

let zone: ZoneReport | null = null
let zoneLoaded = false

function loadZone(): ZoneReport | null {
  if (zoneLoaded || typeof window === "undefined") return zone
  zoneLoaded = true
  try {
    const raw = localStorage.getItem(DIGEST_KEY)
    if (!raw) return zone
    const parsed = JSON.parse(raw) as ZoneReport
    zone = typeof parsed?.text === "string" ? parsed : null
  } catch {
    zone = null
  }
  return zone
}

export function saveZone(
  report:
    | {
        zone: { state: string; text: string; disclaimer: string }
        source?: string
        source_time?: string | null
        stale?: boolean
      }
    | null
    | undefined,
): void {
  if (!report?.zone) return
  zone = {
    state: report.zone.state === "inside" ? "inside" : "outside",
    text: report.zone.text,
    disclaimer: report.zone.disclaimer,
    source: report.source ?? "MAGMA/PVMBG",
    source_time: report.source_time ?? null,
    stale: report.stale === true,
    evaluated_at: Date.now(),
  }
  zoneLoaded = true
  try {
    localStorage.setItem(DIGEST_KEY, JSON.stringify(zone))
  } catch {
    /* abaikan */
  }
  publish()
}

export function readZone(): ZoneReport | null {
  return loadZone()
}

export function useZoneReport(): ZoneReport | null {
  return useSyncExternalStore(subscribe, loadZone, () => null)
}