import { describe, expect, it } from "vitest"
import {
  buildElevationProfile,
  buildShareCaption,
  buildShareCardData,
  mountainLabel,
  pickHikeRisk,
} from "./share-card"
import type { HypothermiaRisk, Plan, TrailDetail, VolcanoSummary } from "@/types/api"

const RISK = (code: number, time: string, chill: number): HypothermiaRisk => ({
  checkpoint_name: "Pos 3",
  forecast_time: time,
  hypothermia_risk_code: code,
  hypothermia_risk_label: ["Kewaspadaan Rendah", "Kewaspadaan Sedang", "Risiko Tinggi", "Risiko Ekstrem"][code],
  confidence: 0.9,
  effective_wind_chill_c: chill,
  primary_factors: [],
  weather_source: "Open-Meteo (CC-BY 4.0)",
  disclaimer: "x",
})

const PLAN = { trail: { id: 7, name: "Selo" } } as unknown as Plan

describe("kartu pendakian", () => {
  it("memilih risiko terburuk di jendela pendakian", () => {
    const risks = [
      RISK(1, "2026-12-12T02:00:00+07:00", 10),
      RISK(3, "2026-12-12T04:00:00+07:00", 4),
      RISK(2, "2026-12-12T05:00:00+07:00", 2),
    ]
    const picked = pickHikeRisk(risks, "2026-12-12T01:00:00+07:00", "2026-12-12T05:00:00+07:00")
    expect(picked?.hypothermia_risk_code).toBe(3)
  })

  it("membangun profil elevasi dari geometri ber-DEM", () => {
    const profile = buildElevationProfile([
      [110.4, -7.4, 1500],
      [110.41, -7.4, 1800],
      [110.42, -7.4, 2100],
    ])
    expect(profile).toHaveLength(3)
    expect(profile[0].km).toBe(0)
    expect(profile[2].km).toBeGreaterThan(profile[1].km)
    expect(profile[2].elevationM).toBe(2100)
  })

  it("jatuh ke data rencana bila paket offline tidak ada", () => {
    const data = buildShareCardData({
      plan: PLAN,
      trail: null,
      volcano: null,
      track: [],
      trackKm: 0,
      startedAt: "2026-12-12T01:00:00+07:00",
      finishedAt: "2026-12-12T06:00:00+07:00",
      durationMin: 300,
    })
    expect(data.mountain).toBe("Pendakian")
    expect(data.trailName).toBe("Selo")
    expect(data.riskLabel).toBeNull()
    expect(data.profile).toEqual([])
  })

  it("memakai jarak, pendakian, dan wind chill dari data tersimpan", () => {
    const trail = { id: 7, name: "Selo", mountain: "Merbabu", ascent_m: 1645 } as unknown as TrailDetail
    const volcano = { name: "Merbabu", province: "Jawa Tengah", elevation_m: 3145 } as unknown as VolcanoSummary
    const data = buildShareCardData({
      plan: PLAN,
      trail,
      volcano,
      track: [],
      trackKm: 5.4,
      startedAt: "2026-12-12T01:00:00+07:00",
      finishedAt: "2026-12-12T06:45:00+07:00",
      durationMin: 345,
      risks: [RISK(2, "2026-12-12T04:00:00+07:00", 4.3)],
    })
    expect(data.distanceKm).toBe(5.4)
    expect(data.ascentM).toBe(1645)
    expect(data.windChillC).toBe(4.3)
    expect(buildShareCaption(data)).toContain("Gunung Merbabu via Selo")
    expect(buildShareCaption(data)).not.toMatch(/aman/i)
  })

  it("tidak menggandakan awalan Gunung", () => {
    expect(mountainLabel("Gunung Merbabu")).toBe("Gunung Merbabu")
    expect(mountainLabel("Semeru")).toBe("Gunung Semeru")
  })
})