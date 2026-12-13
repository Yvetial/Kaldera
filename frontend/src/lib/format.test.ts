import { describe, expect, it } from "vitest"
import {
  formatBytes,
  formatCoordinate,
  formatDate,
  formatDateTime,
  formatDuration,
  formatNumber,
  formatRelative,
  jakartaInputValue,
  toIsoFromJakartaInput,
} from "./format"

describe("format", () => {
  it("memakai WIB dan menolak nilai kosong", () => {
    expect(formatDateTime(null)).toBe("tidak tersedia")
    expect(formatDateTime("bukan-tanggal")).toBe("tidak tersedia")
    // 2026-12-10T18:22:00Z = 11 Des 2026 01:22 WIB
    expect(formatDateTime("2026-12-10T18:22:00Z")).toContain("Des")
    expect(formatDateTime("2026-12-10T18:22:00Z")).toContain("01.22")
    expect(formatDateTime("2026-12-10T18:22:00Z").endsWith("WIB")).toBe(true)
  })

  it("memformat tanggal tanpa jam", () => {
    expect(formatDate("2026-12-10T18:22:00Z")).toBe("11 Des 2026")
  })

  it("memakai tanda pisah untuk angka yang hilang", () => {
    expect(formatNumber(null)).toBe("-")
    expect(formatNumber(3145.4)).toBe("3.145")
    expect(formatNumber(4.25, 1)).toBe("4,3")
  })

  it("memformat koordinat dengan arah mata angin Indonesia", () => {
    expect(formatCoordinate(-6.102, 105.423)).toBe("6.1020° LS, 105.4230° BT")
    expect(formatCoordinate(null, 1)).toBe("koordinat tidak tersedia")
  })

  it("memformat durasi dan ukuran berkas", () => {
    expect(formatDuration(45)).toBe("45 menit")
    expect(formatDuration(120)).toBe("2 jam")
    expect(formatDuration(95)).toBe("1 jam 35 menit")
    expect(formatBytes(0)).toBe("0 B")
    expect(formatBytes(1536)).toBe("1.5 KB")
  })

  it("menghasilkan waktu relatif berbahasa Indonesia", () => {
    const now = new Date("2026-12-11T00:00:00Z").getTime()
    expect(formatRelative("2026-12-10T23:30:00Z", now)).toContain("30 menit")
    expect(formatRelative("2026-12-08T00:00:00Z", now)).toContain("3 hari")
    expect(formatRelative(null)).toBe("waktu tidak diketahui")
  })

  it("mengonversi input waktu Jakarta bolak-balik", () => {
    const value = jakartaInputValue(new Date("2026-12-11T00:00:00Z"))
    expect(value).toBe("2026-12-11T07:00")
    expect(toIsoFromJakartaInput(value)).toBe("2026-12-11T00:00:00.000Z")
    expect(toIsoFromJakartaInput("")).toBe("")
  })
})
