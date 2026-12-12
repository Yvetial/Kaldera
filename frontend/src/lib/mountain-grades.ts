import type { HikeRecord, VolcanoSummary } from "@/types/api"

export type Grade = 1 | 2 | 3 | 4

export const GRADE_META: Record<Grade, { label: string; name: string; range: string }> = {
  1: { label: "Grade I", name: "Ringan", range: "< 2.000 mdpl" },
  2: { label: "Grade II", name: "Sedang", range: "2.000-2.999 mdpl" },
  3: { label: "Grade III", name: "Berat", range: "3.000-3.499 mdpl" },
  4: { label: "Grade IV", name: "Ekspedisi", range: ">= 3.500 mdpl" },
}

/** Alias nama umum -> kode MAGMA. Katalog tetap diambil dari API. */
const ALIASES: Record<string, string> = {
  krakatau: "KRA",
  anakkrakatau: "KRA",
  gedepangrango: "GDE",
  pangrango: "GDE",
  arjunowelirang: "MBB",
}

export function normalizeMountainName(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/^gunung\s+/, "")
    .replace(/[^a-z0-9]/g, "")
}

/** Grade internal KALDERA dari elevasi puncak; null bila elevasi tidak diketahui. */
export function gradeForElevation(elevationM: number | null | undefined): Grade | null {
  if (elevationM === null || elevationM === undefined || !Number.isFinite(elevationM)) return null
  if (elevationM < 2000) return 1
  if (elevationM < 3000) return 2
  if (elevationM < 3500) return 3
  return 4
}

export function findMountainFromList(
  volcanoes: VolcanoSummary[],
  name: string | null | undefined,
): VolcanoSummary | null {
  const key = normalizeMountainName(name)
  if (!key) return null
  const direct = volcanoes.find(
    (volcano) =>
      volcano.code.toLowerCase() === key || normalizeMountainName(volcano.name) === key,
  )
  if (direct) return direct
  const alias = ALIASES[key]
  if (!alias) return null
  return volcanoes.find((volcano) => volcano.code === alias) ?? null
}

export type SummitVisit = {
  mountain: VolcanoSummary
  grade: Grade
  visits: number
  lastVisit: string | null
}

export type SummitGroup = {
  grade: Grade
  summits: SummitVisit[]
}

export function groupSummitsByGrade(
  hikes: HikeRecord[],
  volcanoes: VolcanoSummary[],
): SummitGroup[] {
  const byCode = new Map<string, SummitVisit>()
  for (const hike of hikes) {
    const mountain = findMountainFromList(volcanoes, hike.mountain_name)
    if (!mountain) continue
    const grade = gradeForElevation(mountain.elevation_m)
    if (grade === null) continue
    const visitAt = hike.ended_at ?? hike.started_at
    const previous = byCode.get(mountain.code)
    byCode.set(mountain.code, {
      mountain,
      grade,
      visits: (previous?.visits ?? 0) + 1,
      lastVisit:
        previous?.lastVisit && visitAt
          ? previous.lastVisit > visitAt
            ? previous.lastVisit
            : visitAt
          : visitAt ?? previous?.lastVisit ?? null,
    })
  }
  return ([1, 2, 3, 4] as Grade[]).map((grade) => ({
    grade,
    summits: [...byCode.values()]
      .filter((visit) => visit.grade === grade)
      .sort((a, b) => (b.mountain.elevation_m ?? 0) - (a.mountain.elevation_m ?? 0)),
  }))
}
