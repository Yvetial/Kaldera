import { Box, Map as MapIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Pemilih tampilan peta 2D/3D. Satu komponen untuk semua halaman agar ukuran
 * kedua tombol selalu sama (64×44 px) dan tidak menggeser deretan kontrol lain
 * saat label aktif berubah.
 */
export function MapViewToggle({
  view,
  onChange,
  disabled = false,
  label = "Tampilan peta",
  className,
}: {
  view: "2d" | "3d"
  onChange: (next: "2d" | "3d") => void
  disabled?: boolean
  label?: string
  className?: string
}) {
  const options = [
    { value: "2d" as const, text: "2D", Icon: MapIcon },
    { value: "3d" as const, text: "3D", Icon: Box },
  ]

  return (
    <div
      className={cn("inline-flex items-center gap-0.5 rounded-md border border-border p-0.5", className)}
      role="group"
      aria-label={label}
    >
      {options.map(({ value, text, Icon }) => {
        const active = view === value
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            disabled={value === "3d" && disabled}
            onClick={() => onChange(value)}
            className={cn(
              "inline-flex min-h-11 w-16 items-center justify-center gap-1.5 rounded text-[0.6875rem] font-semibold disabled:opacity-45",
              active
                ? "bg-secondary font-bold text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" aria-hidden="true" />
            {text}
          </button>
        )
      })}
    </div>
  )
}