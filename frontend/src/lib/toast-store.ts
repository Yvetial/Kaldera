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
  /** Tautan internal, mis. halaman gunung terkait. */
  action?: { label: string; href: string }
  /** Baris kecil di bawah deskripsi, mis. "MAGMA/PVMBG · 12 Des 01.22 WIB". */
  meta?: string
  timeoutMs?: number
}

export type ToastItem = ToastInput & { id: number; timeoutMs: number }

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
  const id = (sequence += 1)
  const item: ToastItem = { ...input, id, timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT }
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