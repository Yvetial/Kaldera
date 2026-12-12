import { describe, expect, it } from "vitest"
import {
  ALERT_TTL_MS,
  buildPositionAlerts,
  freshAlerts,
  mergeSeen,
  QUAKE_WINDOW_HOURS,
} from "./hazard-alerts"
import type { HazardFeature } from "@/types/api"

const NOW = Date.parse("2026-12-12T04:00:00Z")

function quake(overrides: {
  id?: string
  lat: number
  lon: number
  magnitude?: number
  ageHours?: number
  tsunami?: boolean
}): HazardFeature {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [overrides.lon, overrides.lat] },
    properties: {
      layer: "quake",
      id: overrides.id ?? "q1",
      magnitude: overrides.magnitude ?? 5.4,
      depth_km: 10,
      place: "LAUT BANDA",
      tsunami_potential: overrides.tsunami ?? false,
      occurred_at: new Date(NOW - (overrides.ageHours ?? 2) * 3_600_000).toISOString(),
      fetched_at: new Date(NOW).toISOString(),
    },
  }
}

function volcano(overrides: {
  code: string
  lat: number
  lon: number
  level: number
  label?: string
  since?: string
}): HazardFeature {
  return {
    type: "Feature",
    geometry: { type: "Point", coordinates: [overrides.lon, overrides.lat] },
    properties: {
      layer: "volcano",
      code: overrides.code,
      name: overrides.code,
      level: overrides.level,
      level_label: overrides.label ?? `Level ${overrides.level}`,
      level_since: overrides.since ?? "2026-12-01",
      fetched_at: new Date(NOW).toISOString(),
    },
  }
}

// ~0,9 km ke utara.
const near = { lat: -8.332, lon: 115.508 }

describe("buildPositionAlerts", () => {
  it("memberi peringatan gempa di dalam radius dan jendela waktu", () => {
    const alerts = buildPositionAlerts(near, [quake({ lat: -8.342, lon: 115.508 })], NOW)
    expect(alerts).toHaveLength(1)
    expect(alerts[0].tone).toBe("warning")
    expect(alerts[0].title).toContain("M5,4")
    expect(alerts[0].meta).toContain("MAGMA")
  })

  it("melewati gempa di luar radius, terlalu tua, atau terlalu kecil", () => {
    const far = quake({ id: "far", lat: 1.2, lon: 120.5 })
    const old = quake({ id: "old", lat: -8.342, lon: 115.508, ageHours: QUAKE_WINDOW_HOURS + 1 })
    const small = quake({ id: "small", lat: -8.342, lon: 115.508, magnitude: 4.4 })
    expect(buildPositionAlerts(near, [far, old, small], NOW)).toEqual([])
  })

  it("memakai nada danger untuk gempa besar dan menyebut potensi tsunami", () => {
    const alerts = buildPositionAlerts(
      near,
      [quake({ lat: -8.342, lon: 115.508, magnitude: 6.4, tsunami: true })],
      NOW,
    )
    expect(alerts[0].tone).toBe("danger")
    expect(alerts[0].description).toContain("tsunami")
  })

  it("memberi peringatan untuk gunung level III dalam 10 km dan info untuk level II dalam 5 km", () => {
    const levelThree = buildPositionAlerts(near, [volcano({ code: "AWU", lat: -8.34, lon: 115.51, level: 3 })], NOW)
    expect(levelThree[0].tone).toBe("warning")
    expect(levelThree[0].description).toContain("tidak menetapkan radius aman")
    expect(levelThree[0].href).toBe("/gunung/AWU")

    const levelTwo = buildPositionAlerts(near, [volcano({ code: "KRA", lat: -8.34, lon: 115.51, level: 2 })], NOW)
    expect(levelTwo[0].tone).toBe("info")

    const levelTwoFar = buildPositionAlerts(near, [volcano({ code: "KRA", lat: -8.25, lon: 115.51, level: 2 })], NOW)
    expect(levelTwoFar).toEqual([])
  })

  it("mengurutkan peristiwa paling mendesak lebih dulu", () => {
    const alerts = buildPositionAlerts(
      near,
      [
        volcano({ code: "AGU", lat: -8.34, lon: 115.51, level: 2 }),
        quake({ id: "big", lat: -8.34, lon: 115.51, magnitude: 6.5 }),
      ],
      NOW,
    )
    expect(alerts.map((item) => item.tone)).toEqual(["danger", "info"])
  })
})

describe("dedupe notifikasi", () => {
  const alerts = buildPositionAlerts(near, [quake({ lat: -8.342, lon: 115.508 })], NOW)

  it("tidak mengulang peristiwa yang sudah diberitakan", () => {
    const seen = mergeSeen({}, alerts, NOW)
    expect(freshAlerts(alerts, seen, NOW + 60_000)).toEqual([])
  })

  it("mengulang setelah masa berlaku habis", () => {
    const seen = mergeSeen({}, alerts, NOW)
    expect(freshAlerts(alerts, seen, NOW + ALERT_TTL_MS + 1)).toHaveLength(1)
  })

  it("membuang catatan kedaluwarsa saat menyimpan", () => {
    const seen = mergeSeen({ lama: NOW - ALERT_TTL_MS - 1, baru: NOW }, [], NOW)
    expect(Object.keys(seen)).toEqual(["baru"])
  })
})