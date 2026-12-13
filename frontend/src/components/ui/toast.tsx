import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Link } from "react-router-dom"
import { CircleCheck, Info, OctagonAlert, TriangleAlert, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { dismissToast, holdToast, useToasts } from "@/lib/toast-store"
import { useMediaQuery } from "@/hooks/use-media-query"

/**
 * Tumpukan notifikasi sementara.
 *
 * Keduanya menempel di bawah bilah atas dan bertumpuk KE BAWAH (tidak tumbuh ke
 * atas menutupi layar): yang terbaru di paling atas, maksimal dua kartu ringkas
 * di ponsel dan tiga di desktop. Notifikasi dengan judul sama digabung oleh
 * `pushToast`, jadi peringatan berulang tidak menumpuk. `role="alert"` hanya
 * untuk pesan mendesak.
 */
const TONE = {
  info: { icon: Info, accent: "border-l-primary", iconClass: "text-primary", role: "status" as const },
  success: { icon: CircleCheck, accent: "border-l-status-1", iconClass: "text-status-1", role: "status" as const },
  warning: { icon: TriangleAlert, accent: "border-l-status-2", iconClass: "text-status-2", role: "status" as const },
  danger: { icon: OctagonAlert, accent: "border-l-status-4", iconClass: "text-status-4", role: "alert" as const },
}

const MOBILE_VISIBLE = 2
const DESKTOP_VISIBLE = 3

export function Toaster() {
  const all = useToasts()
  const reduced = useReducedMotion()
  const isDesktop = useMediaQuery("(min-width: 640px)")
  // Yang terbaru selalu di paling atas; kartu lama turun, bukan naik ke atas.
  const toasts = all.slice(-(isDesktop ? DESKTOP_VISIBLE : MOBILE_VISIBLE)).reverse()

  return (
    <div
      role="region"
      aria-label="Notifikasi"
      className={cn(
        "pointer-events-none fixed flex flex-col gap-1.5",
        // Di bawah bilah atas (ponsel) atau di bawah tepi atas (desktop), lalu
        // tumbuh ke bawah sehingga tidak menutupi bagian tengah layar.
        isDesktop ? "right-4 top-4 w-[26rem]" : "inset-x-2 top-[4.25rem]",
        "z-40 max-h-[calc(100dvh-6rem)] overflow-hidden",
      )}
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
              initial={reduced ? false : { opacity: 0, y: isDesktop ? 12 : -8, scale: 0.99 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: isDesktop ? 8 : -6, transition: { duration: 0.14 } }}
              transition={{ duration: reduced ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              onMouseEnter={() => holdToast(item.id, true)}
              onMouseLeave={() => holdToast(item.id, false)}
              onFocus={() => holdToast(item.id, true)}
              onBlur={() => holdToast(item.id, false)}
              className={cn(
                "pointer-events-auto flex items-start gap-2 rounded-lg border border-l-[3px] border-border bg-card text-card-foreground shadow-[0_12px_32px_-16px_rgba(2,8,16,0.6)]",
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
                  )}
                >
                  {item.title}
                </p>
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
              </div>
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
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
