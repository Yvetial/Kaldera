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
