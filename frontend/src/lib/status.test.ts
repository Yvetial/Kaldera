import { describe, expect, it } from "vitest"
import {
  APP_DISCLAIMER,
  gateLabel,
  hypothermiaLabel,
  hypothermiaSoft,
  hypothermiaTone,
  krbLabel,
  levelMeta,
  weatherMeta,
} from "./status"

describe("level resmi", () => {
  it("memetakan level 1-4 ke warna status", () => {
    expect(levelMeta(1).color).toBe("var(--status-1)")
    expect(levelMeta(4).color).toBe("var(--status-4)")
    expect(levelMeta(2).description).toBe("Waspada")
    expect(levelMeta(3).short).toBe("III")
  })

  it("menghormati label resmi tanpa mengubah level", () => {
    const meta = levelMeta(2, "Level II (Waspada)")
    expect(meta.level).toBe(2)
    expect(meta.description).toBe("Waspada")
    expect(levelMeta(2, "Level II (Waspada)").tone).toBe("level-2")
  })

  it("memakai status tak diketahui untuk level di luar 1-4", () => {
    expect(levelMeta(null).tone).toBe("unknown")
    expect(levelMeta(0).color).toBe("var(--stale)")
  })

  it("tidak pernah menyebut kata aman", () => {
    const text = [APP_DISCLAIMER, levelMeta(1).description, levelMeta(4).description].join(" ").toLowerCase()
    expect(text).not.toContain("aman")
    expect(text).not.toContain("siap berangkat")
  })
})

describe("gate dan KRB", () => {
  it("memberi label jujur untuk gerbang keputusan", () => {
    expect(gateLabel("closed").label).toBe("Tidak ditampilkan sebagai opsi")
    expect(gateLabel("not_evaluable").label).toBe("Tidak dapat dinilai")
    expect(gateLabel("open").label).toContain("data terakhir")
  })

  it("memetakan KRB dan menolak nilai asing", () => {
    expect(krbLabel(0)).toBe("Di luar KRB")
    expect(krbLabel(3)).toBe("KRB III")
    expect(krbLabel(9)).toBe("KRB tidak diketahui")
  })
})

describe("risiko hipotermia", () => {
  it("memakai spektrum biru-ungu, bukan warna status vulkanik", () => {
    expect(hypothermiaTone(0)).toBe("var(--risk-0)")
    expect(hypothermiaTone(3)).toBe("var(--risk-3)")
    expect(hypothermiaSoft(2)).toBe("var(--risk-2-soft)")
    expect(hypothermiaTone(9)).toBe("var(--stale)")
  })

  it("menyebut konteks hipotermia", () => {
    expect(hypothermiaLabel(2)).toBe("Risiko tinggi")
    expect(hypothermiaLabel(0)).toBe("Kewaspadaan rendah")
    expect(hypothermiaLabel(7)).toBe("Tidak diketahui")
  })
})

describe("kelas cuaca", () => {
  it("membedakan tiga kelas dan fallback", () => {
    expect(weatherMeta("mendukung").label).toBe("Mendukung")
    expect(weatherMeta("perlu_waspada").label).toBe("Perlu waspada")
    expect(weatherMeta("kurang_mendukung").label).toBe("Kurang mendukung")
    expect(weatherMeta(null).label).toBe("Belum dinilai")
  })
})
