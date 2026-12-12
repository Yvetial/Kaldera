import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import { BrandMark } from "@/components/shared/brand"

export type BrandRect = { left: number; top: number; width: number; height: number }

/**
 * Logo KALDERA tampil pada ukuran yang sama di semua tempat (rail, top bar,
 * laci menu). Ukuran berbeda dulu membuat logo Beranda terlihat lebih besar
 * dan melompat saat berpindah tab.
 */
export const BRAND_SLOT_SIZE = "size-9"
export const BRAND_SIZE_PX = 36
export type BrandSlotId = "rail" | "topbar"

type Reporter = (id: BrandSlotId, rect: BrandRect) => void

const BrandSlotContext = createContext<Reporter | null>(null)

export function BrandSlotProvider({ children, report }: { children: ReactNode; report: Reporter }) {
  return <BrandSlotContext.Provider value={report}>{children}</BrandSlotContext.Provider>
}

/**
 * Posisi tata letak tanpa transform. Saat transisi rail/top bar, induknya masih
 * bergerak (translate), jadi getBoundingClientRect ikut bergeser; offsetLeft/Top
 * memberi posisi akhir yang stabil untuk tujuan animasi logo.
 */
function layoutRect(element: HTMLElement): BrandRect {
  let left = 0
  let top = 0
  let node: HTMLElement | null = element
  while (node) {
    left += node.offsetLeft
    top += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return { left, top, width: element.offsetWidth, height: element.offsetHeight }
}

/**
 * Tempat logo KALDERA berhenti. Di desktop isinya kosong karena logo digambar
 * sekali oleh AppShell lalu dianimasikan antar-slot; di ponsel slot ini tetap
 * menampilkan logo karena tidak ada rail.
 */
export function BrandSlot({ id, size, className }: { id: BrandSlotId; size: string; className?: string }) {
  const report = useContext(BrandSlotContext)
  const ref = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const element = ref.current
    if (!element || !report) return
    const send = () => {
      if (element.offsetWidth === 0 || element.offsetHeight === 0) return
      report(id, layoutRect(element))
    }
    send()
    const observer = new ResizeObserver(send)
    observer.observe(element)
    window.addEventListener("resize", send)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", send)
    }
  }, [id, report])

  return (
    <span ref={ref} aria-hidden="true" className={cn("block", size, className)}>
      <BrandMark className="size-full lg:hidden" />
    </span>
  )
}
