/**
 * Store notifikasi ringkas (toast), dipisah dari komponen agar modul tampilan
 * hanya mengekspor komponen (aturan fast refresh) dan store bisa dipakai modul
 * mana pun, termasuk pemantau kebencanaan.
 */
import { useSyncExternalStore } from "react"

export type ToastTone = "info" | "success" | "warning" | "danger"

export type ToastInput = {
  tone: ToastTone
  title: string
  description?: string
  /** Kunci penggabung: notifikasi dengan kunci sama tidak ditumpuk ulang. */
  key?: string
  /** Tautan internal, mis. halaman gunung terkait. */
  action?: { label: string; href: string }
  /** Baris kecil di bawah deskripsi, mis. "MAGMA/PVMBG · 12 Des 01.22 WIB". */
  meta?: string
  timeoutMs?: number
}

export type ToastItem = ToastInput & { id: number; identity: string; timeoutMs: number }

const MAX_VISIBLE = 3
const DEFAULT_TIMEOUT = 9000

let sequence = 0
let items: ToastItem[] = []
const timers = new Map<number, number>()
const pausedAt = new Map<number, number>()
const listeners = new Set<() => void>()

function snapshot() {
  return items
}

function publish() {
  for (const listener of listeners) listener()
}

function arm(id: number, delay: number) {
  timers.set(id, window.setTimeout(() => dismissToast(id), delay))
}

export function dismissToast(id: number) {
  clearTimeout(timers.get(id))
  timers.delete(id)
  pausedAt.delete(id)
  items = items.filter((item) => item.id !== id)
  publish()
}

export function pushToast(input: ToastInput): number {
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT
  const identity = input.key ?? `${input.tone}|${input.title}|${input.description ?? ""}`

  // Notifikasi berulang (mis. izin lokasi ditolak berkali-kali) memperbarui
  // kartu yang sama, mengulang hitung mundur, dan naik ke posisi terbaru —
  // jadi kartu depan di tumpukan selalu yang paling akhir muncul.
  const existing = items.find((entry) => entry.identity === identity)
  if (existing) {
    clearTimeout(timers.get(existing.id))
    pausedAt.delete(existing.id)
    const refreshed: ToastItem = { ...existing, ...input, timeoutMs }
    items = [...items.filter((entry) => entry.id !== existing.id), refreshed].slice(-MAX_VISIBLE)
    arm(existing.id, timeoutMs)
    publish()
    return existing.id
  }

  const id = (sequence += 1)
  const item: ToastItem = { ...input, id, identity, timeoutMs }
  const next = [...items, item]
  for (const dropped of next.slice(0, -MAX_VISIBLE)) {
    clearTimeout(timers.get(dropped.id))
    timers.delete(dropped.id)
  }
  items = next.slice(-MAX_VISIBLE)
  arm(id, item.timeoutMs)
  publish()
  return id
}

/** Menahan hitung mundur selama kursor/fokus berada di atas notifikasi. */
export function holdToast(id: number, hold: boolean) {
  const item = items.find((entry) => entry.id === id)
  if (!item) return
  if (hold) {
    clearTimeout(timers.get(id))
    timers.delete(id)
    pausedAt.set(id, Date.now())
    return
  }
  const since = pausedAt.get(id)
  pausedAt.delete(id)
  if (since === undefined) return
  arm(id, Math.max(2500, item.timeoutMs - (Date.now() - since)))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Urutan tumpukan saat ini (paling lama → paling baru). */
export function activeToasts(): ToastItem[] {
  return items
}

/** Daftar notifikasi aktif; dipakai komponen `Toaster`. */
export function useToasts() {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

export const toast = {
  info: (input: Omit<ToastInput, "tone">) => pushToast({ ...input, tone: "info" }),
  success: (input: Omit<ToastInput, "tone">) => pushToast({ ...input, tone: "success" }),
  warning: (input: Omit<ToastInput, "tone">) => pushToast({ ...input, tone: "warning" }),
  danger: (input: Omit<ToastInput, "tone">) => pushToast({ ...input, tone: "danger" }),
  dismiss: dismissToast,
}