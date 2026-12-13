import { Footprints, Mountain, Trash2 } from "lucide-react"
import { formatDateTime, formatDuration, formatNumber } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/shared/feedback"
import type { HikeRecord } from "@/types/api"

/** Daftar riwayat pendakian tersinkron milik akun. */
export function HikeList({
  hikes,
  onDelete,
  deletingId,
}: {
  hikes: HikeRecord[]
  onDelete: (id: number) => void
  deletingId: number | null
}) {
  if (!hikes.length) {
    return (
      <EmptyState
        title="Belum ada riwayat tersinkron"
        description="Selesai mendaki di mode offline, lalu tekan “Simpan ke akun” pada layar pendakian. Riwayat akan dikirim otomatis saat jaringan tersedia."
        icon={<Footprints className="size-4.5" />}
      />
    )
  }

  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {hikes.map((hike) => (
        <li key={hike.id} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Mountain className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{hike.mountain_name ?? "Gunung"}</span>
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {hike.trail_name ?? "Jalur tidak tercatat"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Hapus catatan ${hike.mountain_name ?? "pendakian"}`}
              disabled={deletingId === hike.id}
              onClick={() => onDelete(hike.id)}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </div>

          <p className="mt-2 text-xs text-muted-foreground">
            {formatDateTime(hike.started_at)} — {formatDateTime(hike.ended_at)}
          </p>

          <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div>
              <dt className="text-muted-foreground">Jarak</dt>
              <dd className="font-medium">{formatNumber(hike.stats.distance_km, 1)} km</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Titik</dt>
              <dd className="font-medium">{formatNumber(hike.stats.points, 0)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Durasi</dt>
              <dd className="font-medium">{formatDuration(hike.stats.duration_min)}</dd>
            </div>
          </dl>

          <p className="mt-2 text-[0.6875rem] text-muted-foreground">
            {hike.track.length} titik jejak tersimpan
            {hike.stats.ascent_m ? ` · ${formatNumber(hike.stats.ascent_m)} m tanjakan` : ""}
          </p>
        </li>
      ))}
    </ul>
  )
}
