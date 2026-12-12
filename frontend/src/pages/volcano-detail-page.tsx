import { lazy, Suspense, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Box, Map as MapIcon, Route, Share2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useApi } from "@/hooks/use-api"
import { loadVolcano, loadVolcanoTrails } from "@/services/volcanoes"
import { loadVolcanoAnalysis } from "@/services/analysis"
import { formatDate } from "@/lib/format"
import { MountainStatusPanel } from "@/components/volcano/mountain-status-panel"
import { TrailCard } from "@/components/trails/trail-card"
import { EmptyState, ErrorState, LoadingBlock } from "@/components/shared/feedback"
import { StaleBanner } from "@/components/shared/notices"
import { LevelBadge } from "@/components/volcano/level-badge"
import { TrailMap } from "@/components/map/trail-map"
import { VolcanoAnalysisCard } from "@/components/volcano/volcano-analysis-card"
import { MagmaObservation } from "@/components/volcano/magma-observation"
import { MagmaLayerLegend, MagmaLayerToggle } from "@/components/map/magma-layer-control"
import { useMagmaLayer } from "@/hooks/use-magma-layer"
import { Button } from "@/components/ui/button"
import type { TrailDetail, TrailSummary } from "@/types/api"

const MountainOverview3D = lazy(() => import("@/components/map/mountain-overview-3d"))

type View = "2d" | "3d"

