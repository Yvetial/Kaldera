import { useApi } from "@/hooks/use-api"
import { Camera, Radio } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatDateTime, formatRelative } from "@/lib/format"
import { apiFetch } from "@/services/api"

type VisualFrame = {
  id: string
  title: string | null
  captured_at: string | null
  fetched_at: string | null
  stale: boolean
  data: { station?: string; sensor?: string; urls?: string[] } | null
}

type HelicorderFrame = {
  scnl: string
  title: string | null
  fetched_at: string | null
  stale: boolean
  data: { urls?: string[]; image_url?: string } | null
}

async function loadVisual(code: string, signal?: AbortSignal): Promise<VisualFrame[]> {
  const payload = await apiFetch<{ data: VisualFrame[] }>(
    `/api/volcanoes/${encodeURIComponent(code)}/visual?limit=4`,
    { signal, timeoutMs: 15000 },
  )
  return payload.data
}

async function loadHelicorder(code: string, signal?: AbortSignal): Promise<HelicorderFrame[]> {
  const payload = await apiFetch<{ data: HelicorderFrame[] }>(
    `/api/volcanoes/${encodeURIComponent(code)}/helicorder?limit=2`,
    { signal, timeoutMs: 15000 },
  )
  return payload.data
}

/**
 * Observasi MAGMA: frame kamera/video terbaru + helicorder seismograf.
 * URL gambar berasal dari MAGMA dan immutable; komponen hanya menampilkan,
 * tidak menyimpulkan status apa pun dari gambar.
 */
export function MagmaObservation({ code, className }: { code: string; className?: string }) {
  const visual = useApi(`magma-visual:${code}`, (signal) => loadVisual(code, signal))
  const helicorder = useApi(`magma-helicorder:${code}`, (signal) => loadHelicorder(code, signal))

  const frames = visual.data ?? []
  const plots = helicorder.data ?? []
  if (!visual.loading && !frames.length && !plots.length) {
    return (
      <section className={cn("rounded-lg border border-border bg-card p-3.5", className)} aria-labelledby={`obs-${code}`}>
        <h2 id={`obs-${code}`} className="flex items-center gap-1.5 text-sm font-semibold">
          <Camera className="size-4 text-muted-foreground" aria-hidden="true" />
          Observasi MAGMA
        </h2>
        <p className="mt-2 text-xs text-muted-foreground">
          Belum ada frame kamera atau helicorder terbaru untuk gunung ini di cache MAGMA.
        </p>
      </section>
    )
  }

  return (
    <section className={cn("rounded-lg border border-border bg-card p-3.5", className)} aria-labelledby={`obs-${code}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={`obs-${code}`} className="flex items-center gap-1.5 text-sm font-semibold">
          <Camera className="size-4 text-muted-foreground" aria-hidden="true" />
          Observasi MAGMA
        </h2>
        <span className="text-[0.5625rem] uppercase tracking-[0.08em] text-muted-foreground">PVMBG</span>
      </div>

      {frames.length ? (
        <ul className="mt-2 grid grid-cols-2 gap-2">
          {frames.slice(0, 2).map((frame) => {
            const url = frame.data?.urls?.[0]
            return (
              <li key={frame.id} className="overflow-hidden rounded-md border border-border">
                {url ? (
                  <img
                    src={url}
                    alt={`Frame ${frame.data?.station ?? ""} ${frame.data?.sensor ?? "kamera"} ${formatDateTime(frame.captured_at)}`}
                    loading="lazy"
                    className="aspect-video w-full bg-muted object-cover"
                  />
                ) : (
                  <div className="flex aspect-video items-center justify-center bg-muted text-[0.625rem] text-muted-foreground">
                    URL tidak tersedia
                  </div>
                )}
                <p className="px-1.5 py-1 text-[0.5625rem] text-muted-foreground">
                  {frame.data?.station ?? "stasiun"} · {frame.data?.sensor ?? "kamera"} · {formatRelative(frame.captured_at)}
                  {frame.stale ? " (basi)" : ""}
                </p>
              </li>
            )
          })}
        </ul>
      ) : null}

      {plots.length ? (
        <div className="mt-2">
          {plots.slice(0, 1).map((plot) => {
            const url = plot.data?.urls?.[0] ?? plot.data?.image_url
            return (
              <div key={plot.scnl} className="overflow-hidden rounded-md border border-border">
                <p className="flex items-center gap-1 px-1.5 py-1 text-[0.5625rem] text-muted-foreground">
                  <Radio className="size-3" aria-hidden="true" />
                  Helicorder {plot.scnl} · {formatRelative(plot.fetched_at)}
                  {plot.stale ? " (basi)" : ""}
                </p>
                {url ? (
                  <img src={url} alt={`Helicorder ${plot.scnl}`} loading="lazy" className="w-full bg-muted object-contain" />
                ) : null}
              </div>
            )
          })}
        </div>
      ) : null}

      <p className="mt-2 text-[0.5625rem] leading-relaxed text-muted-foreground">
        Gambar diteruskan apa adanya dari MAGMA/PVMBG. Tidak ada kesimpulan status dari gambar; status resmi ada di panel
        terpisah.
      </p>
    </section>
  )
}