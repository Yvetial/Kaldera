import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Link } from "react-router-dom"
import { CircleCheck, Info, OctagonAlert, TriangleAlert, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { dismissToast, holdToast, useToasts } from "@/lib/toast-store"

/**
 * Tumpukan notifikasi sementara. Maksimal tiga tampil sekaligus, menahan
 * hitung mundur saat disorot, dan memakai `role="alert"` hanya untuk peringatan
 * yang mendesak agar pembaca layar tidak dibanjiri.
 */
const TONE = {
  info: { icon: Info, accent: "border-l-primary", iconClass: "text-primary", role: "status" as const },
  success: { icon: CircleCheck, accent: "border-l-status-1", iconClass: "text-status-1", role: "status" as const },
  warning: { icon: TriangleAlert, accent: "border-l-status-2", iconClass: "text-status-2", role: "status" as const },
  danger: { icon: OctagonAlert, accent: "border-l-status-4", iconClass: "text-status-4", role: "alert" as const },
}

export function Toaster() {
  const toasts = useToasts()
  const reduced = useReducedMotion()

  return (
    <div
      role="region"
      aria-label="Notifikasi"
      className="pointer-events-none fixed inset-x-3 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-[70] flex flex-col gap-2 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[26rem]"
    >
      <AnimatePresence initial={false}>
        {toasts.map((item) => {
          const tone = TONE[item.tone]
          const Icon = tone.icon
          return (
            <motion.div
              key={item.id}
              role={tone.role}
              aria-live={item.tone === "danger" ? "assertive" : "polite"}
              initial={reduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16 } }}
              transition={{ duration: reduced ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              onMouseEnter={() => holdToast(item.id, true)}
              onMouseLeave={() => holdToast(item.id, false)}
              onFocus={() => holdToast(item.id, true)}
              onBlur={() => holdToast(item.id, false)}
              className={cn(
                "pointer-events-auto flex items-start gap-2.5 rounded-xl border border-l-4 border-border bg-card p-3 text-card-foreground shadow-[0_16px_40px_-16px_rgba(2,8,16,0.55)]",
                tone.accent,
              )}
            >
              <Icon className={cn("mt-0.5 size-4 shrink-0", tone.iconClass)} aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-[0.8125rem] font-semibold leading-snug">{item.title}</p>
                {item.description ? (
                  <p className="text-[0.75rem] leading-relaxed text-muted-foreground">{item.description}</p>
                ) : null}
                {item.meta ? <p className="text-[0.625rem] text-muted-foreground/90">{item.meta}</p> : null}
                {item.action ? (
                  <Link
                    to={item.action.href}
                    onClick={() => dismissToast(item.id)}
                    className="inline-block pt-0.5 text-[0.75rem] font-medium text-primary-ink underline decoration-dotted underline-offset-2"
                  >
                    {item.action.label}
                  </Link>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(item.id)}
                aria-label="Tutup notifikasi"
                className="-m-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}