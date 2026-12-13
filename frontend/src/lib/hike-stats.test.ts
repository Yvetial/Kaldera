import { describe, expect, it } from "vitest"
import {
  compactDuration,
  currentWeekDays,
  dayBuckets,
  dayIndexFromKey,
  dayKeyFromIndex,
  hikeElevationM,
  jakartaDayKey,
  totalsFor,
  trailVisits,
  weekBuckets,
  weekStartIndex,
  weekStreak,
} from "./hike-stats"
import type { HikeRecord } from "@/types/api"

function hike(overrides: Partial<HikeRecord> & { id: number; started_at: string }): HikeRecord {
  return {
    client_record_id: `c-${overrides.id}`,
    plan_token: null,
    trail_id: null,
    mountain_name: null,
    trail_name: null,
    ended_at: null,
    track: [],
    stats: {},
    created_at: null,
    updated_at: null,
    ...overrides,
  } as HikeRecord
}

// Waktu uji: Minggu 13 Des 2026, 10.00 WIB. Minggu berjalan mulai Senin 7 Des.
const NOW = new Date("2026-12-13T03:00:00Z")

describe("kunci hari WIB", () => {
  it("menggeser tanggal mengikuti zona Asia/Jakarta", () => {
    expect(jakartaDayKey("2026-12-12T23:30:00Z")).toBe("2026-12-13")
    expect(jakartaDayKey("2026-12-12T16:59:00Z")).toBe("2026-12-12")
    expect(jakartaDayKey(null)).toBeNull()
    expect(jakartaDayKey("bukan-tanggal")).toBeNull()
  })

  it("menempatkan Senin sebagai awal minggu", () => {
    const sunday = dayIndexFromKey("2026-12-13")
    const monday = dayIndexFromKey("2026-12-07")
    expect(weekStartIndex(sunday)).toBe(monday)
    expect(weekStartIndex(monday)).toBe(monday)
    expect(dayKeyFromIndex(monday)).toBe("2026-12-07")
  })
})

describe("agregat riwayat", () => {
  const ascents = new Map<number, number | null>([
    [1, 900],
    [2, null],
  ])
  const hikes = [
    hike({
      id: 1,
      started_at: "2026-12-08T01:00:00Z", // Selasa minggu berjalan
      trail_id: 1,
      stats: { distance_km: 5.2, duration_min: 200 },
    }),
    hike({
      id: 2,
      started_at: "2026-12-12T01:00:00Z", // Sabtu minggu berjalan
      trail_id: 2,
      stats: { distance_km: 3, duration_min: 100, ascent_m: 400 },
    }),
    hike({
      id: 3,
      started_at: "2026-11-30T01:00:00Z", // dua minggu lalu
      trail_id: null,
      stats: { distance_km: 2, duration_min: 60 },
    }),
  ]

  it("menjumlahkan jarak, waktu, dan elevasi jalur yang dikenal saja", () => {
    const totals = totalsFor(hikes, ascents)
    expect(totals.hikes).toBe(3)
    expect(totals.distanceKm).toBe(10.2)
    expect(totals.durationMin).toBe(360)
    // 900 dari jalur 1 dan 400 dari stats hike 2; hike 3 tidak punya elevasi.
    expect(totals.elevationM).toBe(1300)
    expect(totals.elevationHikes).toBe(2)
  })

  it("membatasi total pada rentang hari tertentu", () => {
    const from = dayIndexFromKey("2026-12-07")
    const to = dayIndexFromKey("2026-12-13")
    const totals = totalsFor(hikes, ascents, from, to)
    expect(totals.hikes).toBe(2)
    expect(totals.durationMin).toBe(300)
  })

  it("tidak menghitung pengukuran yang hilang sebagai nol", () => {
    expect(hikeElevationM(hikes[2], ascents)).toBeNull()
    const tanpaJalur = totalsFor([hikes[2]], ascents)
    expect(tanpaJalur.elevationM).toBe(0)
    expect(tanpaJalur.elevationHikes).toBe(0)
  })
})

