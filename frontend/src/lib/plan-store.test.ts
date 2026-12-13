import { beforeEach, describe, expect, it, vi } from "vitest"
import { hikeRecordId, listSavedPlans, markSavedPlanClosed, removeSavedPlan, savePlan } from "./plan-store"

const store = new Map<string, string>()

beforeEach(() => {
  store.clear()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
  })
})

const plan = {
  token: "abc",
  hiker_name: "Rina",
  trail_id: 1,
  trail_name: "Jalur Sertung",
  mountain: "Anak Krakatau",
  created_at: "2026-12-11T00:00:00Z",
  start_at: "2026-12-11T01:00:00Z",
}

describe("indeks rencana lokal", () => {
  it("menyimpan dan membaca rencana terbaru lebih dulu", () => {
    savePlan(plan)
    savePlan({ ...plan, token: "def", hiker_name: "Budi" })
    expect(listSavedPlans().map((item) => item.token)).toEqual(["def", "abc"])
  })

  it("mengganti entri dengan token sama", () => {
    savePlan(plan)
    savePlan({ ...plan, hiker_name: "Rina Baru" })
    expect(listSavedPlans()).toHaveLength(1)
    expect(listSavedPlans()[0].hiker_name).toBe("Rina Baru")
  })

  it("menghapus rencana berdasarkan token", () => {
    savePlan(plan)
    removeSavedPlan("abc")
    expect(listSavedPlans()).toEqual([])
  })

  it("menandai selesai tanpa menghapus entri", () => {
    savePlan(plan)
    markSavedPlanClosed("abc")
    const saved = listSavedPlans()
    expect(saved).toHaveLength(1)
    expect(saved[0].closed_at).toBeTypeOf("string")
    // Penandaan berulang tidak mengubah waktu tutup pertama.
    const first = saved[0].closed_at
    markSavedPlanClosed("abc")
    expect(listSavedPlans()[0].closed_at).toBe(first)
  })

  it("mengabaikan data rusak", () => {
    store.set("kaldera.plans.v1", "{bukan json")
    expect(listSavedPlans()).toEqual([])
    store.set("kaldera.plans.v1", JSON.stringify([{ token: 1 }]))
    expect(listSavedPlans()).toEqual([])
  })
})

describe("id catatan pendakian", () => {
  it("stabil per rencana dan berbeda antar rencana", () => {
    const first = hikeRecordId("token-uji-a")
    expect(first).toMatch(/^hk[0-9a-f]{30}$/)
    expect(hikeRecordId("token-uji-a")).toBe(first)
    expect(hikeRecordId("token-uji-b")).not.toBe(first)
  })
})
