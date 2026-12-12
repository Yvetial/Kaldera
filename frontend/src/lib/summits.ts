import type { HikeRecord, VolcanoSummary } from "@/types/api"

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
  visits: number
  lastVisit: string | null
}

/** Satu baris per gunung yang pernah didaki, urut kunjungan terbaru. */
export function summarizeSummits(
  hikes: HikeRecord[],
  volcanoes: VolcanoSummary[],
): SummitVisit[] {
  const byCode = new Map<string, SummitVisit>()
  for (const hike of hikes) {
    const mountain = findMountainFromList(volcanoes, hike.mountain_name)
    if (!mountain) continue
    const visitAt = hike.ended_at ?? hike.started_at
    const previous = byCode.get(mountain.code)
    byCode.set(mountain.code, {
      mountain,
      visits: (previous?.visits ?? 0) + 1,
      lastVisit:
        previous?.lastVisit && visitAt
          ? previous.lastVisit > visitAt
            ? previous.lastVisit
            : visitAt
          : visitAt ?? previous?.lastVisit ?? null,
    })
  }
  return [...byCode.values()].sort((a, b) => {
    if (a.lastVisit !== b.lastVisit) return (b.lastVisit ?? "").localeCompare(a.lastVisit ?? "")
    return a.mountain.name.localeCompare(b.mountain.name, "id")
  })
}
