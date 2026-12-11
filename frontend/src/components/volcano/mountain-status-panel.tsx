import { ExternalLink, FileText, Radio, ShieldAlert } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatDate, formatDateTime, formatVenDescription } from "@/lib/format"
import { levelMeta } from "@/lib/status"
import type { VolcanoDetail } from "@/types/api"
import { SourceFooter } from "@/components/shared/source-footer"

export function MountainStatusPanel({ volcano, className }: { volcano: VolcanoDetail; className?: string }) {
  const meta = levelMeta(volcano.level, volcano.level_label)
  const varItem = volcano.latest_var
  const ven = volcano.latest_ven
  const vona = volcano.latest_vona
  const press = volcano.latest_press

  return (
    <div className={cn("space-y-4", className)}>
      <section aria-labelledby="status-title" className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border/70 px-4 py-2.5">
          <ShieldAlert className="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 id="status-title" className="text-sm font-semibold">
            Status resmi MAGMA
          </h2>
          <span className="ml-auto font-mono text-[0.625rem] text-muted-foreground">{volcano.code}</span>
        </div>
        <div className="flex items-start gap-3 px-4 py-4">
          <span aria-hidden="true" className="mt-1 h-12 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: meta.color }} />
          <div className="min-w-0 flex-1">
            <p className="text-2xl font-semibold leading-tight">{volcano.level_label}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Berlaku sejak {formatDate(volcano.level_since)} · diteruskan apa adanya dari sumber
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-2 divide-x divide-border/70 border-t border-border/70 text-sm">
          <div className="px-4 py-3">
            <dt className="text-[0.6875rem] text-muted-foreground">Elevasi</dt>
            <dd className="mt-0.5 font-mono tabular">
              {volcano.elevation_m != null ? `${Math.round(volcano.elevation_m).toLocaleString("id-ID")} m` : "tidak tersedia"}
            </dd>
          </div>
          <div className="px-4 py-3">
            <dt className="text-[0.6875rem] text-muted-foreground">Wilayah</dt>
            <dd className="mt-0.5 truncate text-[0.8125rem]">
              {[volcano.regency, volcano.province].filter(Boolean).join(", ") || "tidak tersedia"}
            </dd>
          </div>
        </dl>
      </section>

      {volcano.level >= 3 ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-status-4/45 bg-status-4/8 px-3.5 py-3 text-sm">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-status-4" aria-hidden="true" />
          <p>
            Pada data terakhir, KALDERA tidak menampilkan jalur sebagai opsi. Ikuti rekomendasi resmi dan
            arahan pengelola; jangan menafsirkan sendiri radius pada teks.
          </p>
        </div>
      ) : null}

      <section className="rounded-lg border border-border bg-card" aria-labelledby="var-title">
        <div className="flex items-center gap-2 border-b border-border/70 px-4 py-2.5">
          <FileText className="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 id="var-title" className="text-sm font-semibold">
            Laporan aktivitas terbaru (VAR)
          </h2>
          {varItem ? (
            <span className="ml-auto font-mono text-[0.625rem] text-muted-foreground">{varItem.noticenumber}</span>
          ) : null}
        </div>
        <div className="px-4 py-3.5">
          {varItem ? (
            <>
              <p className="text-xs text-muted-foreground">Tanggal laporan {formatDate(varItem.tanggal)}</p>
              {varItem.recommendation ? (
                <div className="mt-2 whitespace-pre-line text-sm leading-relaxed">{varItem.recommendation.trim()}</div>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Teks rekomendasi tidak tersedia pada cache.</p>
              )}
              {varItem.fetched_at ? (
                <p className="mt-3 text-[0.625rem] text-muted-foreground">
                  Diambil {formatDateTime(varItem.fetched_at)}
                  {varItem.stale ? " · data melewati ambang kesegaran" : ""}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Belum ada VAR di cache untuk gunung ini.</p>
          )}
        </div>
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="ven-title">
          <div className="flex items-center gap-2">
            <Radio className="size-4 text-muted-foreground" aria-hidden="true" />
            <h2 id="ven-title" className="text-sm font-semibold">
              Letusan terakhir (VEN)
            </h2>
          </div>
          {ven ? (
            <div className="mt-2 space-y-1.5 text-sm">
              <p className="font-medium">{ven.level_label}</p>
              <p className="text-xs text-muted-foreground">{formatDateTime(ven.local_datetime)}</p>
              <p className="line-clamp-5 whitespace-pre-line text-[0.8125rem] leading-relaxed text-muted-foreground">
                {formatVenDescription(ven.description ?? ven.recommendation)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Tidak ada VEN di cache.</p>
          )}
        </section>
        <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="vona-title">
          <div className="flex items-center gap-2">
            <Radio className="size-4 text-muted-foreground" aria-hidden="true" />
            <h2 id="vona-title" className="text-sm font-semibold">
              VONA terbaru
            </h2>
          </div>
          {vona ? (
            <div className="mt-2 space-y-1.5 text-sm">
              <p className="font-medium">Kode warna {vona.color_code}</p>
              <p className="text-xs text-muted-foreground">{formatDateTime(vona.issued_utc)}</p>
              <p className="text-[0.8125rem] leading-relaxed text-muted-foreground">{vona.description}</p>
              <p className="font-mono text-[0.625rem] text-muted-foreground">{vona.noticenumber}</p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Tidak ada VONA di cache.</p>
          )}
        </section>
      </div>

      {press ? (
        <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="press-title">
          <h2 id="press-title" className="text-sm font-semibold">
            Siaran pers terkait
          </h2>
          <p className="mt-2 text-sm">{press.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">{formatDate(press.occurred_at)}</p>
          <a
            href={`/sumber?code=${volcano.code}`}
            className="mt-2 inline-flex items-center gap-1 text-xs text-primary underline decoration-dotted underline-offset-2"
          >
            Cocokkan di halaman sumber
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </section>
      ) : null}

      <SourceFooter
        source="MAGMA Indonesia, PVMBG"
        sourceTime={volcano.level_since}
        fetchedAt={volcano.fetch.fetched_at}
        stale={volcano.fetch.stale}
        disclaimer="Status, rekomendasi, dan warna VONA ditampilkan tanpa perubahan. KALDERA bukan kanal peringatan resmi PVMBG."
      />
    </div>
  )
}
