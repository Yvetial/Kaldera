import { useState } from "react"
import { LogOut, Share2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatDate } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { TrainingDots } from "@/components/account/track-heatmap"
import { toast } from "@/lib/toast-store"
import type { HikeRecord, HikerAccount } from "@/types/api"

function initials(value: string | null | undefined): string {
  const source = (value ?? "").trim()
  if (!source) return "P"
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return source.slice(0, 2).toUpperCase()
}

/** Bagikan ringkasan akun sebagai teks (tanpa gambar, tanpa data posisi). */
async function shareSummary(account: HikerAccount | null, hikes: HikeRecord[], summits: number) {
  const name = account?.display_name ?? "Pendaki KALDERA"
  const text = `${name} di KALDERA — ${hikes.length} pendakian tersinkron, ${summits} gunung di-summit.`
  try {
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ title: "KALDERA — Volcanobo Field Desk", text, url: window.location.origin })
      return
    }
    await navigator.clipboard.writeText(`${text} ${window.location.origin}`)
    toast.success({ title: "Ringkasan disalin", description: "Tempel di aplikasi pesan Anda." })
  } catch {
    // Pengguna membatalkan dialog bagikan: bukan kegagalan.
  }
}

export function AccountHeader({
  account,
  hikes,
  summits,
  now,
  variant,
  onSignOut,
  className,
}: {
  account: HikerAccount | null
  hikes: HikeRecord[]
  summits: number
  now: Date
  variant: "desktop" | "mobile"
  onSignOut: () => void
  className?: string
}) {
  const [sharing, setSharing] = useState(false)
  const name = account?.display_name ?? "Pendaki"

  const avatar = (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-primary font-extrabold text-primary-foreground",
        variant === "desktop" ? "size-16 text-2xl" : "size-16 text-2xl",
      )}
    >
      {initials(name)}
    </span>
  )

  if (variant === "mobile") {
    return (
      <section className={cn("flex flex-col gap-3", className)} aria-label="Profil pendaki">
        <div className="flex items-center gap-4">
          {avatar}
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold">{name}</h2>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{account?.email}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="tabular">{hikes.length}</span> pendakian tersinkron ·{" "}
              <span className="tabular">{summits}</span> gunung di-summit
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="min-h-11 flex-1 rounded-full"
            disabled={sharing}
            onClick={async () => {
              setSharing(true)
              try {
                await shareSummary(account, hikes, summits)
              } finally {
                setSharing(false)
              }
            }}
          >
            <Share2 className="size-4" aria-hidden="true" />
            Bagikan profil
          </Button>
          <Button variant="outline" className="min-h-11 flex-1 rounded-full" onClick={onSignOut}>
            <LogOut className="size-4" aria-hidden="true" />
            Keluar
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section
      className={cn(
        "flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6",
        className,
      )}
      aria-label="Profil pendaki"
    >
      <div className="flex min-w-0 items-center gap-4">
        {avatar}
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold">{name}</h2>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{account?.email}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Anggota sejak {formatDate(account?.created_at)} ·{" "}
            <span className="tabular">{hikes.length}</span> pendakian tersinkron
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 lg:justify-end lg:gap-7">
        <div className="text-left lg:text-center">
          <p className="mb-1.5 text-[0.6875rem] text-muted-foreground">Rutinitas minggu ini</p>
          <TrainingDots hikes={hikes} now={now} className="justify-start lg:justify-center" />
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="min-h-11 rounded-xl px-4"
            disabled={sharing}
            onClick={async () => {
              setSharing(true)
              try {
                await shareSummary(account, hikes, summits)
              } finally {
                setSharing(false)
              }
            }}
          >
            <Share2 className="size-4" aria-hidden="true" />
            Bagikan profil
          </Button>
          <Button variant="outline" className="min-h-11 rounded-xl px-4" onClick={onSignOut}>
            <LogOut className="size-4" aria-hidden="true" />
            Keluar
          </Button>
        </div>
      </div>
    </section>
  )
}
