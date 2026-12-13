import { Link } from "react-router-dom"
import { Info } from "lucide-react"
import { formatDate, formatTime } from "@/lib/format"
import { sourceCardValues } from "@/lib/source-card"
import { PhotoCredit, VolcanoPhoto } from "@/components/volcano/volcano-photo"
import type { SourceVarRow, SourceVolcano } from "@/types/api"

/**
 * Kartu nilai sumber: foto + badge status + bullet data mentah. Dipakai apa
 * adanya oleh daftar desktop dan kartu depan carousel ponsel.
 */
export function SourceVolcanoCard({
  volcano,
  varRows,
  className,
  headingLevel = 2,
}: {
  volcano: SourceVolcano
  varRows: SourceVarRow[]
  className?: string
  headingLevel?: 2 | 3
}) {
  const { meta, raw, levelText, statusText, elevation, lat, lon, province } = sourceCardValues(volcano)
  const Heading = headingLevel === 2 ? "h2" : "h3"

  return (
    <article
      className={className ?? "overflow-hidden rounded-2xl border border-border bg-card"}
      aria-labelledby={`sumber-${volcano.code}`}
    >
      <div className="relative h-[240px] sm:h-[260px]">
        <div className="absolute inset-0">
          <VolcanoPhoto code={volcano.code} level={volcano.ga_status} />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_bottom,transparent_0%,transparent_58%,var(--card)_100%)]"
        />

        <div className="absolute left-4 top-4 flex items-center gap-2 sm:left-5">
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full"
            style={{
              backgroundColor: meta.onPhoto,
              boxShadow: `0 0 0 3px color-mix(in srgb, ${meta.onPhoto} 25%, transparent)`,
            }}
          />
          <span className="rounded-full bg-black/35 px-2 py-[3px] text-[0.6875rem] uppercase tracking-[0.06em] text-[#d6d3d1]">
            {volcano.code} · {province}
          </span>
        </div>

        <div className="absolute inset-x-4 bottom-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2 sm:inset-x-5">
          <Heading
            id={`sumber-${volcano.code}`}
            className="text-[1.375rem] font-bold leading-tight text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.55)] sm:text-[1.625rem]"
          >
            {volcano.name}
          </Heading>
          <span
            className="rounded-full bg-black/45 px-3 py-1 text-[0.8125rem] font-semibold"
            style={{ color: meta.onPhoto }}
          >
            {levelText}
          </span>
        </div>
      </div>

      <div className="space-y-3 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
        <ul className="grid gap-x-7 gap-y-2.5 text-sm leading-relaxed text-muted-foreground sm:grid-cols-2">
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
            <span>Status <strong className="font-semibold text-foreground">{statusText}</strong>, berlaku sejak {formatDate(volcano.level_since)}</span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
            <span>Elevasi <strong className="font-semibold text-foreground">{elevation} mdpl</strong></span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
            <span>Koordinat <strong className="font-semibold text-foreground">{lat}, {lon}</strong></span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
            <span>Kabupaten/Kota: <strong className="font-semibold text-foreground">{raw.ga_kab_gapi ?? "tidak tercatat"}</strong></span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
            <span>Sumber data: <strong className="font-semibold text-foreground">MAGMA (ESDM)</strong></span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
            <span>Snapshot diambil {formatDate(volcano.fetched_at)}, pukul {formatTime(volcano.fetched_at)} WIB</span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
            <span>Peringatan VONA: <strong className="font-semibold text-foreground">{raw.has_vona ? "tersedia" : "tidak tercatat"}</strong></span>
          </li>
          <li className="flex gap-2.5">
            <span aria-hidden="true" className="font-bold" style={{ color: meta.color }}>—</span>
            <span>Pemetaan level: <strong className="font-semibold text-foreground">tidak diubah</strong></span>
          </li>
        </ul>

        {varRows.length ? (
          <details className="rounded-lg border border-border/70 bg-muted/20 px-3 py-2">
            <summary className="cursor-pointer text-xs text-muted-foreground">
              Catatan VAR terakhir (nilai mentah, {varRows.length} laporan)
            </summary>
            <ul className="mt-2 space-y-1.5">
              {varRows.slice(0, 3).map((row, index) => (
                <li key={row.noticenumber ?? index} className="rounded border border-border/60 bg-card/60 p-2 text-[0.6875rem]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono">{row.noticenumber ?? "—"}</span>
                    <span className="text-muted-foreground">{row.tanggal ?? "—"}</span>
                    <span className="ml-auto font-mono">level {row.level ?? "—"}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 whitespace-pre-line text-muted-foreground">
                    {row.recommendation_raw?.trim() || "Teks rekomendasi tidak tersedia."}
                  </p>
                </li>
              ))}
            </ul>
          </details>
        ) : null}

        <div className="flex flex-wrap items-start justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
          <p className="flex items-start gap-1.5">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <span>Label visual KALDERA — nilai sumber (MAGMA) tetap yang otoritatif</span>
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <PhotoCredit code={volcano.code} className="text-[0.625rem] text-muted-foreground" />
            <Link
              to={`/gunung/${volcano.code}`}
              className="inline-flex min-h-11 items-center rounded-md border border-primary/45 bg-primary/12 px-3 text-[0.75rem] font-semibold text-primary-ink hover:bg-primary/20 sm:min-h-8 sm:text-[0.6875rem]"
            >
              Detail
            </Link>
          </div>
        </div>
      </div>
    </article>
  )
}

/** Kartu belakang yang hanya menampilkan kode + provinsi sebagai petunjuk. */
export function SourcePeekCard({ volcano, className }: { volcano: SourceVolcano; className?: string }) {
  const { meta, province } = sourceCardValues(volcano)
  return (
    <div className={className} aria-hidden="true">
      <span className="flex w-fit items-center gap-2 rounded-full bg-black/35 px-2.5 py-[3px] text-[0.6875rem] uppercase tracking-[0.06em] text-[#d6d3d1]">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: meta.onPhoto }}
        />
        {volcano.code} · {province}
      </span>
    </div>
  )
}
