import { useEffect, useId, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  Bell,
  BellRing,
  CheckCheck,
  CircleAlert,
  Info,
  OctagonAlert,
  TriangleAlert,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { formatRelative } from "@/lib/format"
import {
  clearNotifications,
  markAllRead,
  markRead,
  unreadCount,
  useNotifications,
  useZoneReport,
} from "@/lib/notification-center"
import { disableHazardWatch, enableHazardWatch, useHazardWatchStatus } from "@/hooks/use-hazard-watch"

const TONE_ICON = {
  info: Info,
  success: CheckCheck,
  warning: TriangleAlert,
  danger: OctagonAlert,
}

const TONE_COLOR = {
  info: "text-primary",
  success: "text-status-1",
  warning: "text-status-2",
  danger: "text-status-4",
}

const MAX_LIST = 6

/**
 * Lonceng notifikasi: dropdown berisi peringatan terbaru dengan status
 * dibaca/belum. Tidak berpindah halaman saat diklik; hanya tautan "Lihat
 * semua" yang membuka tab peringatan.
 */
export function NotificationBell({
  className,
  variant = "chrome",
  align = "end",
}: {
  className?: string
  /** `map` = ikon putih di atas peta beranda. */
  variant?: "chrome" | "map"
  /** `start` membuka panel ke kanan-atas (rail 68 px di tepi kiri layar). */
  align?: "start" | "end"
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const wrapper = useRef<HTMLDivElement>(null)
  const notifications = useNotifications()
  const zone = useZoneReport()
  const watch = useHazardWatchStatus()
  const reduced = useReducedMotion()
  const unread = unreadCount(notifications)
  const latest = notifications.slice(0, MAX_LIST)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent | TouchEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  return (
    <div ref={wrapper} className={cn("relative", className)}>
      <button
        type="button"
        aria-label={unread ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "relative flex size-10 items-center justify-center rounded-lg",
          variant === "map"
            ? "text-white/65 hover:bg-white/8 hover:text-white"
            : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground",
        )}
      >
        {watch.enabled ? (
          <BellRing className="size-4.5" aria-hidden="true" />
        ) : (
          <Bell className="size-4.5" aria-hidden="true" />
        )}
        {unread ? (
          <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[0.5rem] font-bold leading-4 text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            id={panelId}
            role="dialog"
            aria-label="Pusat notifikasi"
            initial={reduced ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              "z-[75] overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-[0_20px_50px_-20px_rgba(2,8,16,0.6)]",
              align === "start"
                ? // Rail 68 px di tepi kiri: panel tumbuh ke kanan, tepat di atas tombol.
                  "absolute left-0 w-[min(21rem,calc(100vw-5rem))] bottom-12"
                : // Ponsel: menempel lebar layar di bawah bilah atas; desktop: di bawah lonceng.
                  "fixed inset-x-2 top-[4.25rem] sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[21rem]",
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
              <p className="text-xs font-semibold">Notifikasi</p>
              {unread ? (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="rounded px-1.5 py-1 text-[0.6875rem] text-muted-foreground hover:text-foreground"
                >
                  Tandai dibaca
                </button>
              ) : null}
            </div>

            {zone ? (
              <div
                className={cn(
                  "flex items-start gap-2 border-b border-border px-3 py-2",
                  zone.state === "inside" ? "bg-status-2/10" : "bg-muted/40",
                )}
              >
                <CircleAlert
                  className={cn(
                    "mt-0.5 size-3.5 shrink-0",
                    zone.state === "inside" ? "text-status-2" : "text-muted-foreground",
                  )}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-[0.6875rem] font-medium leading-snug">{zone.text}</p>
                  <p className="mt-0.5 text-[0.625rem] leading-relaxed text-muted-foreground">
                    {zone.disclaimer} · dinilai{" "}
                    {formatRelative(new Date(zone.evaluated_at).toISOString())}
                  </p>
                </div>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => (watch.enabled ? disableHazardWatch() : enableHazardWatch())}
              aria-pressed={watch.enabled}
              disabled={!watch.supported}
              className="flex min-h-11 w-full items-center justify-between gap-2 border-b border-border px-3 py-2 text-left disabled:opacity-50"
            >
              <span className="min-w-0">
                <span className="block text-[0.6875rem] font-medium">
                  Peringatan posisi {watch.enabled ? "aktif" : "nonaktif"}
                </span>
                <span className="block truncate text-[0.625rem] text-muted-foreground">
                  {watch.error
                    ? watch.error
                    : watch.supported
                      ? "Gempa & status gunung di sekitar Anda, juga saat app tertutup."
                      : "Lokasi tidak tersedia di perangkat ini."}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  "h-5 w-9 shrink-0 rounded-full border transition-colors",
                  watch.enabled ? "border-primary/60 bg-primary/30" : "border-border bg-muted",
                )}
              >
                <span
                  className={cn(
                    "block size-4 translate-y-px rounded-full transition-transform",
                    watch.enabled ? "translate-x-4 bg-primary" : "translate-x-px bg-muted-foreground/50",
                  )}
                />
              </span>
            </button>

            {latest.length ? (
              <ul className="max-h-[min(60vh,22rem)] divide-y divide-border overflow-y-auto">
                {latest.map((item) => {
                  const Icon = TONE_ICON[item.tone]
                  return (
                    <li key={item.key}>
                      <Link
                        to={item.href ?? "/peringatan"}
                        onClick={() => {
                          markRead(item.key)
                          setOpen(false)
                        }}
                        className={cn(
                          "flex min-h-12 items-start gap-2.5 px-3 py-2.5 hover:bg-accent/60",
                          !item.read && "bg-primary/[0.045]",
                        )}
                      >
                        <Icon
                          className={cn("mt-0.5 size-3.5 shrink-0", TONE_COLOR[item.tone])}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start gap-1.5">
                            <span
                              className={cn(
                                "line-clamp-2 text-[0.75rem] leading-snug",
                                item.read ? "text-muted-foreground" : "font-medium",
                              )}
                            >
                              {item.title}
                            </span>
                            {item.read ? null : (
                              <span
                                aria-label="Belum dibaca"
                                className="mt-1 size-1.5 shrink-0 rounded-full bg-primary"
                              />
                            )}
                          </span>
                          {item.meta ? (
                            <span className="mt-0.5 block truncate text-[0.625rem] text-muted-foreground">
                              {item.meta}
                            </span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <div className="px-3 py-6 text-center">
                <Bell className="mx-auto size-5 text-muted-foreground" aria-hidden="true" />
                <p className="mt-2 text-xs font-medium">Belum ada notifikasi</p>
                <p className="mt-1 text-[0.6875rem] leading-relaxed text-muted-foreground">
                  Nyalakan peringatan posisi agar KALDERA memberi tahu gempa dan perubahan status
                  gunung di sekitar Anda.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
              <Link
                to="/peringatan"
                onClick={() => setOpen(false)}
                className="text-[0.6875rem] font-medium text-primary-ink underline decoration-dotted underline-offset-2"
              >
                Lihat semua peringatan
              </Link>
              {notifications.length ? (
                <button
                  type="button"
                  onClick={clearNotifications}
                  className="flex items-center gap-1 rounded px-1.5 py-1 text-[0.6875rem] text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3" aria-hidden="true" />
                  Bersihkan
                </button>
              ) : null}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}