import { describe, expect, it } from "vitest"
import { findMountainGrade, groupSummitsByGrade } from "./mountain-grades"
import type { HikeRecord } from "@/types/api"

function hike(mountainName: string, endedAt: string | null = null): HikeRecord {
  return { mountain_name: mountainName, ended_at: endedAt } as unknown as HikeRecord
}

describe("grade gunung", () => {
  it("mencocokkan nama dan alias gunung", () => {
    expect(findMountainGrade("Gunung Merbabu")?.code).toBe("MBB")
    expect(findMountainGrade("Gede Pangrango")?.code).toBe("GDE")
    expect(findMountainGrade("Gunung Tidak Ada")).toBeNull()
  })

  it("menggabungkan kunjungan dan memisahkan per grade", () => {
    const groups = groupSummitsByGrade([
      hike("Gunung Merbabu", "2026-12-01T00:00:00Z"),
      hike("Merbabu", "2026-12-03T00:00:00Z"),
      hike("Gunung Semeru", "2026-12-02T00:00:00Z"),
    ])
    const grade3 = groups.find((group) => group.grade === 3)
    const grade4 = groups.find((group) => group.grade === 4)
    expect(grade3?.summits).toHaveLength(1)
    expect(grade3?.summits[0].visits).toBe(2)
    expect(grade3?.summits[0].lastVisit).toBe("2026-12-03T00:00:00Z")
    expect(grade4?.summits[0].mountain.code).toBe("SMR")
  })
})
