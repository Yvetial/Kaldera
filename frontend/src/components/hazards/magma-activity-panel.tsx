import { recommendations } from "@/services/hazards"
import { formatDateTime, formatRelative } from "@/lib/format"
import { SourceFooter } from "@/components/shared/source-footer"
import { StaleBanner } from "@/components/shared/notices"
import { LoadingBlock } from "@/components/shared/feedback"
import type { HazardDigest } from "@/services/hazards"

type Props = { digest: HazardDigest | null; loading: boolean; onRefresh?: () => void }

/**
 * Ringkasan aktivitas MAGMA yang belum tampil di halaman lain: hitungan
 * VAR/VEN/VONA satu hari dan rekomendasi teknis terbaru. Semua nilai
 * ditampilkan apa adanya dari MAGMA, tanpa kesimpulan status.
 */
export function MagmaActivityPanel({ digest, loading, onRefresh }: Props) {
  const stats = digest?.statistics?.data ?? null
  const items = recommendations(digest)

  return (
    <section className="mt-4 rounded-lg border border-border bg-card" aria-labelledby="magma-activity-title">
      <div className="border-b border-border/70 px-3 py-2">
        <p className="font-mono text-[0.5625rem] tracking-[0.14em] text-muted-foreground">AKTIVITAS MAGMA</p>
        <h2 id="magma-activity-title" className="mt-0.5 text-sm font-semibold">
          Laporan aktivitas dan rekomendasi teknis
        </h2>
      </div>
      {digest ? (
        <div className="px-3 pt-2">
          <StaleBanner
            stale={digest.stale}
            fetchedAt={digest.fetched_at}
            sourceTime={digest.source_time}
            onRefresh={onRefresh}
            refreshing={loading}
          />
        </div>
      ) : null}
      <div className="grid gap-3 px-3 py-3 sm:grid-cols-2">
        <div>
          <p className="text-[0.625rem] tracking-[0.1em] text-muted-foreground">JENIS LAPORAN · PERIODE 1 HARI</p>
          {stats ? (
            <dl className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  ["VAR", stats.var, "laporan aktivitas gunungapi"],
                  ["VEN", stats.ven, "peringatan letusan"],
                  ["VONA", stats.vona, "abu vulkanik"],
                ] as const
              ).map(([label, value, hint]) => (
                <div key={label} className="rounded-md border border-border/70 px-2 py-1.5">
                  <dt className="font-mono text-[0.5625rem] tracking-[0.12em] text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 text-xl font-semibold tabular-nums">{value ?? "—"}</dd>
                  <dd className="text-[0.5625rem] leading-tight text-muted-foreground">{hint}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Statistik aktivitas belum tersedia di cache.</p>
          )}
          {digest?.statistics ? (
            <p className="mt-2 text-[0.625rem] text-muted-foreground">
              Snapshot {formatDateTime(digest.statistics.fetched_at)} · {formatRelative(digest.statistics.fetched_at)}
            </p>
          ) : null}
        </div>
        <div>
          <p className="text-[0.625rem] tracking-[0.1em] text-muted-foreground">REKOMENDASI TEKNIS TERBARU</p>
          {loading && !items.length ? (
            <LoadingBlock rows={2} label="Memuat rekomendasi" />
          ) : items.length ? (
            <ul className="mt-1.5 divide-y divide-border/70">
              {items.slice(0, 4).map((item) => (
                <li key={`${item.category}-${item.date}`} className="py-1.5">
                  <p className="line-clamp-2 text-xs leading-snug">{item.context}</p>
                  <p className="mt-0.5 text-[0.5625rem] text-muted-foreground">
                    {item.category.replace(/-/g, " ")} · {item.date ? formatDateTime(item.date) : "tanpa tanggal"}
                    {item.url ? (
                      <>
                        {" · "}
                        <a className="underline underline-offset-2" href={item.url} target="_blank" rel="noreferrer">
                          buka sumber
                        </a>
                      </>
                    ) : null}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Belum ada rekomendasi teknis di cache.</p>
          )}
        </div>
      </div>
      {digest ? (
        <SourceFooter
          source={digest.source}
          fetchedAt={digest.fetched_at}
          stale={digest.stale}
          disclaimer={digest.disclaimer}
          className="mx-3 mb-3"
          compact
        />
      ) : null}
    </section>
  )
}
