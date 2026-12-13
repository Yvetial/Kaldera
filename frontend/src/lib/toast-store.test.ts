import { beforeEach, describe, expect, it, vi } from "vitest"

// `arm` memakai window.setTimeout; di lingkungan uji cukup tiruan sederhana.
let timers = 0
vi.stubGlobal("window", {
  setTimeout: () => (timers += 1),
  clearTimeout: () => undefined,
})

import { activeToasts, dismissToast, pushToast } from "./toast-store"

beforeEach(() => {
  timers = 0
  // Store hidup di level modul; kosongkan agar tiap test berdiri sendiri.
  for (const item of activeToasts()) dismissToast(item.id)
})

describe("tumpukan toast", () => {
  it("menggabungkan notifikasi yang sama alih-alih menumpuk", () => {
    const first = pushToast({ tone: "warning", title: "Peringatan posisi belum bisa membaca lokasi", description: "Izin ditolak." })
    const second = pushToast({ tone: "warning", title: "Peringatan posisi belum bisa membaca lokasi", description: "Izin ditolak." })
    expect(second).toBe(first)
  })

  it("menaruh notifikasi yang baru diperbarui di depan tumpukan", () => {
    const older = pushToast({ tone: "warning", key: "lokasi", title: "Lokasi belum terbaca" })
    const newer = pushToast({ tone: "info", key: "aktif", title: "Peringatan posisi aktif" })
    expect(activeToasts().at(-1)?.id).toBe(newer)
    // Kartu lama yang diperbarui harus naik ke posisi terbaru (paling depan).
    pushToast({ tone: "warning", key: "lokasi", title: "Lokasi belum terbaca" })
    expect(activeToasts().at(-1)?.id).toBe(older)
    expect(activeToasts()).toHaveLength(2)
  })

  it("memakai key eksplisit dan membedakan isi berbeda", () => {
    const enabled = pushToast({ tone: "info", key: "hazard-watch-enabled", title: "Peringatan posisi aktif" })
    const again = pushToast({ tone: "info", key: "hazard-watch-enabled", title: "Peringatan posisi aktif" })
    expect(again).toBe(enabled)
    const other = pushToast({ tone: "success", title: "Check-in terkirim" })
    expect(other).not.toBe(enabled)
  })
})