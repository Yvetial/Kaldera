import { describe, expect, it } from "vitest"
import { ascentBetween, matchRoute, naismithMinutes, routeLengths, toRoutePoints } from "./route-progress"

// Jalur lurus ~1,1 km ke utara dengan tanjakan 100 m.
const route = toRoutePoints([
  [-8.4, 116.4, 1000],
  [-8.395, 116.4, 1100],
  [-8.39, 116.4, 1200],
])

describe("route-progress", () => {
  it("menghitung panjang total dari koordinat", () => {
    const { totalM } = routeLengths(route)
    expect(totalM).toBeGreaterThan(1000)
    expect(totalM).toBeLessThan(1200)
  })

  it("memetakan posisi ke jarak sepanjang jalur", () => {
    const start = matchRoute(route, -8.4, 116.4)
    const middle = matchRoute(route, -8.395, 116.4)
    const end = matchRoute(route, -8.39, 116.4)
    expect(start).not.toBeNull()
    expect(start!.alongM).toBeLessThan(5)
    expect(middle!.alongM).toBeGreaterThan(400)
    expect(middle!.remainingM).toBeLessThan(middle!.totalM)
    expect(end!.remainingM).toBeLessThan(5)
  })

  it("mengukur jarak menyimpang dan elevasi terinterpolasi", () => {
    // 0,001° ke timur ≈ 111 m dari jalur.
    const offset = matchRoute(route, -8.395, 116.401)
    expect(offset!.offsetM).toBeGreaterThan(100)
    expect(offset!.offsetM).toBeLessThan(125)
    expect(offset!.elevationM).toBeGreaterThan(1090)
    expect(offset!.elevationM).toBeLessThan(1110)
  })

  it("menghitung sisa tanjakan hanya dari indeks saat ini", () => {
    expect(ascentBetween(route, 0, 2)).toBeCloseTo(200, 0)
    expect(ascentBetween(route, 2, 2)).toBe(0)
  })

  it("estimasi Naismith menambahkan waktu untuk tanjakan", () => {
    expect(naismithMinutes(5000, 0)).toBe(60)
    expect(naismithMinutes(0, 600)).toBe(60)
    expect(naismithMinutes(5000, 600)).toBe(120)
  })

  it("mengembalikan null bila geometri terlalu pendek", () => {
    expect(matchRoute(route.slice(0, 1), -8.4, 116.4)).toBeNull()
  })
})