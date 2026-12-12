import { lazy, Suspense, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { AlertTriangle, Box, Clock3, GitCompareArrows, Map as MapIcon, MapPin, Route, ShieldCheck, TrendingUp } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { loadConditions, loadTrail } from "@/services/trails"
import { loadVolcano } from "@/services/volcanoes"
import { formatDateTime, formatDuration } from "@/lib/format"
import { gateLabel, krbLabel, levelMeta, weatherMeta } from "@/lib/status"
import { MagmaLayerLegend, MagmaLayerToggle } from "@/components/map/magma-layer-control"
import { useMagmaLayer } from "@/hooks/use-magma-layer"
import { TrailMap } from "@/components/map/trail-map"
import { TrailProfileChart } from "@/components/trails/trail-profile-chart"
import { WeatherHourStrip } from "@/components/weather/weather-hour-strip"
import { SourceFooter } from "@/components/shared/source-footer"
import { StaleBanner } from "@/components/shared/notices"
import { ErrorState, LoadingBlock } from "@/components/shared/feedback"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const MountainOverview3D = lazy(() => import("@/components/map/mountain-overview-3d"))

export function TrailDetailPage() {
  const { id = "" } = useParams()
  const trailId = Number(id)
  const trailState = useApi(`trail:${id}`, (signal) => loadTrail(trailId, signal))
  const conditionState = useApi(`conditions:${id}`, (signal) => loadConditions(trailId, { hours: 6 }, signal))
  const trail = trailState.data
  const [view, setView] = useState<"2d" | "3d">("2d")
  const [magmaOn, setMagmaOn] = useState(false)
  const magma = useMagmaLayer(magmaOn)
  const [threeFailed, setThreeFailed] = useState(false)
  const volcanoState = useApi(`trail-volcano:${trail?.magma_code ?? "none"}`, (signal) =>
    trail?.magma_code ? loadVolcano(trail.magma_code, signal) : Promise.resolve(null),
  )
  const volcano = volcanoState.data

  const estimatedHours = useMemo(() => {
    if (!trail?.distance_km || trail.ascent_m == null) return null
    return Math.round((trail.distance_km / 4 + trail.ascent_m / 600) * 60)
  }, [trail])

  if (trailState.loading && !trail) {
    return (
      <div className="mx-auto w-full max-w-6xl p-4">
        <LoadingBlock rows={4} label="Memuat detail jalur" />
      </div>
    )
  }
  if (trailState.error || !trail) {
    return (
      <div className="mx-auto w-full max-w-3xl p-4">
        <ErrorState
          title="Jalur tidak ditemukan"
          message={trailState.error?.message ?? "Data jalur tidak tersedia."}
          onRetry={trailState.reload}
        />
      </div>
    )
  }

  const gate = conditionState.data?.gate
  const weather = conditionState.data?.weather ?? null
  const gateMeta = gate ? gateLabel(gate.status) : null
  const weatherInfo = weatherMeta(weather?.class)
  const isClosed = Boolean(trail.closed_by_manager) || gate?.status === "closed"
  const exposure = trail.exposure

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-8 pt-3 sm:px-4">
      <nav aria-label="Remah roti" className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Link to="/" className="hover:text-foreground">Beranda</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/gunung/${trail.magma_code}`} className="hover:text-foreground">{trail.mountain}</Link>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">{trail.name}</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">
            JALUR {trail.magma_code} · {trail.data_source.toLowerCase().includes("contoh") ? "DATA CONTOH" : "TERKURASI"}
          </p>
          <h1 className="mt-1 text-[1.6rem] font-semibold leading-tight sm:text-[1.9rem]">{trail.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {trail.distance_km ?? "—"} km · tanjakan {trail.ascent_m != null ? `${Math.round(trail.ascent_m)} m` : "—"} · estimasi {formatDuration(estimatedHours)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to={`/bandingkan?trails=${trail.id}`}>
              <GitCompareArrows className="size-3.5" aria-hidden="true" />
              Bandingkan
            </Link>
          </Button>
          <Button asChild size="sm" disabled={isClosed}>
            <Link to={`/rencana?gunung=${trail.magma_code}&jalur=${trail.id}`}>Susun rencana</Link>
          </Button>
        </div>
      </header>

      <div className="mt-3 space-y-2">
        {trail.closed_by_manager ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-status-4/45 bg-status-4/8 p-3 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-status-4" aria-hidden="true" />
            <div>
              <p className="font-medium">Jalur ditutup oleh pengelola</p>
              <p className="text-muted-foreground">{trail.closed_reason ?? "Alasan tidak dicantumkan."}</p>
            </div>
          </div>
        ) : null}
        {conditionState.data ? (
          <StaleBanner
            stale={conditionState.data.stale}
            fetchedAt={conditionState.data.fetched_at}
            sourceTime={conditionState.data.source_time}
            onRefresh={conditionState.reload}
            refreshing={conditionState.loading}
          />
        ) : null}
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-3">
          <section className="overflow-hidden rounded-lg border border-border bg-card" aria-labelledby="map-title">
            <div className="flex flex-wrap items-center gap-2 border-b border-border/70 px-3 py-2">
              <h2 id="map-title" className="text-sm font-semibold">Peta jalur</h2>
              <span className="font-mono text-[0.625rem] text-muted-foreground">
                {trail.exposure_points.length} titik paparan
              </span>
              <div className="ml-auto flex items-center gap-1 rounded-md border border-border p-0.5" role="group" aria-label="Pilih tampilan peta jalur">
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
                  disabled={threeFailed || !volcano || trail.geometry.length < 2}
                  className={cn(
                    "inline-flex min-h-8 items-center gap-1 rounded px-2 text-[0.6875rem]",
                    view === "3d" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                    (threeFailed || !volcano || trail.geometry.length < 2) && "opacity-45",
                  )}
                >
                  <Box className="size-3.5" aria-hidden="true" />
                  3D
                </button>
              </div>
            </div>
            {view === "3d" && volcano ? (
              <Suspense
                fallback={<div className="flex h-[340px] items-center justify-center bg-map text-xs text-white/70 sm:h-[400px]">Memuat relief 3D…</div>}
              >
                <MountainOverview3D
                  hazardFeatures={magma.features}
                  hazardOn={magmaOn}
                  latitude={volcano.latitude}
                  longitude={volcano.longitude}
                  name={volcano.name}
                  elevationM={volcano.elevation_m}
                  geometry={trail.geometry}
                  className="h-[340px] rounded-none border-0 sm:h-[400px]"
                  onFail={() => {
                    setThreeFailed(true)
                    setView("2d")
                  }}
                />
              </Suspense>
            ) : (
              <TrailMap
                trail={trail}
                hazardFeatures={magma.features}
                hazardOn={magmaOn}
                className="h-[340px] rounded-none border-0 sm:h-[400px]"
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-3 py-2">
              <p className="max-w-[52ch] text-[0.625rem] text-muted-foreground">
                Garis jalur dan titik KRB berasal dari data terkurasi; 3D memakai DEMNAS BIG, eksagerasi vertikal 1,35.
                Peta bukan pengganti peta topografi resmi.
              </p>
              <MagmaLayerToggle on={magmaOn} onToggle={setMagmaOn} loading={magma.loading} />
            </div>
            {magmaOn ? <MagmaLayerLegend className="mx-3 mb-3" /> : null}
          </section>

          <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="profile-title">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="profile-title" className="text-sm font-semibold">Profil jalur per pos</h2>
              <span className="text-[0.625rem] text-muted-foreground">jarak dari titik awal</span>
            </div>
            <TrailProfileChart trail={trail} summitElevationM={volcano?.elevation_m ?? null} className="mt-2" />
          </section>

          <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="weather-title">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="weather-title" className="text-sm font-semibold">Kondisi cuaca per jam</h2>
              <span className="text-[0.625rem] text-muted-foreground">
                {conditionState.data?.window_hours ?? 6} jam · {conditionState.data?.start ? formatDateTime(conditionState.data.start) : ""}
              </span>
            </div>
            {conditionState.loading && !conditionState.data ? (
              <div className="mt-3"><LoadingBlock rows={2} label="Mengambil prakiraan" /></div>
            ) : conditionState.data?.weather_error ? (
              <p className="mt-2 rounded-md border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">
                {conditionState.data.weather_error}
              </p>
            ) : (
              <WeatherHourStrip weather={weather} className="mt-3" />
            )}
            {weather?.class ? (
              <p className="mt-2 flex items-center gap-1.5 text-xs">
                <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: weatherInfo.color }} />
                Ringkasan cuaca: <strong>{weatherInfo.label}</strong>
                <span className="text-muted-foreground">— analisis KALDERA, terpisah dari status resmi</span>
              </p>
            ) : null}
          </section>

          <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="exposure-title">
            <h2 id="exposure-title" className="text-sm font-semibold">Paparan KRB per segmen</h2>
            {exposure ? (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[0, 1, 2, 3].map((level) => (
                    <div key={level} className="rounded-md border border-border/70 p-2">
                      <dt className="text-[0.625rem] text-muted-foreground">{krbLabel(level)}</dt>
                      <dd className="mt-0.5 font-mono text-base tabular">
                        {(exposure.percent_by_krb[`krb_${level}`] ?? 0).toFixed(1)}%
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-3 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                  <p>Panjang terhitung: {exposure.total_length_km.toFixed(2)} km</p>
                  <p>Jarak ke kawah: {exposure.distance_to_crater_m != null ? `${Math.round(exposure.distance_to_crater_m)} m` : "tidak tersedia"}</p>
                  <p className="sm:col-span-2">
                    Zona gerakan tanah: {exposure.ground_movement_zones.length ? exposure.ground_movement_zones.join(" · ") : "tidak tercatat"}
                  </p>
                </div>
                <p className="mt-2 text-[0.625rem] leading-relaxed text-muted-foreground">
                  Persentase dihitung dari panjang segmen antar titik; batas KRB pada titik adalah level tertinggi dari kedua ujung segmen.
                  Informasi ini bukan skor keselamatan.
                </p>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Paparan KRB belum dihitung untuk jalur ini.</p>
            )}
          </section>

          <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="poi-title">
            <h2 id="poi-title" className="text-sm font-semibold">Titik dan fasilitas</h2>
            {trail.pois.length ? (
              <ul className="mt-2 divide-y divide-border/60">
                {trail.pois.map((poi, index) => (
                  <li key={`${poi.name}-${index}`} className="flex items-center gap-2 py-2 text-sm">
                    <MapPin className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{poi.name}</span>
                    <span className="shrink-0 text-[0.625rem] text-muted-foreground">{poi.validation_status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Belum ada titik/POI terdaftar.</p>
            )}
          </section>
        </div>

        <div className="space-y-3">
          <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="gate-title">
            <h2 id="gate-title" className="text-sm font-semibold">Hasil gerbang keputusan</h2>
            {conditionState.loading && !gate ? (
              <div className="mt-3"><LoadingBlock rows={2} label="Mengevaluasi gerbang" /></div>
            ) : gate ? (
              <>
                <div className="mt-2 flex items-center gap-2">
                  {gate.status === "closed" ? (
                    <AlertTriangle className="size-4 text-status-4" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />
                  )}
                  <p className="text-sm font-medium">{gateMeta?.label}</p>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{gate.summary}</p>
                <dl className="mt-3 space-y-2 border-t border-border/60 pt-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Status resmi</dt>
                    <dd className="font-medium">{gate.level_label}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Kelas cuaca</dt>
                    <dd>{gate.weather_class ? weatherMeta(gate.weather_class).label : "belum dinilai"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Data resmi</dt>
                    <dd>{gate.source_time ?? "tidak tersedia"}</dd>
                  </div>
                </dl>
                {gate.status === "open_requires_ack" ? (
                  <p className="mt-2 rounded border border-status-2/40 bg-status-2/10 px-2 py-1.5 text-[0.6875rem]">
                    Level II: baca rekomendasi resmi sebelum melanjutkan rencana.
                  </p>
                ) : null}
                <p className="mt-2 text-[0.625rem] text-muted-foreground">{gate.disclaimer}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Gerbang tidak dapat dievaluasi tanpa data kondisi.</p>
            )}
          </section>

          <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="trail-facts">
            <h2 id="trail-facts" className="text-sm font-semibold">Data jalur</h2>
            <dl className="mt-2 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <Route className="size-4 text-muted-foreground" aria-hidden="true" />
                <dt className="text-muted-foreground">Jarak</dt>
                <dd className="ml-auto font-mono tabular">{trail.distance_km != null ? `${trail.distance_km} km` : "—"}</dd>
              </div>
              <div className="flex items-center gap-2">
                <TrendingUp className="size-4 text-muted-foreground" aria-hidden="true" />
                <dt className="text-muted-foreground">Tanjakan</dt>
                <dd className="ml-auto font-mono tabular">{trail.ascent_m != null ? `${Math.round(trail.ascent_m)} m` : "—"}</dd>
              </div>
              <div className="flex items-center gap-2">
                <Clock3 className="size-4 text-muted-foreground" aria-hidden="true" />
                <dt className="text-muted-foreground">Estimasi</dt>
                <dd className="ml-auto font-mono tabular">{formatDuration(estimatedHours)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[0.625rem] text-muted-foreground">
              Estimasi memakai aturan Naismith (4 km/jam + 600 m tanjakan/jam); bukan jadwal resmi.
              Status validasi: {trail.verified_at ? `terverifikasi ${formatDateTime(trail.verified_at)}` : "belum diverifikasi"}.
            </p>
          </section>

          {volcano ? (
            <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="volcano-status">
              <h2 id="volcano-status" className="text-sm font-semibold">Status gunung</h2>
              <p className="mt-2 flex items-center gap-2 text-sm">
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: levelMeta(volcano.level, volcano.level_label).color }} />
                {volcano.level_label}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Sumber MAGMA Indonesia, PVMBG · berlaku sejak {volcano.level_since ?? "tidak tersedia"}
              </p>
              <Link to={`/gunung/${volcano.code}`} className="mt-2 inline-block text-xs text-primary-ink underline decoration-dotted underline-offset-2">
                Buka detail gunung
              </Link>
            </section>
          ) : null}

          {conditionState.data ? (
            <SourceFooter
              source={conditionState.data.source}
              sourceTime={conditionState.data.source_time}
              fetchedAt={conditionState.data.fetched_at}
              stale={conditionState.data.stale}
              disclaimer={conditionState.data.disclaimer}
              className={cn("rounded-lg border border-border bg-card p-4")}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}
