import { AlertTriangle, Check, CloudRain, Minus, Wind } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatTime } from "@/lib/format"
import { weatherMeta } from "@/lib/status"
import type { WeatherHour, WeatherPayload } from "@/types/api"

const POSITION_LABELS: Record<string, string> = {
  basecamp: "Basecamp",
  midpoint: "Titik tengah",
  summit: "Puncak",
  tengah: "Titik tengah",
  puncak: "Puncak",
}

function HourIcon({ value }: { value: string | null | undefined }) {
  const meta = weatherMeta(value)
  if (meta.tone === "support") return <Check className="size-3" aria-hidden="true" />
  if (meta.tone === "caution") return <AlertTriangle className="size-3" aria-hidden="true" />
  if (meta.tone === "poor") return <Wind className="size-3" aria-hidden="true" />
  return <Minus className="size-3" aria-hidden="true" />
}

function HourCell({ hour }: { hour: WeatherHour }) {
  const value = hour.class ?? null
  const meta = weatherMeta(value)
  const reasons = hour.reasons?.length ? hour.reasons.join(", ") : null
  return (
    <div
      className="flex min-w-[64px] flex-col items-center gap-1 rounded-md border px-1.5 py-1.5 text-center"
      style={{
        borderColor: `color-mix(in srgb, ${meta.color} 45%, var(--border))`,
        backgroundColor: `color-mix(in srgb, ${meta.color} 9%, transparent)`,
      }}
      title={`${formatTime(hour.time)} — ${meta.label}${reasons ? ` (${reasons})` : ""}`}
    >
      <span className="font-mono text-[0.625rem] text-muted-foreground">{formatTime(hour.time)}</span>
      <span className="flex items-center gap-1 text-[0.625rem] font-medium" style={{ color: meta.color }}>
        <HourIcon value={value} />
        <span className="text-foreground">{meta.label}</span>
      </span>
    </div>
  )
}

export function WeatherHourStrip({
  weather,
  className,
  showReasons = true,
}: {
  weather: WeatherPayload | null
  className?: string
  showReasons?: boolean
}) {
  if (!weather || weather.points.length === 0) {
    return (
      <p className={cn("rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-foreground", className)}>
        Prakiraan cuaca tidak tersedia untuk jendela ini. Status resmi tetap ditampilkan di panel terpisah.
      </p>
    )
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[0.6875rem] font-medium text-muted-foreground">Analisis cuaca KALDERA</p>
        <p className="text-[0.6875rem] text-muted-foreground">
          {weather.sources.map((source) => source.name).join(" · ") || "sumber tidak diketahui"}
        </p>
      </div>
      <div className="space-y-2">
        {weather.points.map((point, pointIndex) => (
          <div key={`${point.position}-${pointIndex}`} className="rounded-lg border border-border/80 bg-card p-2.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-medium">
                {POSITION_LABELS[point.position] ?? point.label ?? point.position}
                {point.elevation_m != null ? (
                  <span className="ml-1.5 font-mono text-[0.625rem] font-normal text-muted-foreground">
                    {Math.round(point.elevation_m).toLocaleString("id-ID")} m
                  </span>
                ) : null}
              </p>
              <span className="text-[0.625rem] text-muted-foreground">
                {point.source ?? "sumber tidak tersedia"}
              </span>
            </div>
            <div
              className="flex snap-x gap-1.5 overflow-x-auto pb-1 [scrollbar-width:thin]"
              tabIndex={0}
              role="group"
              aria-label={`Prakiraan per jam untuk ${point.label ?? "titik"}; geser horizontal`}
            >
              {point.hourly.map((hour) => (
                <HourCell key={hour.time} hour={hour} />
              ))}
            </div>
            {showReasons ? (
              <p className="mt-1.5 flex items-start gap-1 text-[0.625rem] leading-relaxed text-muted-foreground">
                <CloudRain className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                {point.hourly
                  .flatMap((hour) => hour.reasons ?? [])
                  .filter((reason, index, all) => all.indexOf(reason) === index)
                  .slice(0, 3)
                  .join(" · ") || "Tidak ada faktor cuaca yang menonjol pada jendela ini."}
              </p>
            ) : null}
          </div>
        ))}
      </div>
      <p className="text-[0.625rem] leading-relaxed text-muted-foreground">
        Klasifikasi mengikuti ambang tim KALDERA (config/weather_rules.yaml), bukan standar resmi.
        Cuaca tidak mengubah level MAGMA.
      </p>
    </div>
  )
}
