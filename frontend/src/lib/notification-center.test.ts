import { beforeEach, describe, expect, it, vi } from "vitest"

const store = new Map<string, string>()
vi.stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => {
    store.set(key, value)
  },
})

import {
  addNotification,
  clearNotifications,
  markAllRead,
  markRead,
  readZone,
  saveZone,
  unreadCount,
  type AppNotification,
} from "./notification-center"

/** Dibaca dari penyimpanan agar mencerminkan keadaan store saat ini. */
function snapshot(): AppNotification[] {
  const raw = store.get("kaldera.notifications.v1")
  return raw ? (JSON.parse(raw) as AppNotification[]) : []
}

describe("pusat notifikasi", () => {
  beforeEach(() => {
    clearNotifications()
  })

  it("mengganti notifikasi dengan kunci sama, bukan menduplikasi", () => {
    expect(addNotification({ key: "volcano:MER:3", tone: "warning", title: "Merapi naik" })).toBe(true)
    expect(addNotification({ key: "volcano:MER:3", tone: "danger", title: "Merapi level IV" })).toBe(false)

    const items = snapshot()
    expect(items).toHaveLength(1)
    expect(items[0].title).toBe("Merapi level IV")
    expect(items[0].tone).toBe("danger")
  })

  it("menaruh yang terbaru di depan dan menghitung belum dibaca", () => {
    addNotification({ key: "a", tone: "info", title: "Pertama" })
    addNotification({ key: "b", tone: "info", title: "Kedua" })

    const items = snapshot()
    expect(items.map((item) => item.key)).toEqual(["b", "a"])
    expect(items.every((item) => !item.read)).toBe(true)
    expect(unreadCount(items)).toBe(2)

    markRead("b")
    const afterRead = snapshot()
    expect(afterRead.find((item) => item.key === "b")?.read).toBe(true)
    expect(unreadCount(afterRead)).toBe(1)

    markAllRead()
    expect(unreadCount(snapshot())).toBe(0)
  })

  it("tidak mengembalikan status belum dibaca saat peristiwa yang sama dipungut ulang", () => {
    addNotification({ key: "cap:abc", tone: "warning", title: "VONA", at: 1_000 })
    markRead("cap:abc")
    expect(addNotification({ key: "cap:abc", tone: "warning", title: "VONA", at: 1_000 })).toBe(false)

    const [item] = snapshot()
    expect(item.read).toBe(true)
    expect(item.at).toBe(1_000)
  })

  it("membatasi daftar pada 40 entri dan bisa dibersihkan", () => {
    for (let index = 0; index < 45; index += 1) {
      addNotification({ key: `k${index}`, tone: "info", title: `Notif ${index}` })
    }
    const items = snapshot()
    expect(items).toHaveLength(40)
    expect(items[0].key).toBe("k44")

    clearNotifications()
    expect(snapshot()).toEqual([])
  })

  it("menyimpan status jangkauan beserta sumbernya", () => {
    saveZone({
      zone: { state: "inside", text: "Di dalam jangkauan", disclaimer: "bukan radius aman" },
      source: "BMKG via MAGMA",
      source_time: "2026-12-12T04:41:01Z",
      stale: true,
    })

    const zone = readZone()
    expect(zone?.state).toBe("inside")
    expect(zone?.source).toBe("BMKG via MAGMA")
    expect(zone?.stale).toBe(true)
    expect(zone?.disclaimer).toBe("bukan radius aman")

    // Tanpa data zona yang valid, laporan lama tidak ditimpa.
    saveZone(null)
    expect(readZone()?.text).toBe("Di dalam jangkauan")
  })
})
