import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { DemoModeBanner, OfflineBadge, StaleBanner } from "./notices"

describe("banner status", () => {
  it("banner demo selalu menyebut data contoh", () => {
    const html = renderToStaticMarkup(<DemoModeBanner visible />)
    expect(html).toContain("Mode demo")
    expect(html).toContain("bukan data terkini")
  })

  it("banner demo tidak dirender saat data langsung", () => {
    expect(renderToStaticMarkup(<DemoModeBanner visible={false} />)).toBe("")
  })

  it("banner stale menampilkan waktu sumber dan tombol muat ulang", () => {
    const html = renderToStaticMarkup(
      <StaleBanner stale fetchedAt="2026-12-10T18:22:00Z" sourceTime="2026-12-09" onRefresh={() => {}} />,
    )
    expect(html).toContain("bukan data terkini")
    expect(html).toContain("waktu data resmi")
    expect(html).toContain("Muat ulang")
  })

  it("banner stale tidak muncul untuk data segar", () => {
    expect(renderToStaticMarkup(<StaleBanner stale={false} />)).toBe("")
  })

  it("badge offline menyatakan koneksi terputus", () => {
    expect(renderToStaticMarkup(<OfflineBadge online={false} />)).toContain("Offline")
  })
})
