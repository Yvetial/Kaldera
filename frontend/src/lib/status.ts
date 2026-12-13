import type { Gate } from "@/types/api"

export const MAGMA_SOURCE = "MAGMA Indonesia, PVMBG"
export const APP_DISCLAIMER =
  "KALDERA bukan kanal peringatan resmi PVMBG. Selalu cocokkan dengan MAGMA dan arahan pengelola."

export type LevelMeta = {
  level: number
  short: string
  tone: "level-1" | "level-2" | "level-3" | "level-4" | "unknown"
  color: string
  soft: string
  on: string
  /** Varian terang untuk teks/titik di atas foto gelap (kontras ≥ 4,5:1). */
  onPhoto: string
  description: string
}

const LEVELS: Record<number, LevelMeta> = {
  1: {
    level: 1,
    short: "I",
    tone: "level-1",
    color: "var(--status-1)",
    soft: "var(--status-1-soft)",
    on: "#111827",
    onPhoto: "#4ade80",
    description: "Normal",
  },
  2: {
    level: 2,
    short: "II",
    tone: "level-2",
    color: "var(--status-2)",
    soft: "var(--status-2-soft)",
    on: "#111827",
    onPhoto: "#fbbf24",
    description: "Waspada",
  },
  3: {
    level: 3,
    short: "III",
    tone: "level-3",
    color: "var(--status-3)",
    soft: "var(--status-3-soft)",
    on: "#111827",
    onPhoto: "#fb923c",
    description: "Siaga",
  },
  4: {
    level: 4,
    short: "IV",
    tone: "level-4",
    color: "var(--status-4)",
    soft: "var(--status-4-soft)",
    on: "#ffffff",
    onPhoto: "#f87171",
    description: "Awas",
  },
}

const UNKNOWN_LEVEL: LevelMeta = {
  level: 0,
  short: "?",
  tone: "unknown",
  color: "var(--stale)",
  soft: "var(--stale-soft)",
  on: "#ffffff",
  onPhoto: "#cbd5e1",
  description: "Level tidak diketahui",
}

/** Warna level untuk elemen SVG (mis. penanda peta) di luar kelas Tailwind. */
export function levelColor(level: number | null | undefined): string {
  return levelMeta(level).color
}

export function levelMeta(level: number | null | undefined, label?: string | null): LevelMeta {
  const base = (level && LEVELS[level]) || UNKNOWN_LEVEL
  if (!label) return base
  return { ...base, description: label.replace(/^Level\s+[IV]+\s*/i, "").replace(/[()]/g, "") }
}

export type WeatherClassMeta = {
  key: string
  label: string
  tone: "support" | "caution" | "poor" | "unknown"
  color: string
}

const WEATHER_CLASSES: Record<string, WeatherClassMeta> = {
  mendukung: {
    key: "mendukung",
    label: "Mendukung",
    tone: "support",
    color: "var(--status-1)",
  },
  perlu_waspada: {
    key: "perlu_waspada",
    label: "Perlu waspada",
    tone: "caution",
    color: "var(--status-2)",
  },
  kurang_mendukung: {
    key: "kurang_mendukung",
    label: "Kurang mendukung",
    tone: "poor",
    color: "var(--status-3)",
  },
}

export function weatherMeta(value: string | null | undefined): WeatherClassMeta {
  if (value && WEATHER_CLASSES[value]) return WEATHER_CLASSES[value]
  return {
    key: "unknown",
    label: "Belum dinilai",
    tone: "unknown",
    color: "var(--muted-foreground)",
  }
}

const GATE_LABELS: Record<Gate["status"], { label: string; tone: string }> = {
  closed: { label: "Tidak ditampilkan sebagai opsi", tone: "closed" },
  open_requires_ack: { label: "Terbuka dengan pembacaan wajib", tone: "ack" },
  open: { label: "Terbuka pada data terakhir", tone: "open" },
  not_evaluable: { label: "Tidak dapat dinilai", tone: "unknown" },
  not_evaluated: { label: "Belum dinilai", tone: "unknown" },
}

export function gateLabel(status: Gate["status"]): { label: string; tone: string } {
  return GATE_LABELS[status] ?? GATE_LABELS.not_evaluable
}

const KRB_LABELS = ["Di luar KRB", "KRB I", "KRB II", "KRB III"] as const

export function krbLabel(level: number | null | undefined): string {
  if (level === null || level === undefined || level < 0 || level > 3) return "KRB tidak diketahui"
  return KRB_LABELS[level]
}

export function krbColor(level: number): string {
  return `var(--krb-${Math.min(3, Math.max(0, level))})`
}

export function hypothermiaLabel(code: number): string {
  return (
    ["Kewaspadaan rendah", "Kewaspadaan sedang", "Risiko tinggi", "Risiko ekstrem"][code] ??
    "Tidak diketahui"
  )
}

export function hypothermiaTone(code: number): string {
  return ["var(--risk-0)", "var(--risk-1)", "var(--risk-2)", "var(--risk-3)"][code] ?? "var(--stale)"
}

/** Warna teks risiko; versi `-ink` dijaga kontras AA di atas kartu. */
export function hypothermiaInk(code: number): string {
  return ["var(--risk-0-ink)", "var(--risk-1-ink)", "var(--risk-2-ink)", "var(--risk-3-ink)"][code] ?? "var(--stale-ink)"
}

export function hypothermiaSoft(code: number): string {
  return ["var(--risk-0-soft)", "var(--risk-1-soft)", "var(--risk-2-soft)", "var(--risk-3-soft)"][code] ?? "var(--stale-soft)"
}
