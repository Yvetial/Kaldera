import { useState } from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Link } from "react-router-dom"
import { ChevronDown, CircleCheck, Info, OctagonAlert, TriangleAlert, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { dismissToast, holdToast, useToasts } from "@/lib/toast-store"
import { useMediaQuery } from "@/hooks/use-media-query"
import type { ToastItem } from "@/lib/toast-store"

/**
 * Tumpukan notifikasi sementara.
 *
 * Hanya kartu terbaru yang tampil penuh; kartu lain mengintip di BELAKANGNYA
 * (bukan menumpuk ke atas sehingga menutupi layar). Tombol "+N notifikasi lain"
 * membuka tumpukan bila isinya perlu dibaca semua. Notifikasi dengan isi yang
 * sama digabung oleh `pushToast`, jadi peringatan berulang tidak menumpuk.
 * `role="alert"` hanya untuk pesan mendesak.
 */
const TONE = {
  info: { icon: Info, accent: "border-l-primary", iconClass: "text-primary", role: "status" as const },
  success: { icon: CircleCheck, accent: "border-l-status-1", iconClass: "text-status-1", role: "status" as const },
  warning: { icon: TriangleAlert, accent: "border-l-status-2", iconClass: "text-status-2", role: "status" as const },
  danger: { icon: OctagonAlert, accent: "border-l-status-4", iconClass: "text-status-4", role: "alert" as const },
}

const MOBILE_VISIBLE = 2
const DESKTOP_VISIBLE = 3
/** Tinggi bagian kartu belakang yang terlihat (px). */
const PEEK = 12

export function Toaster() {
  const all = useToasts()
  const reduced = useReducedMotion()
  const isDesktop = useMediaQuery("(min-width: 640px)")
  const [expanded, setExpanded] = useState(false)

  const list = all.slice(-(isDesktop ? DESKTOP_VISIBLE : MOBILE_VISIBLE)).reverse()
  const [front, ...behind] = list
  const stacked = behind.length > 0 && !expanded

  return (
    <div
      role="region"
      aria-label="Notifikasi"
      className={cn(
        "pointer-events-none fixed z-40 flex flex-col gap-1.5",
        // Berjangkar di bawah bilah atas; tumpukan tumbuh ke bawah, bukan ke atas.
        isDesktop ? "right-4 top-4 w-[26rem]" : "inset-x-2 top-[4.25rem]",
        "max-h-[calc(100dvh-6rem)] overflow-hidden",
      )}
    >
      {stacked ? (
        <div className="relative" style={{ paddingBottom: behind.length * PEEK }}>
          {front ? (
            <div className="relative z-10">
              <ToastCard item={front} isDesktop={isDesktop} reduced={reduced} />
            </div>
          ) : null}
          {behind.map((item, index) => {
            const depth = index + 1
            return (
              <div
                key={item.id}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 origin-top"
                style={{
                  top: depth * PEEK,
                  // Tinggi mengikuti kartu depan + ruang intip, jadi tepi
                  // bawah kartu belakang benar-benar terlihat di bawahnya.
                  height: `calc(100% - ${depth * PEEK}px)`,
                  transform: `scale(${1 - depth * 0.03})`,
                  opacity: Math.max(0.35, 0.9 - depth * 0.3),
                }}
              >
                <ToastCard item={item} isDesktop={isDesktop} reduced={reduced} muted />
              </div>
            )
          })}
        </div>
      ) : (
        <AnimatePresence initial={false}>
          {list.map((item) => (
            <ToastCard key={item.id} item={item} isDesktop={isDesktop} reduced={reduced} />
          ))}
        </AnimatePresence>
      )}

      {behind.length ? (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="pointer-events-auto mx-auto flex min-h-11 items-center gap-1 rounded-full border border-border bg-card px-3 text-[0.625rem] font-medium text-muted-foreground shadow-[0_10px_24px_-16px_rgba(2,8,16,0.6)] hover:text-foreground"
        >
          <ChevronDown
            className={cn("size-3.5 transition-transform", expanded && "rotate-180")}
            aria-hidden="true"
          />
          {expanded ? "Rapikan tumpukan" : `+${behind.length} notifikasi lain`}
        </button>
      ) : null}
    </div>
  )
}

function ToastCard({
  item,
  isDesktop,
  reduced,
  muted = false,
}: {
  item: ToastItem
  isDesktop: boolean
  reduced: boolean | null
  /** Kartu belakang: tidak bisa difokus/ditutup, hanya siluet. */
  muted?: boolean
}) {
  const tone = TONE[item.tone]
  const Icon = tone.icon
  return (
    <motion.div
      role={muted ? undefined : tone.role}
      aria-live={muted ? undefined : item.tone === "danger" ? "assertive" : "polite"}
      initial={reduced || muted ? false : { opacity: 0, y: isDesktop ? 12 : -8, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: isDesktop ? 8 : -6, transition: { duration: 0.14 } }}
      transition={{ duration: reduced ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={muted ? undefined : () => holdToast(item.id, true)}
      onMouseLeave={muted ? undefined : () => holdToast(item.id, false)}
      onFocus={muted ? undefined : () => holdToast(item.id, true)}
      onBlur={muted ? undefined : () => holdToast(item.id, false)}
      {...(muted ? { inert: true } : {})}
      className={cn(
        "flex items-start gap-2 rounded-lg border border-l-[3px] border-border bg-card text-card-foreground shadow-[0_12px_32px_-16px_rgba(2,8,16,0.6)]",
        muted ? "pointer-events-none h-full select-none" : "pointer-events-auto",
        isDesktop ? "rounded-xl border-l-4 p-3" : "p-2 pr-1.5",
        tone.accent,
      )}
    >
      <Icon
        className={cn("shrink-0", isDesktop ? "mt-0.5 size-4" : "mt-0.5 size-3.5", tone.iconClass)}
        aria-hidden="true"
      />
      <div className={cn("min-w-0 flex-1", isDesktop ? "space-y-0.5" : "space-y-px")}>
        <p
          className={cn(
            "font-semibold leading-snug",
            isDesktop ? "text-[0.8125rem]" : "line-clamp-2 text-[0.75rem]",
            muted && "line-clamp-1",
          )}
        >
          {item.title}
        </p>
        {muted ? null : (
          <>
            {item.description ? (
              <p
                className={cn(
                  "leading-relaxed text-muted-foreground",
                  isDesktop ? "text-[0.75rem]" : "line-clamp-2 text-[0.6875rem]",
                )}
              >
                {item.description}
              </p>
            ) : null}
            {item.meta ? (
              <p
                className={cn(
                  "text-muted-foreground/90",
                  isDesktop ? "text-[0.625rem]" : "line-clamp-1 text-[0.5625rem]",
                )}
              >
                {item.meta}
              </p>
            ) : null}
            {item.action ? (
              <Link
                to={item.action.href}
                onClick={() => dismissToast(item.id)}
                className={cn(
                  "inline-block font-medium text-primary-ink underline decoration-dotted underline-offset-2",
                  isDesktop ? "pt-0.5 text-[0.75rem]" : "text-[0.6875rem]",
                )}
              >
                {item.action.label}
              </Link>
            ) : null}
          </>
        )}
      </div>
      {muted ? null : (
        <button
          type="button"
          onClick={() => dismissToast(item.id)}
          aria-label="Tutup notifikasi"
          className={cn(
            "flex shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground",
            isDesktop ? "-m-1 size-11" : "-m-0.5 size-9",
          )}
        >
          <X className={isDesktop ? "size-4" : "size-3.5"} aria-hidden="true" />
        </button>
      )}
    </motion.div>
  )
}