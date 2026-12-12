import { useCallback, useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { X } from "lucide-react"
import { BrandMark } from "@/components/shared/brand"

const STORAGE_KEY = "kaldera.intro-seen.v1"

function hasSeenIntro() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1"
  } catch {
    return false
  }
}

export function FirstVisitIntro() {
  const [open, setOpen] = useState(() => !hasSeenIntro())
  const [failed, setFailed] = useState(false)

  const close = useCallback(() => {
    setOpen(false)
    try {
      localStorage.setItem(STORAGE_KEY, "1")
    } catch {
      /* mode privat: intro tetap tidak diulang pada sesi ini */
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [open, close])

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Sambutan KALDERA"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black"
        >
          {failed ? (
            <div className="flex flex-col items-center gap-3 text-white">
              <BrandMark className="size-20" />
              <p className="text-sm tracking-[0.3em] text-white/70">KALDERA</p>
            </div>
          ) : (
            <video
              className="size-full object-cover"
              src="/media/pertama-akses.mp4"
              autoPlay
              muted
              playsInline
              preload="auto"
              aria-hidden="true"
              onEnded={close}
              onError={() => setFailed(true)}
            />
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/80 to-transparent" />
          <div className="absolute bottom-5 left-5 flex items-center gap-2.5 text-white">
            <BrandMark className="size-8" />
            <span className="text-sm font-semibold tracking-[0.18em]">KALDERA</span>
          </div>
          <button
            type="button"
            onClick={close}
            className="absolute right-4 top-4 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/25 bg-black/40 px-3 text-xs font-medium text-white backdrop-blur hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <X className="size-3.5" aria-hidden="true" />
            Lewati
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
