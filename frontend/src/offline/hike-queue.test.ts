import "fake-indexeddb/auto"
import { describe, expect, it } from "vitest"

describe("antrean unggahan riwayat", () => {
  it("menyimpan satu catatan per client_record_id", async () => {
    const { queueHikeUpload, pendingHikeUploads, removeHikeUpload } = await import("./db")
    const base = {
      client_record_id: "hk-test-0001",
      plan_token: "token-uji",
      trail_id: 3,
      mountain_name: "Gunung Merbabu",
      trail_name: "Wekas",
      started_at: "2026-12-12T01:00:00Z",
      ended_at: "2026-12-12T04:00:00Z",
      track: [{ lat: -7.45, lon: 110.43, at: 1766000000000 }],
      stats: { distance_km: 4.2 },
    }

    await queueHikeUpload(base)
    await queueHikeUpload({ ...base, stats: { distance_km: 4.9 } })

    const rows = await pendingHikeUploads()
    expect(rows).toHaveLength(1)
    expect(rows[0]!.payload.stats?.distance_km).toBe(4.9)
    expect(rows[0]!.attempts).toBe(0)

    await removeHikeUpload(rows[0]!.id as number)
    expect(await pendingHikeUploads()).toHaveLength(0)
  })
})
