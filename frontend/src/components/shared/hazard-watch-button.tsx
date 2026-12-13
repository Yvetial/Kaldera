import { Bell, BellRing } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  disableHazardWatch,
  enableHazardWatch,
  useHazardWatchStatus,
} from "@/hooks/use-hazard-watch"

/**
 * Sakelar peringatan berbasis posisi. Nonaktif bawaan karena butuh izin lokasi
 * dan (opsional) izin notifikasi sistem.
 */
export function HazardWatchButton({ variant = "icon" }: { variant?: "icon" | "row" }) {
  const { enabled, supported } = useHazardWatchStatus()
  const Icon = enabled ? BellRing : Bell
  const toggle = () => {
    if (enabled) disableHazardWatch()
    else enableHazardWatch()
  }

  if (variant === "row") {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={!supported}
        aria-pressed={enabled}
        className={cn(
          "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm",
          enabled ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60",
          !supported && "opacity-50",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block">Peringatan posisi</span>
          <span className="block text-[0.625rem] text-sidebar-foreground/55">
            {supported ? (enabled ? "Aktif · gempa dan status gunung di sekitar Anda" : "Nonaktif") : "Lokasi tidak tersedia"}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "h-5 w-9 shrink-0 rounded-full border transition-colors",
            enabled ? "border-primary/60 bg-primary/30" : "border-sidebar-border bg-sidebar",
          )}
        >
          <span
            className={cn(
              "block size-4 translate-y-px rounded-full transition-transform",
              enabled ? "translate-x-4 bg-primary" : "translate-x-px bg-sidebar-foreground/40",
            )}
          />
        </span>
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!supported}
      aria-pressed={enabled}
      aria-label={
        enabled ? "Matikan peringatan posisi (aktif)" : "Nyalakan peringatan posisi (nonaktif)"
      }
      title="Peringatan posisi"
      className={cn(
        "relative flex size-10 items-center justify-center rounded-lg hover:bg-sidebar-accent",
        enabled ? "text-primary" : "text-sidebar-foreground/70 hover:text-sidebar-foreground",
        !supported && "opacity-40",
      )}
    >
      <Icon className="size-4.5" aria-hidden="true" />
      {enabled ? (
        <span aria-hidden="true" className="absolute right-2 top-2 size-1.5 rounded-full bg-primary" />
      ) : null}
    </button>
  )
}