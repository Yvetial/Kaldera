import type { HikeRecord } from "@/types/api"

export type Grade = 1 | 2 | 3 | 4

export type MountainGrade = {
  code: string
  name: string
  elevationM: number
  province: string
  grade: Grade
}

export const GRADE_META: Record<Grade, { label: string; name: string; range: string }> = {
  1: { label: "Grade I", name: "Ringan", range: "< 2.000 mdpl" },
  2: { label: "Grade II", name: "Sedang", range: "2.000-2.999 mdpl" },
  3: { label: "Grade III", name: "Berat", range: "3.000-3.499 mdpl" },
  4: { label: "Grade IV", name: "Ekspedisi", range: ">= 3.500 mdpl" },
}

export const MOUNTAINS: MountainGrade[] = [
  { code: "KRA", name: "Anak Krakatau", elevationM: 157, province: "Lampung", grade: 1 },
  { code: "GDE", name: "Gede", elevationM: 2958, province: "Jawa Barat", grade: 2 },
  { code: "MER", name: "Merapi", elevationM: 2968, province: "DI Yogyakarta", grade: 2 },
  { code: "MBB", name: "Merbabu", elevationM: 3145, province: "Jawa Tengah", grade: 3 },
  { code: "SLM", name: "Slamet", elevationM: 3428, province: "Jawa Tengah", grade: 3 },
  { code: "SMR", name: "Semeru", elevationM: 3676, province: "Jawa Timur", grade: 4 },
  { code: "RIN", name: "Rinjani", elevationM: 3726, province: "Nusa Tenggara Barat", grade: 4 },
  { code: "KER", name: "Kerinci", elevationM: 3805, province: "Jambi", grade: 4 },
]

const ALIASES: Record<string, string> = {
  krakatau: "KRA",
  anakkrakatau: "KRA",
  gedepangrango: "GDE",
  pangrango: "GDE",
  merbabu: "MBB",
  arjunowelirang: "MBB",
  semeru: "SMR",
  rinjani: "RIN",
  kerinci: "KER",
}

export function normalizeMountainName(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/^gunung\s+/, "")
    .replace(/[^a-z0-9]/g, "")
}

export function findMountainGrade(name: string | null | undefined): MountainGrade | null {
  const key = normalizeMountainName(name)
  if (!key) return null
  const code = ALIASES[key]
  return MOUNTAINS.find((mountain) => mountain.code.toLowerCase() === key || normalizeMountainName(mountain.name) === key || mountain.code === code) ?? null
}

export type SummitVisit = {
  mountain: MountainGrade
  visits: number
  lastVisit: string | null
}

export type SummitGroup = {
  grade: Grade
  summits: SummitVisit[]
}

export function groupSummitsByGrade(hikes: HikeRecord[]): SummitGroup[] {
  const byCode = new Map<string, SummitVisit>()
  for (const hike of hikes) {
    const mountain = findMountainGrade(hike.mountain_name)
    if (!mountain) continue
    const previous = byCode.get(mountain.code)
    const visitAt = hike.ended_at ?? hike.started_at
    byCode.set(mountain.code, {
      mountain,
      visits: (previous?.visits ?? 0) + 1,
      lastVisit: previous?.lastVisit && visitAt ? (previous.lastVisit > visitAt ? previous.lastVisit : visitAt) : visitAt ?? previous?.lastVisit ?? null,
    })
  }
  return ([1, 2, 3, 4] as Grade[]).map((grade) => ({
    grade,
    summits: [...byCode.values()]
      .filter((visit) => visit.mountain.grade === grade)
      .sort((a, b) => b.mountain.elevationM - a.mountain.elevationM),
  }))
}
