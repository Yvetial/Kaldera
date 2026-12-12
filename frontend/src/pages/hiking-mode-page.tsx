import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useParams } from "react-router-dom"
import {
  AlertOctagon,
  BatteryMedium,
  Check,
  ChevronLeft,
  CloudUpload,
  Crosshair,
  Footprints,
  LocateFixed,
  MapPin,
  Mountain,
  Satellite,
  Share2,
  ShieldAlert,
  Timer,
  Wifi,
  WifiOff,
} from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { loadPlan, checkIn, sendSos } from "@/services/plans"
import { findStoredPackageForTrail, type StoredPackage } from "@/offline/db"
import { enqueueCheckin, enqueueSos, pendingEventCount, saveHikeToAccount, syncPendingEvents } from "@/offline/sync"
import { useOnlineStatus } from "@/hooks/use-online"
import { useGeolocation } from "@/hooks/use-geolocation"
import { useMagmaLayer } from "@/hooks/use-magma-layer"
import { MagmaLayerToggle } from "@/components/map/magma-layer-control"
import { formatDateTime, formatTime } from "@/lib/format"
import { krbLabel } from "@/lib/status"
import { cachePlan, cacheTrack, hikeRecordId, readCachedPlan, readCachedTrack } from "@/lib/plan-store"
import { ascentBetween, matchRoute, naismithMinutes, toRoutePoints } from "@/lib/route-progress"
import { buildShareCardData, type ShareCardData } from "@/lib/share-card"
import { nearestExposurePoint, nearestPoi, TrailMap } from "@/components/map/trail-map"
import { Button } from "@/components/ui/button"
import { LoadingBlock } from "@/components/shared/feedback"
import { ShareHikeDialog } from "@/components/share/share-hike-dialog"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { Plan } from "@/types/api"

type TrackPoint = { lat: number; lon: number; at: number }

