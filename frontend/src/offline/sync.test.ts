import "fake-indexeddb/auto"
import { describe, expect, it } from "vitest"

describe("antrean offline", () => {
  it("mengantrekan event tanpa duplikasi id klien", async () => {
    const { queueEvent, pendingEventCount, pendingEvents } = await import("./db")
    const payload = {
      client_event_id: "uji-1",
      plan_token: "token-uji",
      kind: "checkin" as const,
      payload: { checked_at: "2026-12-11T00:00:00Z" },
      created_at: "2026-12-11T00:00:00Z",
    }
    const first = await queueEvent(payload)
    const second = await queueEvent(payload)
    expect(second).toBe(first)
    expect(await pendingEventCount()).toBe(1)
    const rows = await pendingEvents()
    expect(rows[0].kind).toBe("checkin")
    expect(rows[0].attempts).toBe(0)
  })
})

describe("payload riwayat dari cache", () => {
  it("menghitung jarak, durasi, dan kunci idempoten dari jejak terekam", async () => {
    const store = new Map<string, string>()
    const globals = globalThis as unknown as Record<string, unknown>
    globals.localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    }
    const { buildHikePayload } = await import("./sync")
    const start = Date.UTC(2026, 11, 13, 1, 0, 0)
    const track = [
      { lat: -6.1, lon: 105.42, at: start },
      { lat: -6.099, lon: 105.421, at: start + 30 * 60_000 },
      { lat: -6.098, lon: 105.422, at: start + 60 * 60_000 },
    ]
    const plan = { token: "token-uji", start_at: new Date(start).toISOString(), trail: { id: 9, name: "Jalur Uji" } }

    const payload = buildHikePayload("token-uji", plan as never, track)
    expect(payload).not.toBeNull()
    expect(payload?.trail_id).toBe(9)
    expect(payload?.trail_name).toBe("Jalur Uji")
    expect(payload?.stats?.points).toBe(3)
    expect(payload?.stats?.duration_min).toBe(60)
    expect(expectedKm(payload?.stats?.distance_km)).toBeCloseTo(0.29, 1)
    // Kunci idempoten harus stabil antar unggahan.
    expect(buildHikePayload("token-uji", plan as never, track)?.client_record_id).toBe(payload?.client_record_id)
    // Jejak satu titik belum layak disimpan sebagai riwayat.
    expect(buildHikePayload("token-uji", plan as never, track.slice(0, 1))).toBeNull()
  })
})

function expectedKm(value: number | undefined): number {
  return typeof value === "number" ? value : 0
}
