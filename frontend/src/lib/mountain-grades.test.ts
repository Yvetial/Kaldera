import { describe, expect, it } from "vitest"
import { findMountainFromList, gradeForElevation, groupSummitsByGrade } from "./mountain-grades"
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

describe("katalog gunung dinamis", () => {
  it("menurunkan grade dari elevasi", () => {
    expect(gradeForElevation(157)).toBe(1)
    expect(gradeForElevation(2958)).toBe(2)
    expect(gradeForElevation(3145)).toBe(3)
    expect(gradeForElevation(3676)).toBe(4)
    expect(gradeForElevation(null)).toBeNull()
  })

  it("mencocokkan nama dan alias terhadap daftar dari API", () => {
    expect(findMountainFromList(VOLCANOES, "Gunung Merbabu")?.code).toBe("MBB")
    expect(findMountainFromList(VOLCANOES, "Gede Pangrango")?.code).toBe("GDE")
    expect(findMountainFromList(VOLCANOES, "Gunung Tidak Ada")).toBeNull()
  })

  it("menggabungkan kunjungan dan memisahkan per grade", () => {
    const groups = groupSummitsByGrade(
      [
        hike("Gunung Merbabu", "2026-12-01T00:00:00Z"),
        hike("Merbabu", "2026-12-03T00:00:00Z"),
        hike("Gunung Semeru", "2026-12-02T00:00:00Z"),
      ],
      VOLCANOES,
    )
    const grade3 = groups.find((group) => group.grade === 3)
    const grade4 = groups.find((group) => group.grade === 4)
    expect(grade3?.summits).toHaveLength(1)
    expect(grade3?.summits[0].visits).toBe(2)
    expect(grade3?.summits[0].lastVisit).toBe("2026-12-03T00:00:00Z")
    expect(grade4?.summits[0].mountain.code).toBe("SMR")
  })
})
