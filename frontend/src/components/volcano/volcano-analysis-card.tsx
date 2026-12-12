import { AlertTriangle, Activity, CloudSun, Thermometer, Wind } from "lucide-react"
import { cn } from "@/lib/utils"
import { hypothermiaInk, hypothermiaSoft, weatherMeta } from "@/lib/status"
import { formatRelative } from "@/lib/format"
import type { VolcanoAnalysis } from "@/types/api"

type Props = {
  analysis: VolcanoAnalysis | null
  loading?: boolean
  error?: string | null
  className?: string
}

/**
 * Ringkasan analisis realtime KALDERA untuk satu gunung: model cuaca-medan,
 * status gerbang, dan kejadian MAGMA di sekitar. Semua angka berasal dari
 * endpoint `/api/volcanoes/:code/analysis`; tidak ada skor gabungan.
 */
export function VolcanoAnalysisCard({ analysis, loading = false, error = null, className }: Props) {
  if (loading && !analysis) {
    return (
      <section className={cn("rounded-lg border border-border bg-card p-3.5", className)} aria-busy="true">
        <h2 className="text-sm font-semibold">Analisis realtime</h2>
        <p className="mt-2 text-xs text-muted-foreground">Menghitung cuaca puncak dan risiko hipotermia…</p>
      </section>
    )
  }
  if (error) {
    return (
      <section className={cn("rounded-lg border border-border bg-card p-3.5", className)}>
        <h2 className="text-sm font-semibold">Analisis realtime</h2>
        <p className="mt-2 text-xs text-status-4">{error}</p>
      </section>
    )
  }
  if (!analysis) {
    return (
      <section className={cn("rounded-lg border border-border bg-card p-3.5", className)}>
        <h2 className="text-sm font-semibold">Analisis realtime</h2>
        <p className="mt-2 text-xs text-muted-foreground">
          Analisis belum tersedia. Status resmi MAGMA tetap menjadi acuan.
        </p>
      </section>
    )
  }

  const { kaldera, weather, gate, magma } = analysis
  const now = weather.now
  const weatherDown = Boolean(weather.error) && !now
  const weatherClass = weather.class ? weatherMeta(weather.class) : null
  const riskTone = kaldera.code != null ? hypothermiaInk(kaldera.code) : null
  const riskSoft = kaldera.code != null ? hypothermiaSoft(kaldera.code) : null

  return (
    <section
      className={cn("rounded-lg border border-border bg-card p-3.5", className)}
      aria-labelledby={`analysis-${analysis.code}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id={`analysis-${analysis.code}`} className="text-sm font-semibold">
          Analisis realtime KALDERA
        </h2>
        <span className="rounded border border-border px-1.5 py-0.5 text-[0.5625rem] uppercase tracking-[0.08em] text-muted-foreground">
          {kaldera.model_available ? "model aktif" : "model tidak siap"}
        </span>
      </div>

      <div
        className="mt-2 rounded-md border p-2.5"
        style={
          riskTone && riskSoft
            ? { backgroundColor: riskSoft, borderColor: `color-mix(in srgb, ${riskTone} 32%, white)` }
            : { backgroundColor: "var(--stale-soft)", borderColor: "var(--border)" }
        }
      >
        <p className="text-[0.5625rem] font-bold uppercase tracking-[0.06em] text-muted-foreground">
          Risiko hipotermia · {kaldera.checkpoint ?? "puncak"}
        </p>
        <p className="mt-1 text-lg font-bold leading-tight" style={{ color: riskTone ?? "var(--stale-ink)" }}>
          {kaldera.code != null && kaldera.label ? `${kaldera.label}` : "Belum dinilai"}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Thermometer className="size-3" aria-hidden="true" />
            Wind chill {kaldera.wind_chill_c != null ? `${kaldera.wind_chill_c.toFixed(1).replace(".", ",")}°C` : "—"}
          </span>
          {kaldera.confidence != null ? <span>Keyakinan {(kaldera.confidence * 100).toFixed(0)}%</span> : null}
        </p>
        {kaldera.factors.length ? (
          <ul className="mt-1.5 space-y-0.5 text-[0.6875rem] text-muted-foreground">
            {kaldera.factors.slice(0, 3).map((factor) => (
              <li key={factor}>· {factor}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5 text-[0.6875rem]">
        <div className="rounded-md border border-border px-2 py-1.5">
          <p className="flex items-center gap-1 text-muted-foreground">
            <CloudSun className="size-3" aria-hidden="true" />
            Cuaca puncak
          </p>
          <p className="mt-0.5 font-medium">
            {now?.temperature_c != null ? `${now.temperature_c.toFixed(1).replace(".", ",")}°C` : "—"}
            {weatherClass ? ` · ${weatherClass.label.toLowerCase()}` : ""}
          </p>
        </div>
        <div className="rounded-md border border-border px-2 py-1.5">
          <p className="flex items-center gap-1 text-muted-foreground">
            <Wind className="size-3" aria-hidden="true" />
            Angin · hujan
          </p>
          <p className="mt-0.5 font-medium">
            {now?.wind_speed_kmh != null ? `${Math.round(now.wind_speed_kmh)} km/j` : "—"}
            {" · "}
            {now?.rain_mm != null ? `${now.rain_mm.toFixed(1).replace(".", ",")} mm` : "—"}
          </p>
        </div>
        <div className="rounded-md border border-border px-2 py-1.5">
          <p className="flex items-center gap-1 text-muted-foreground">
            <Activity className="size-3" aria-hidden="true" />
            Gempa ≤150 km
          </p>
          <p className="mt-0.5 font-medium">
            {magma.nearby.earthquakes} · {magma.nearby.window_days} hari
          </p>
        </div>
        <div className="rounded-md border border-border px-2 py-1.5">
          <p className="text-muted-foreground">Laporan gerakan tanah</p>
          <p className="mt-0.5 font-medium">{magma.nearby.ground_movements}</p>
        </div>
      </div>

      {weatherDown ? (
        <p className="mt-2 rounded-md border border-border bg-muted/50 px-2 py-1.5 text-[0.6875rem] text-muted-foreground">
          {weather.error ?? "Cuaca sumber sedang dibatasi."} Data MAGMA dan status resmi tetap ditampilkan;
          analisis dimuat ulang saat sumber pulih.
        </p>
      ) : null}

      {gate?.status === "closed" ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-md border border-status-4/40 bg-status-4/10 px-2 py-1.5 text-[0.6875rem]">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-status-4" aria-hidden="true" />
          <span>{gate.summary}</span>
        </p>
      ) : (
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted-foreground">{gate?.summary}</p>
      )}

      <dl className="mt-2 space-y-1 border-t border-border/60 pt-2 text-[0.625rem] text-muted-foreground">
        <div className="flex items-center justify-between gap-2">
          <dt>VAR terakhir</dt>
          <dd className="font-mono tabular">
            {magma.latest_var?.tanggal ?? "tidak tersedia"}
            {magma.latest_var?.stale ? " (basi)" : ""}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt>VONA terakhir</dt>
          <dd className="font-mono tabular">
            {magma.latest_vona?.color_code
              ? `${magma.latest_vona.color_code.toUpperCase()} · ${magma.latest_vona.issued_utc?.slice(0, 10) ?? "—"}`
              : "tidak ada"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-2">
          <dt>Status MAGMA diperbarui</dt>
          <dd>{formatRelative(analysis.fetched_at)}</dd>
        </div>
      </dl>

      <p className="mt-2 text-[0.5625rem] leading-relaxed text-muted-foreground">
        Analisis internal KALDERA dari {analysis.analysis_source?.attribution ?? "Weather data by Open-Meteo.com"}. Bukan status resmi PVMBG dan bukan
        penilaian keselamatan medan.
      </p>
    </section>
  )
}