export function HikingModePage() {
  const { token = "" } = useParams()
  const { online } = useOnlineStatus()
  const planState = useApi(`hike-plan:${token}`, (signal) => loadPlan(token, signal))
  // Salinan lokal: mode pendakian harus bisa dibuka tanpa sinyal.
  const cached = useMemo(() => readCachedPlan<Plan>(token), [token])
  const plan = planState.data ?? cached
  const [stored, setStored] = useState<StoredPackage | null>(null)
  const [track, setTrack] = useState<TrackPoint[]>(() => readCachedTrack<TrackPoint>(token))
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null)
  const [queued, setQueued] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const [sosOpen, setSosOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [shareData, setShareData] = useState<ShareCardData | null>(null)
  const [busy, setBusy] = useState(false)
  const [follow, setFollow] = useState(true)
  const [magmaOn, setMagmaOn] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null)
  const lastPoint = useRef<TrackPoint | null>(null)

  useEffect(() => {
    if (planState.data) cachePlan(token, planState.data)
  }, [planState.data, token])

  useEffect(() => {
    if (track.length) cacheTrack(token, track)
  }, [track, token])

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  const trail = useMemo(() => {
    if (!stored || !plan?.trail) return null
    return stored.trails.find((item) => item.id === plan.trail?.id) ?? stored.trails[0] ?? null
  }, [stored, plan])

  const geo = useGeolocation(Boolean(plan && plan.status !== "closed"))
  // Lapisan MAGMA sedunia dimuat sekali; dipakai peta jalur di mode pendakian.
  const magma = useMagmaLayer(magmaOn)

  const routePoints = useMemo(() => toRoutePoints(trail?.geometry ?? []), [trail])
  const match = useMemo(
    () =>
      geo.position && routePoints.length > 1
        ? matchRoute(routePoints, geo.position.lat, geo.position.lon)
        : null,
    [geo.position, routePoints],
  )
  const trackKm = useMemo(() => {
    let total = 0
    for (let index = 1; index < track.length; index += 1) {
      const a = track[index - 1]
      const b = track[index]
      const phi1 = (a.lat * Math.PI) / 180
      const phi2 = (b.lat * Math.PI) / 180
      const dPhi = phi2 - phi1
      const dLambda = ((b.lon - a.lon) * Math.PI) / 180
      const h = Math.sin(dPhi / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2
      total += 2 * 6_371_000 * Math.asin(Math.sqrt(h))
    }
    return total / 1000
  }, [track])

  useEffect(() => {
    if (!plan?.trail) return
    findStoredPackageForTrail(plan.trail.id).then(setStored)
    pendingEventCount(token).then(setQueued)
  }, [plan, token])

  useEffect(() => {
    if (!geo.position) return
    const point = { lat: geo.position.lat, lon: geo.position.lon, at: geo.position.at }
    const previous = lastPoint.current
    if (previous) {
      const elapsed = point.at - previous.at
      if (elapsed < 8000) return
    }
    lastPoint.current = point
    setTrack((current) => [...current.slice(-400), point])
  }, [geo.position])

  useEffect(() => {
    if (!("getBattery" in navigator)) return
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> }
    nav.getBattery?.().then((manager) => {
      setBattery({ level: manager.level, charging: manager.charging })
      const update = () => setBattery({ level: manager.level, charging: manager.charging })
      ;(manager as unknown as EventTarget).addEventListener("levelchange", update)
      ;(manager as unknown as EventTarget).addEventListener("chargingchange", update)
    })
  }, [])

  useEffect(() => {
    if (!("wakeLock" in navigator)) return
    const nav = navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } }
    nav.wakeLock
      ?.request("screen")
      .then((lock) => {
        wakeLock.current = lock
      })
      .catch(() => {
        setMessage("Layar tidak dapat dijaga tetap menyala; hemat daya secara manual.")
      })
    return () => {
      wakeLock.current?.release().catch(() => undefined)
    }
  }, [])

  useEffect(() => {
    if (!online) return
    syncPendingEvents(token).then((result) => {
      if (result.sent > 0) setMessage(`${result.sent} event tertunda terkirim.`)
      pendingEventCount(token).then(setQueued)
    })
  }, [online, token])

  const doCheckin = async () => {
    setBusy(true)
    setMessage(null)
    const coords = geo.position ? { latitude: geo.position.lat, longitude: geo.position.lon } : { latitude: null, longitude: null }
    if (!online) {
      await enqueueCheckin(token, { ...coords, checked_at: new Date().toISOString() })
      setQueued(await pendingEventCount(token))
      setMessage("Check-in tersimpan di perangkat; belum terkirim.")
      setBusy(false)
      return
    }
    try {
      await checkIn(token, {
        client_event_id: crypto.randomUUID().replace(/-/g, "").slice(0, 32),
        checked_at: new Date().toISOString(),
        ...coords,
        kind: "hiking-mode",
      })
      setMessage("Check-in terkirim ke server.")
    } catch {
      await enqueueCheckin(token, { ...coords, checked_at: new Date().toISOString() })
      setQueued(await pendingEventCount(token))
      setMessage("Check-in gagal terkirim; masuk antrean lokal.")
    } finally {
      setBusy(false)
    }
  }

  const doSos = async () => {
    setSosOpen(false)
    setBusy(true)
    const coords = geo.position ? { latitude: geo.position.lat, longitude: geo.position.lon } : { latitude: null, longitude: null }
    if (!online) {
      await enqueueSos(token, { ...coords, client_time: new Date().toISOString() })
      setQueued(await pendingEventCount(token))
      setMessage("SOS tersimpan di perangkat; status belum terkirim.")
      setBusy(false)
      return
    }
    try {
      const receipt = await sendSos(token, {
        client_event_id: crypto.randomUUID().replace(/-/g, "").slice(0, 32),
        client_time: new Date().toISOString(),
        ...coords,
      })
      setMessage(`SOS: ${receipt.status_label}.`)
    } catch {
      await enqueueSos(token, { ...coords, client_time: new Date().toISOString() })
      setQueued(await pendingEventCount(token))
      setMessage("SOS gagal terkirim; tersimpan lokal.")
    } finally {
      setBusy(false)
    }
  }

  if (planState.loading && !plan) {
    return <div className="min-h-dvh bg-sidebar p-4 text-white"><LoadingBlock rows={3} label="Menyiapkan mode pendakian" /></div>
  }
  if (!plan) {
    return (
      <div className="min-h-dvh bg-sidebar p-5 text-white">
        <p className="text-sm">Rencana tidak dapat dibuka. Periksa token atau koneksi.</p>
        <Link to="/rencana" className="mt-3 inline-block text-xs text-white/70 underline">Kembali ke rencana</Link>
      </div>
    )
  }

  const hikeWindow = () => {
    const startedAt = track.length ? new Date(track[0].at).toISOString() : plan.start_at
    const endedAt = track.length
      ? new Date(track[track.length - 1].at).toISOString()
      : new Date().toISOString()
    const durationMin = Math.max(
      0,
      Math.round((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60000),
    )
    return { startedAt, endedAt, durationMin }
  }

  const openShare = () => {
    const { startedAt, endedAt, durationMin } = hikeWindow()
    const bundleTrail = stored?.bundle.trails.find(
      (item) => item.id === (plan.trail?.id ?? trail?.id),
    )
    setShareData(
      buildShareCardData({
        plan,
        trail,
        volcano: stored?.volcano ?? null,
        track,
        trackKm,
        startedAt,
        finishedAt: endedAt,
        durationMin,
        risks: bundleTrail?.segment_hypothermia_risk ?? [],
      }),
    )
    setShareOpen(true)
  }

  const doSaveHike = async () => {
    setBusy(true)
    setMessage(null)
    const { startedAt, endedAt, durationMin } = hikeWindow()
    try {
      const result = await saveHikeToAccount({
        client_record_id: hikeRecordId(token),
        plan_token: token,
        trail_id: plan.trail?.id ?? null,
        mountain_name: trail?.mountain ?? null,
        trail_name: plan.trail?.name ?? null,
        started_at: startedAt,
        ended_at: endedAt,
        track: track.map((point) => ({ lat: point.lat, lon: point.lon, at: point.at })),
        stats: {
          distance_km: Number(trackKm.toFixed(3)),
          duration_min: durationMin,
          points: track.length,
        },
      })
      setMessage(
        result === "synced"
          ? "Riwayat pendakian tersimpan ke akun."
          : "Riwayat tersimpan di perangkat; akan dikirim ke akun saat online dan sudah masuk.",
      )
      openShare()
    } finally {
      setBusy(false)
    }
  }

  const exposure = trail ? nearestExposurePoint(trail.exposure_points, geo.position?.lat ?? null, geo.position?.lon ?? null) : null
  const poi = trail ? nearestPoi(trail.pois, geo.position?.lat ?? null, geo.position?.lon ?? null) : null
  const gapWarning =
    track.length >= 2 && track[track.length - 1].at - track[track.length - 2].at > 10 * 60 * 1000
      ? "Ada jeda GPS lebih dari 10 menit; jejak tidak disambung lurus."
      : null

  const remainingAscent = match ? ascentBetween(routePoints, match.index, routePoints.length - 1) : null
  const etaMinutes = match ? naismithMinutes(match.remainingM, remainingAscent ?? 0) : null
  const progressPct = match && match.totalM > 0 ? Math.min(100, (match.alongM / match.totalM) * 100) : null
  const offRoute = Boolean(match && match.offsetM > 120)
  const minutesLeft = Math.round((new Date(plan.deadline).getTime() - nowMs) / 60000)
  const lastCheckin = plan.checkins?.length ? plan.checkins[plan.checkins.length - 1] : null

  return (
    <main aria-label="Mode pendakian" className="flex min-h-dvh flex-col bg-sidebar text-white">
      <header className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <Link to={`/rencana/${token}`} aria-label="Kembali ke rencana" className="flex size-10 items-center justify-center rounded hover:bg-white/10">
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{plan.trail?.name ?? "Jalur"}</p>
          <p className="truncate text-[0.6875rem] text-white/50">
            {plan.hiker_name} ·{" "}
            <span className={cn(minutesLeft < 0 && "font-semibold text-status-4")}>
              {minutesLeft < 0 ? `lewat ${Math.abs(minutesLeft)} menit` : `check-in ${formatTime(plan.deadline)}`}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={follow}
            aria-label={follow ? "Berhenti mengikuti posisi" : "Ikuti posisi saya"}
            onClick={() => setFollow((value) => !value)}
            disabled={!geo.position}
            className={cn(
              "flex size-10 items-center justify-center rounded-full border transition-colors disabled:opacity-40",
              follow ? "border-primary/60 bg-primary/20 text-primary" : "border-white/15 text-white/60",
            )}
          >
            <Crosshair className="size-4" aria-hidden="true" />
          </button>
          <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.625rem]", online ? "border-emerald-400/50 text-emerald-300" : "border-amber-400/50 text-amber-300")}>
            {online ? <Wifi className="size-3" aria-hidden="true" /> : <WifiOff className="size-3" aria-hidden="true" />}
            {online ? "online" : "offline"}
          </span>
          {battery ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2 py-0.5 font-mono text-[0.625rem] text-white/60">
              <BatteryMedium className="size-3" aria-hidden="true" />
              {Math.round(battery.level * 100)}%
            </span>
          ) : null}
        </div>
      </header>

      <div className="relative flex-1">
        {trail ? (
          <TrailMap
            trail={trail}
            className="absolute inset-0 h-full rounded-none border-0"
            showExposure
            showPois
            position={geo.position ? { lat: geo.position.lat, lon: geo.position.lon } : null}
            track={track}
            progressM={match?.alongM ?? null}
            follow={follow}
            hazardFeatures={magma.features}
            hazardOn={magmaOn}
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-sidebar p-6 text-center text-sm text-white/60">
            <MapPin className="size-5" aria-hidden="true" />
            <p>Geometri jalur tidak tersedia di perangkat ini.</p>
            <p className="text-[0.6875rem] text-white/40">Unduh paket offline dari halaman gunung sebelum berangkat.</p>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-1.5 p-2.5">

          {!geo.supported ? (
            <div className="pointer-events-auto rounded-md border border-white/15 bg-sidebar/92 px-2.5 py-2 text-[0.6875rem] text-white/70">
              Perangkat ini tidak menyediakan GPS. Mode pendakian tetap menampilkan peta dan tombol darurat.
            </div>
          ) : !geo.position ? (
            <button
              type="button"
              onClick={geo.request}
              className="pointer-events-auto flex min-h-10 items-center gap-2 rounded-md border border-white/15 bg-sidebar/92 px-3 text-left text-xs text-white/80"
            >
              <LocateFixed className="size-4 text-amber-300" aria-hidden="true" />
              Aktifkan lokasi untuk menampilkan posisi dan jejak
            </button>
          ) : (
            <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-white/12 bg-sidebar/88 px-2.5 py-1.5 font-mono text-[0.625rem] text-white/70">
              <Satellite className="size-3.5 text-emerald-300" aria-hidden="true" />
              {geo.position.lat.toFixed(5)}, {geo.position.lon.toFixed(5)} · ±{Math.round(geo.position.accuracyM)} m ·{" "}
              {formatTime(new Date(geo.position.at).toISOString())}
            </div>
          )}
          {geo.error ? (
            <div className="pointer-events-auto rounded-md border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[0.6875rem] text-amber-100">
              {geo.error}
            </div>
          ) : null}
          {trail ? (
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <MagmaLayerToggle
                on={magmaOn}
                onToggle={setMagmaOn}
                loading={magma.loading}
                className="border-white/15 bg-sidebar/92 text-white/80 hover:bg-sidebar"
              />
              {magmaOn ? (
                <p className="rounded-md border border-white/12 bg-sidebar/92 px-2 py-1 text-[0.5625rem] text-white/65">
                  Gempa &lt;30 km merah · 30–70 km jingga · &gt;70 km kuning · gerakan tanah hijau. Bukan peringatan resmi.
                </p>
              ) : null}
            </div>
          ) : null}
          {gapWarning ? (
            <div className="pointer-events-auto rounded-md border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[0.6875rem] text-amber-100">
              {gapWarning}
            </div>
          ) : null}
          {offRoute && match ? (
            <div
              role="alert"
              className="pointer-events-auto rounded-md border border-status-4/50 bg-status-4/15 px-2.5 py-1.5 text-[0.6875rem] text-white"
            >
              Perkiraan {Math.round(match.offsetM)} m dari garis jalur tersimpan. Periksa peta dan jejak sebelum lanjut.
            </div>
          ) : null}
          {!online ? (
            <div className="pointer-events-auto rounded-md border border-amber-400/40 bg-sidebar/92 px-2.5 py-1.5 text-[0.6875rem] text-amber-100">
              Offline. Snapshot {stored ? formatDateTime(stored.downloaded_at) : "tidak tersedia"}; kondisi dapat berubah.
              {queued > 0 ? ` ${queued} event menunggu sinkronisasi.` : ""}
            </div>
          ) : null}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 space-y-2 bg-gradient-to-t from-map-deep via-map-deep/85 to-transparent p-2.5 pb-3">
          <div className="pointer-events-auto rounded-lg border border-white/12 bg-sidebar/92 p-2 text-[0.6875rem]">
            {match ? (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="flex items-center gap-1 text-white/45">
                    <Footprints className="size-3" aria-hidden="true" />
                    Progres jalur
                  </p>
                  <p className="font-mono tabular text-white/80">{progressPct != null ? `${Math.round(progressPct)}%` : "—"}</p>
                </div>
                <div
                  className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/12"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progressPct != null ? Math.round(progressPct) : undefined}
                  aria-label="Progres sepanjang jalur"
                >
                  <span className="block h-full rounded-full bg-pine" style={{ width: `${progressPct ?? 0}%` }} />
                </div>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  <div>
                    <p className="text-white/45">Sisa jarak</p>
                    <p className="mt-0.5 font-mono tabular text-white/85">{(match.remainingM / 1000).toFixed(2)} km</p>
                  </div>
                  <div>
                    <p className="text-white/45">Sisa tanjakan</p>
                    <p className="mt-0.5 font-mono tabular text-white/85">
                      {remainingAscent != null ? `${Math.round(remainingAscent)} m` : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/45">Estimasi Naismith</p>
                    <p className="mt-0.5 font-mono tabular text-white/85">
                      {etaMinutes != null ? `${Math.floor(etaMinutes / 60)}j ${etaMinutes % 60}m` : "—"}
                    </p>
                  </div>
                </div>
                {match.elevationM != null ? (
                  <p className="mt-1 flex items-center gap-1 text-white/55">
                    <Mountain className="size-3" aria-hidden="true" />
                    Elevasi perkiraan {Math.round(match.elevationM)} mdpl · {match.offsetM < 40 ? "di jalur" : `${Math.round(match.offsetM)} m dari jalur`}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-white/55">
                {geo.position ? "Menghitung posisi pada jalur…" : "Aktifkan lokasi untuk menghitung progres, sisa jarak, dan estimasi waktu."}
              </p>
            )}
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 border-t border-white/10 pt-1.5">
              <div>
                <p className="text-white/45">KRB terdekat</p>
                <p className="mt-0.5 text-white/85">{exposure ? krbLabel(exposure.krb_level) : "tidak tersedia"}</p>
              </div>
              <div>
                <p className="text-white/45">Titik terdekat</p>
                <p className="mt-0.5 truncate text-white/85">{poi?.name ?? "tidak tersedia"}</p>
              </div>
              <div>
                <p className="text-white/45">Jejak terekam</p>
                <p className="mt-0.5 font-mono tabular text-white/85">{trackKm.toFixed(2)} km</p>
              </div>
              <div>
                <p className="text-white/45">Check-in terakhir</p>
                <p className="mt-0.5 text-white/85">
                  {lastCheckin ? formatTime(lastCheckin.checked_at) : "belum ada"}
                </p>
              </div>
            </div>
            <p className="mt-1.5 flex items-center gap-1 text-[0.625rem] leading-snug text-white/40">
              <Timer className="size-3" aria-hidden="true" />
              Perkiraan dari geometri tersimpan, bukan penilaian medan resmi.
            </p>
          </div>

          {message ? (
            <p role="status" className="pointer-events-auto rounded-md border border-white/15 bg-sidebar/92 px-2.5 py-1.5 text-[0.6875rem] text-white/80">
              {message}
            </p>
          ) : null}

          <div className="pointer-events-auto grid grid-cols-[1fr_auto] gap-2">
            <Button
              onClick={doSaveHike}
              disabled={busy || !track.length}
              variant="outline"
              className="border-white/20 bg-sidebar/80 text-white hover:bg-white/10"
            >
              <CloudUpload className="size-4" aria-hidden="true" />
              Simpan ke akun
            </Button>
            <Button
              onClick={openShare}
              disabled={!track.length || busy}
              variant="outline"
              aria-label="Bagikan kartu pendakian"
              className="border-white/20 bg-sidebar/80 text-white hover:bg-white/10"
            >
              <Share2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="pointer-events-auto grid grid-cols-[1fr_auto] gap-2">
            <Button
              onClick={doCheckin}
              disabled={busy}
              className="min-h-14 bg-pine text-white hover:bg-pine/90"
            >
              <Check className="size-5" aria-hidden="true" />
              Check-in sekarang
            </Button>
            <Button
              onClick={() => setSosOpen(true)}
              disabled={busy}
              className="min-h-14 min-w-[112px] bg-status-4 text-white hover:bg-status-4/90"
            >
              <AlertOctagon className="size-5" aria-hidden="true" />
              SOS
            </Button>
          </div>
          <p className="pointer-events-auto flex items-center gap-1 text-[0.625rem] text-white/40">
            <Crosshair className="size-3" aria-hidden="true" />
            Jejak hanya direkam saat layar ini terbuka; celah GPS tidak disambung.
          </p>
        </div>
      </div>

      <Dialog open={sosOpen} onOpenChange={setSosOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kirim SOS darurat?</DialogTitle>
            <DialogDescription>
              Koordinat terakhir dan waktu akan dikirim ke server serta kontak tepercaya. Status hanya diklaim setelah server
              mengonfirmasi. Untuk keadaan darurat, hubungi 112 atau Basarnas.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-border bg-muted/50 p-2.5 text-[0.6875rem] leading-relaxed">
            <p className="font-semibold">Nomor darurat resmi</p>
            <p className="mt-1">
              <a className="underline" href="tel:112">112</a> (darurat nasional) ·{" "}
              <a className="underline" href="tel:115">115</a> (Basarnas) ·{" "}
              <a className="underline" href="tel:119">119</a> (kesehatan)
            </p>
            <p className="mt-1 text-muted-foreground">
              Panggilan telepon tetap jalur utama saat sinyal data buruk. KALDERA bukan kanal peringatan resmi.
            </p>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSosOpen(false)}>Batal</Button>
            <Button variant="destructive" onClick={doSos} disabled={busy}>
              <ShieldAlert className="size-4" aria-hidden="true" />
              Kirim SOS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ShareHikeDialog open={shareOpen} onOpenChange={setShareOpen} data={shareData} />
    </main>
  )
}
