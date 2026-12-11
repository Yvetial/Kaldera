import { Link } from "react-router-dom"
import { AlertTriangle, ShieldAlert, Waves } from "lucide-react"
import { cn } from "@/lib/utils"
import { levelMeta } from "@/lib/status"
import type { VolcanoSummary } from "@/types/api"

export function LevelBadge({
  level,
  label,
  size = "md",
  showLevelNumber = true,
}: {
  level: number
  label: string
  size?: "sm" | "md"
  showLevelNumber?: boolean
}) {
  const meta = levelMeta(level, label)
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        size === "sm" ? "min-h-6 px-2 text-[0.6875rem]" : "min-h-7 px-2.5 text-xs",
      )}
      style={{
        borderColor: meta.color,
        backgroundColor: meta.color,
        color: meta.on,
      }}
    >
      <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: meta.color }} />
      {showLevelNumber ? `Level ${meta.short}` : null}
      <span className="text-muted-foreground">·</span>
      <span>{meta.description}</span>
    </span>
  )
}

export function LevelLegend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-white/70", className)}>
      {[1, 2, 3, 4].map((level) => {
        const meta = levelMeta(level)
        return (
          <li key={level} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: meta.color }} />
            Level {meta.short} — {meta.description}
          </li>
        )
      })}
    </ul>
  )
}

export function LevelNotice({ level, label }: { level: number; label: string }) {
  if (level < 3) return null
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-status-4/45 bg-status-4/8 px-3 py-2.5 text-sm">
      <ShieldAlert className="mt-0.5 size-4 shrink-0 text-status-4" aria-hidden="true" />
      <p>
        Status resmi saat ini <strong>{label}</strong>. KALDERA tidak menampilkan jalur sebagai opsi
        perjalanan pada level ini; baca rekomendasi resmi di panel status.
      </p>
    </div>
  )
}

export function StaleDot({ stale }: { stale: boolean }) {
  if (!stale) return null
  return (
    <span className="inline-flex items-center gap-1 text-[0.6875rem] text-muted-foreground">
      <AlertTriangle className="size-3" aria-hidden="true" />
      snapshot lama
    </span>
  )
}

export function VolcanoRow({ volcano, trailCount }: { volcano: VolcanoSummary; trailCount: number }) {
  const meta = levelMeta(volcano.level, volcano.level_label)
  return (
    <Link
      to={`/gunung/${volcano.code}`}
      className="group flex items-center gap-3 rounded-lg border border-transparent px-2.5 py-2 hover:border-border hover:bg-card"
    >
      <span
        aria-hidden="true"
        className="h-8 w-1 shrink-0 rounded-full"
        style={{ backgroundColor: meta.color }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{volcano.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {volcano.province ?? "Provinsi tidak tersedia"} ·{" "}
          {trailCount > 0 ? `${trailCount} jalur` : "Belum ada data jalur"}
        </span>
      </span>
      <span className="shrink-0 font-mono text-[0.6875rem] text-muted-foreground">L{meta.short}</span>
    </Link>
  )
}

export function HazardChip({ kind }: { kind: "gempa" | "gerakan" | "vona" }) {
  const map = {
    gempa: { label: "Gempa", icon: Waves },
    gerakan: { label: "Gerakan tanah", icon: Waves },
    vona: { label: "VONA", icon: AlertTriangle },
  } as const
  const item = map[kind]
  const Icon = item.icon
  return (
    <span className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[0.625rem] text-muted-foreground">
      <Icon className="size-3" aria-hidden="true" />
      {item.label}
    </span>
  )
}