describe("bucket aktivitas", () => {
  const hikes = [
    hike({ id: 1, started_at: "2026-12-08T01:00:00Z", stats: { distance_km: 5, duration_min: 120 } }),
    hike({ id: 2, started_at: "2026-12-12T01:00:00Z", stats: { distance_km: 3, duration_min: 60 } }),
    hike({ id: 3, started_at: "2026-12-01T01:00:00Z", stats: { distance_km: 4, duration_min: 90 } }),
  ]

  it("menempatkan pendakian pada hari yang benar", () => {
    const buckets = dayBuckets(hikes, undefined, 7, NOW)
    expect(buckets).toHaveLength(7)
    expect(buckets[0].startIndex).toBe(dayIndexFromKey("2026-12-07"))
    const selasa = buckets.find((bucket) => bucket.startIndex === dayIndexFromKey("2026-12-08"))
    const sabtu = buckets.find((bucket) => bucket.startIndex === dayIndexFromKey("2026-12-12"))
    expect(selasa?.distanceKm).toBe(5)
    expect(sabtu?.durationMin).toBe(60)
    expect(buckets.filter((bucket) => bucket.hikes > 0)).toHaveLength(2)
  })

  it("mengelompokkan per minggu dan menandai elevasi yang tidak diketahui sebagai null", () => {
    const buckets = weekBuckets(hikes, undefined, 3, NOW)
    expect(buckets).toHaveLength(3)
    const thisWeek = buckets[2]
    const lastWeek = buckets[1]
    expect(thisWeek.startIndex).toBe(dayIndexFromKey("2026-12-07"))
    expect(thisWeek.distanceKm).toBe(8)
    expect(thisWeek.elevationM).toBeNull()
    expect(lastWeek.startIndex).toBe(dayIndexFromKey("2026-11-30"))
    expect(lastWeek.distanceKm).toBe(4)
  })
})

describe("runtutan dan rutinitas", () => {
  it("menghitung minggu berturut-turut dan memutus pada minggu kosong", () => {
    const beruntun = [
      hike({ id: 1, started_at: "2026-12-08T01:00:00Z" }),
      hike({ id: 2, started_at: "2026-12-01T01:00:00Z" }),
      hike({ id: 3, started_at: "2026-11-17T01:00:00Z" }),
    ]
    expect(weekStreak(beruntun, NOW)).toBe(2)

    const mulaiMingguLalu = [
      hike({ id: 1, started_at: "2026-12-01T01:00:00Z" }),
      hike({ id: 2, started_at: "2026-11-24T01:00:00Z" }),
    ]
    expect(weekStreak(mulaiMingguLalu, NOW)).toBe(2)
    expect(weekStreak([], NOW)).toBe(0)
  })

  it("menandai hari minggu berjalan yang ada pendakiannya", () => {
    const days = currentWeekDays(
      [hike({ id: 1, started_at: "2026-12-12T01:00:00Z" })],
      NOW,
    )
    expect(days).toHaveLength(7)
    expect(days[0].index).toBe(dayIndexFromKey("2026-12-07"))
    expect(days.map((day) => day.hikes)).toEqual([0, 0, 0, 0, 0, 1, 0])
  })
})

describe("jalur pernah didaki", () => {
  it("menggabungkan jalur yang sama dan mengurutkan yang tersering", () => {
    const visits = trailVisits([
      hike({ id: 1, started_at: "2026-12-08T01:00:00Z", trail_id: 7, trail_name: "Babadan", mountain_name: "Merapi" }),
      hike({ id: 2, started_at: "2026-12-10T01:00:00Z", trail_id: 7, trail_name: "Babadan", mountain_name: "Merapi" }),
      hike({ id: 3, started_at: "2026-12-11T01:00:00Z", trail_id: 9, trail_name: "Selo", mountain_name: "Merapi" }),
    ])
    expect(visits).toHaveLength(2)
    expect(visits[0].trailName).toBe("Babadan")
    expect(visits[0].visits).toBe(2)
    expect(visits[0].lastVisit).toBe("2026-12-10T01:00:00Z")
  })
})

describe("format ringkas", () => {
  it("menyingkat durasi", () => {
    expect(compactDuration(45)).toBe("45m")
    expect(compactDuration(120)).toBe("2j")
    expect(compactDuration(135)).toBe("2j 15m")
  })
})
