import { lazy, Suspense, useMemo, useState } from "react"
import { MountainSnow } from "lucide-react"
import { cn } from "@/lib/utils"
import { TrailMap } from "@/components/map/trail-map"
import { MagmaLayerLegend, MagmaLayerToggle } from "@/components/map/magma-layer-control"
import { MapViewToggle } from "@/components/map/map-view-toggle"
import { useMagmaLayer } from "@/hooks/use-magma-layer"
import type { TrailDetail, TrailSummary } from "@/types/api"

const MountainOverview3D = lazy(() => import("@/components/map/mountain-overview-3d"))

type TrailPreviewProps = {
  trail: TrailSummary | null
  mountain: {
    name: string
    latitude: number
    longitude: number
    elevation_m: number | null
  } | null
  className?: string
  /** Mengisi seluruh tinggi induk (dipakai bento halaman rencana). */
  fill?: boolean
}

/**
 * Pratinjau jalur 2D/3D untuk halaman rencana. 2D memakai peta vektor yang sama
 * dengan halaman jalur; 3D memakai DEMNAS + garis jalur. Tidak ada data
 * keselamatan yang dikarang: sumber jalur selalu ditampilkan.
 */
export function TrailPreview({ trail, mountain, className, fill = false }: TrailPreviewProps) {
  const [view, setView] = useState<"2d" | "3d">("2d")
  const [magmaOn, setMagmaOn] = useState(false)
  const magma = useMagmaLayer(magmaOn)

  const detail = useMemo<TrailDetail | null>(() => {
    if (!trail) return null
    return {
      ...trail,
      exposure_points: [],
      pois: [],
      exposure: null,
      exposure_computed_at: null,
    }
  }, [trail])

  const hasGeometry = Boolean(trail?.geometry && trail.geometry.length > 1)

  return (
    <section
      className={cn("rounded-2xl border border-border bg-card", fill && "flex h-full min-h-0 flex-col", className)}
      aria-labelledby="route-preview-title"
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2.5">
        <div className="min-w-0">
          <h2 id="route-preview-title" className="text-sm font-semibold">Peta jalur</h2>
          <p className="truncate text-[0.6875rem] text-muted-foreground">
            {trail ? `${trail.name} · geometri jalur` : "Pilih jalur untuk melihat peta, geometri, dan titik keputusan"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <MagmaLayerToggle on={magmaOn} onToggle={setMagmaOn} loading={magma.loading} />
          <MapViewToggle view={view} onChange={setView} disabled={!mountain} />
        </div>
      </div>

      <div
        className={cn(
          "relative m-3 overflow-hidden rounded-xl",
          fill ? "min-h-0 flex-1" : "h-[280px] sm:h-[340px]",
        )}
      >
        {!trail || !mountain ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
            Pilih gunung dan jalur untuk menampilkan peta 2D/3D beserta geometri jalur.
          </div>
        ) : !hasGeometry ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
            Jalur ini belum punya geometri terpetakan. Data jalur contoh tidak digambar di peta.
          </div>
        ) : view === "2d" && detail ? (
          <TrailMap
            trail={detail}
            showExposure={false}
            showPois={false}
            hazardFeatures={magma.features}
            hazardOn={magmaOn}
            className="h-full rounded-none border-0"
          />
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                <MountainSnow className="size-4 animate-pulse" aria-hidden="true" />
                Memuat relief 3D…
              </div>
            }
          >
            <MountainOverview3D
              hazardFeatures={magma.features}
              hazardOn={magmaOn}
              latitude={mountain.latitude}
              longitude={mountain.longitude}
              name={mountain.name}
              elevationM={mountain.elevation_m}
              geometry={trail.geometry}
              onFail={() => setView("2d")}
              className="h-full rounded-none border-0"
            />
          </Suspense>
        )}
      </div>

      {magmaOn ? <MagmaLayerLegend className="mx-3 mb-2 shrink-0" /> : null}

      {trail ? (
        <p className="shrink-0 border-t border-border/70 px-3.5 py-1.5 text-[0.625rem] leading-relaxed text-muted-foreground">
          Jarak {trail.distance_km != null ? `${trail.distance_km} km` : "—"} · tanjakan{" "}
          {trail.ascent_m != null ? `${Math.round(trail.ascent_m)} m` : "—"} · sumber: {trail.data_source}
          {trail.verified_at ? ` · diverifikasi ${trail.verified_at}` : " · belum diverifikasi"}
        </p>
      ) : null}
    </section>
  )
}

export default TrailPreview