export function VolcanoDetailPage() {
  const { code = "" } = useParams()
  const volcanoState = useApi(`volcano:${code}`, (signal) => loadVolcano(code, signal))
  const trailState = useApi(`volcano-trails:${code}`, (signal) => loadVolcanoTrails(code, signal))
  const analysisState = useApi(`volcano-analysis:${code}`, (signal) =>
    loadVolcanoAnalysis(code, { hours: 6, signal }),
  )
  const [view, setView] = useState<View>("2d")
  const [magmaOn, setMagmaOn] = useState(false)
  const magma = useMagmaLayer(magmaOn)
  const [selectedTrail, setSelectedTrail] = useState<number | null>(null)
  const [threeFailed, setThreeFailed] = useState(false)

  const volcano = volcanoState.data
  const trails = useMemo(() => trailState.data ?? [], [trailState.data])

  const mapTrail = useMemo<TrailDetail | null>(() => {
    if (!trails.length) return null
    const trail = trails.find((item) => item.id === selectedTrail) ?? trails[0]
    return {
      ...trail,
      exposure_points: [],
      pois: [],
      exposure: null,
      exposure_computed_at: null,
    }
  }, [trails, selectedTrail])

  if (volcanoState.loading && !volcano) {
    return (
      <div className="mx-auto w-full max-w-6xl p-4">
        <LoadingBlock rows={4} label="Memuat detail gunung" />
      </div>
    )
  }

  if (volcanoState.error || !volcano) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4">
        <ErrorState
          title="Detail gunung tidak tersedia"
          message={volcanoState.error?.message ?? "Data gunung tidak ditemukan."}
          onRetry={volcanoState.reload}
        />
        <Button asChild variant="outline" className="mt-3">
          <Link to="/">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Kembali ke peta
          </Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-8 pt-3 sm:px-4">
      <nav aria-label="Remah roti" className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Link to="/" className="hover:text-foreground">
          Beranda
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">{volcano.name}</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">{volcano.code}</p>
          <h1 className="mt-1 text-[1.75rem] font-semibold leading-tight sm:text-[2rem]">{volcano.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[volcano.regency, volcano.province].filter(Boolean).join(", ") || "Lokasi tidak tersedia"}
            {volcano.elevation_m ? ` · ${Math.round(volcano.elevation_m).toLocaleString("id-ID")} m` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LevelBadge level={volcano.level} label={volcano.level_label} />
          <Button variant="outline" size="sm" asChild>
            <Link to={`/sumber?code=${volcano.code}`}>
              <Share2 className="size-3.5" aria-hidden="true" />
              Sumber
            </Link>
          </Button>
        </div>
      </header>

      <div className="mt-3">
        <StaleBanner
          stale={volcano.fetch.stale}
          fetchedAt={volcano.fetch.fetched_at}
          sourceTime={volcano.level_since}
          onRefresh={volcanoState.reload}
          refreshing={volcanoState.loading}
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
        <div className="order-2 space-y-3 lg:order-1">
          <section aria-labelledby="terrain-title" className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-2">
              <h2 id="terrain-title" className="text-sm font-semibold">
                Visualisasi medan
              </h2>
              <div className="ml-auto flex items-center gap-1.5">
                <MagmaLayerToggle on={magmaOn} onToggle={setMagmaOn} loading={magma.loading} />
                <div className="flex items-center gap-1 rounded-md border border-border p-0.5" role="group" aria-label="Pilih tampilan peta">
                <button
                  type="button"
                  onClick={() => setView("2d")}
                  aria-pressed={view === "2d"}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1 rounded px-2 text-[0.6875rem]",
                    view === "2d" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <MapIcon className="size-3.5" aria-hidden="true" />
                  2D
                </button>
                <button
                  type="button"
                  onClick={() => setView("3d")}
                  aria-pressed={view === "3d"}
                  disabled={threeFailed}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1 rounded px-2 text-[0.6875rem]",
                    view === "3d" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                    threeFailed && "opacity-45",
                  )}
                >
                  <Box className="size-3.5" aria-hidden="true" />
                  3D
                </button>
                </div>
              </div>
            </div>
            <div className="relative h-[440px] sm:h-[540px] xl:h-[620px]">
              {view === "3d" ? (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center bg-map text-xs text-white/70">Memuat modul terrain…</div>
                  }
                >
                  <MountainOverview3D
                    hazardFeatures={magma.features}
                    hazardOn={magmaOn}
                    latitude={volcano.latitude}
                    longitude={volcano.longitude}
                    name={volcano.name}
                    elevationM={volcano.elevation_m}
                    geometry={mapTrail?.geometry ?? []}
                    className="h-full rounded-none border-0"
                    onFail={() => {
                      setThreeFailed(true)
                      setView("2d")
                    }}
                  />
                </Suspense>
              ) : mapTrail ? (
                <TrailMap
                  trail={mapTrail}
                  hazardFeatures={magma.features}
                  hazardOn={magmaOn}
                  className="h-full rounded-none border-0"
                  showExposure={false}
                  showPois={false}
                />
              ) : (
                <div className="flex h-full items-center justify-center bg-muted p-4 text-center text-xs text-muted-foreground">
                  Belum ada geometri jalur untuk digambar. Peta ringkasan gunung belum tersedia.
                </div>
              )}
            </div>
            {magmaOn ? <MagmaLayerLegend className="mx-3 mt-2" /> : null}
            <p className="border-t border-border/70 px-3 py-2 text-[0.625rem] text-muted-foreground">
              Visualisasi medan, bukan penilaian medan. Relief warna dan bayangan, eksagerasi vertikal 1,35;
              data terrain DEMNAS BIG dengan cadangan SRTM bila wilayah tidak tercakup.
            </p>
          </section>

          <MagmaObservation code={volcano.code} />

          <section aria-labelledby="trails-title" className="rounded-lg border border-border bg-card p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 id="trails-title" className="flex items-center gap-1.5 text-sm font-semibold">
                <Route className="size-4 text-muted-foreground" aria-hidden="true" />
                Jalur terdaftar
              </h2>
              {trails.length > 1 ? (
                <Link to={`/bandingkan?trails=${trails.slice(0, 2).map((trail) => trail.id).join(",")}`} className="text-xs text-primary-ink underline decoration-dotted underline-offset-2">
                  Bandingkan
                </Link>
              ) : null}
            </div>
            {trailState.loading && !trails.length ? (
              <div className="mt-3">
                <LoadingBlock rows={2} label="Memuat jalur" />
              </div>
            ) : trails.length === 0 ? (
              <div className="mt-3">
                <EmptyState
                  title="Belum ada data jalur"
                  description="Gunung ini belum memiliki jalur terkurasi di KALDERA. Status resmi tetap dapat dibaca di panel sebelah."
                  icon={<Route className="size-4" />}
                />
              </div>
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {trails.map((trail: TrailSummary) => (
                  <TrailCard
                    key={trail.id}
                    trail={trail}
                    className={cn(selectedTrail === trail.id && "border-primary/50")}
                  />
                ))}
              </div>
            )}
            {trails.length ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[0.625rem] text-muted-foreground">
                <span>Pilih jalur untuk melihat geometri di peta:</span>
                <div className="flex flex-wrap gap-1">
                  {trails.map((trail) => (
                    <button
                      key={trail.id}
                      type="button"
                      onClick={() => setSelectedTrail(trail.id)}
                      aria-pressed={selectedTrail === trail.id}
                      className={cn(
                        "min-h-7 rounded border px-1.5 text-[0.625rem]",
                        (selectedTrail ?? trails[0]?.id) === trail.id
                          ? "border-primary/50 bg-primary/10 text-foreground"
                          : "border-border text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {trail.name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          <section className="rounded-lg border border-border bg-card p-3.5" aria-labelledby="next-title">
            <h2 id="next-title" className="text-sm font-semibold">
              Rencana pendakian
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Rencana memakai jalur terkurasi. Status resmi dan cuaca tetap tampil terpisah; tidak ada skor gabungan.
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link to={`/rencana?gunung=${volcano.code}${trails[0] ? `&jalur=${trails[0].id}` : ""}`}>
                  Susun rencana
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to={`/paket-offline?gunung=${volcano.code}`}>Unduh paket offline</Link>
              </Button>
            </div>
            <p className="mt-2 text-[0.625rem] text-muted-foreground">
              Level berlaku sejak {formatDate(volcano.level_since)}. KALDERA tidak menerbitkan izin berangkat.
            </p>
          </section>
        </div>

        <div className="order-1 space-y-3 lg:order-2">
          <VolcanoAnalysisCard
            analysis={analysisState.data}
            loading={analysisState.loading}
            error={analysisState.error?.message ?? null}
          />
          <MountainStatusPanel volcano={volcano} />
        </div>
      </div>
    </div>
  )
}
