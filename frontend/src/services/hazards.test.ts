import { describe, expect, it } from "vitest"
import { recommendations, type HazardDigest, type HazardRecord } from "./hazards"

type RektekData = NonNullable<HazardDigest["rektek"]>["data"]

function digest(rektek: RektekData): HazardDigest {
  return {
    ground_movement: [],
    earthquake: [],
    statistics: null,
    rektek: rektek
      ? ({
          id: "latest",
          title: "Rekomendasi teknis",
          volcano_code: null,
          occurred_at: null,
          fetched_at: null,
          stale: true,
          data: rektek,
        } satisfies HazardRecord & { data: RektekData })
      : null,
    source: "MAGMA Indonesia, PVMBG",
    source_time: null,
    fetched_at: null,
    stale: false,
    disclaimer: "Bukan kanal peringatan resmi PVMBG.",
  }
}

describe("recommendations", () => {
  it("merombak objek berkategori menjadi daftar terurut terbaru", () => {
    const items = recommendations(
      digest({
        "gerakan-tanah": { date: "2026-11-25 12:21:00", context: "Laporan lahan relokasi", url: "https://a" },
        lapsus: { date: "2026-12-06 07:00:00", context: "Peningkatan aktivitas Awu", url: null },
        "analisis-geologi": { date: "2026-10-12 04:34:53", context: "Gempa Pohuwato", url: null },
      }),
    )
    expect(items.map((item) => item.category)).toEqual(["lapsus", "gerakan-tanah", "analisis-geologi"])
    expect(items[0].context).toBe("Peningkatan aktivitas Awu")
  })

  it("mengabaikan entri tanpa konteks dan payload kosong", () => {
    expect(recommendations(digest(null))).toEqual([])
    expect(recommendations(digest({}))).toEqual([])
    expect(recommendations(digest({ lapsus: { date: "2026-12-06 07:00:00" } as never }))).toEqual([])
  })

  it("menempatkan entri tanpa tanggal di akhir", () => {
    const items = recommendations(
      digest({
        a: { date: null, context: "tanpa tanggal", url: null },
        b: { date: "2026-12-01 00:00:00", context: "bertanggal", url: null },
      }),
    )
    expect(items.map((item) => item.category)).toEqual(["b", "a"])
  })
})
