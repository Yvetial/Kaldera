import { beforeEach, describe, expect, it, vi } from "vitest"

// `arm` memakai window.setTimeout; di lingkungan uji cukup tiruan sederhana.
let timers = 0
vi.stubGlobal("window", {
  setTimeout: () => (timers += 1),
  clearTimeout: () => undefined,
})

import { pushToast } from "./toast-store"

beforeEach(() => {
  timers = 0
})

describe("tumpukan toast", () => {
  it("menggabungkan notifikasi yang sama alih-alih menumpuk", () => {
    const first = pushToast({ tone: "warning", title: "Peringatan posisi belum bisa membaca lokasi", description: "Izin ditolak." })
    const second = pushToast({ tone: "warning", title: "Peringatan posisi belum bisa membaca lokasi", description: "Izin ditolak." })
    expect(second).toBe(first)
  })

  it("memakai key eksplisit dan membedakan isi berbeda", () => {
    const enabled = pushToast({ tone: "info", key: "hazard-watch-enabled", title: "Peringatan posisi aktif" })
    const again = pushToast({ tone: "info", key: "hazard-watch-enabled", title: "Peringatan posisi aktif" })
    expect(again).toBe(enabled)
    const other = pushToast({ tone: "success", title: "Check-in terkirim" })
    expect(other).not.toBe(enabled)
  })
})