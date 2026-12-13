import { describe, expect, it } from "vitest"
import { findMountainFromList, summarizeSummits } from "./summits"
import type { HikeRecord, VolcanoSummary } from "@/types/api"

function volcano(code: string, name: string, elevationM: number): VolcanoSummary {
  return { code, name, elevation_m: elevationM } as unknown as VolcanoSummary
}

const VOLCANOES = [
  volcano("KRA", "Anak Krakatau", 157),
  volcano("GDE", "Gede", 2958),
  volcano("MBB", "Merbabu", 3145),
  volcano("SMR", "Semeru", 3676),
]

function hike(mountainName: string, endedAt: string | null = null): HikeRecord {
  return { mountain_name: mountainName, ended_at: endedAt } as unknown as HikeRecord
}

describe("ringkasan summit", () => {
  it("mencocokkan nama dan alias terhadap daftar dari API", () => {
    expect(findMountainFromList(VOLCANOES, "Gunung Merbabu")?.code).toBe("MBB")
    expect(findMountainFromList(VOLCANOES, "Gede Pangrango")?.code).toBe("GDE")
    expect(findMountainFromList(VOLCANOES, "Gunung Tidak Ada")).toBeNull()
  })

  it("menggabungkan kunjungan per gunung dan mengurutkan yang terbaru", () => {
    const summits = summarizeSummits(
      [
        hike("Gunung Merbabu", "2026-12-01T00:00:00Z"),
        hike("Merbabu", "2026-12-03T00:00:00Z"),
        hike("Gunung Semeru", "2026-12-02T00:00:00Z"),
        hike("Gunung Tidak Ada", "2026-12-04T00:00:00Z"),
      ],
      VOLCANOES,
    )

    expect(summits).toHaveLength(2)
    expect(summits[0].mountain.code).toBe("MBB")
    expect(summits[0].visits).toBe(2)
    expect(summits[0].lastVisit).toBe("2026-12-03T00:00:00Z")
    expect(summits[1].mountain.code).toBe("SMR")
  })
})
