import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useParams } from "react-router-dom"
import {
  AlertOctagon,
  BatteryMedium,
  Check,
  ChevronLeft,
  Crosshair,
  LocateFixed,
  MapPin,
  Satellite,
  ShieldAlert,
  Wifi,
  WifiOff,
} from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { loadPlan, checkIn, sendSos } from "@/services/plans"
import { findStoredPackageForTrail, type StoredPackage } from "@/offline/db"
import { enqueueCheckin, enqueueSos, pendingEventCount, syncPendingEvents } from "@/offline/sync"
import { useOnlineStatus } from "@/hooks/use-online"
import { useGeolocation } from "@/hooks/use-geolocation"
import { formatDateTime, formatTime } from "@/lib/format"
import { krbLabel } from "@/lib/status"
import { nearestExposurePoint, nearestPoi, TrailMap } from "@/components/map/trail-map"
import { Button } from "@/components/ui/button"
import { LoadingBlock } from "@/components/shared/feedback"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

type TrackPoint = { lat: number; lon: number; at: number }

export function HikingModePage() {
  const { token = "" } = useParams()
  const { online } = useOnlineStatus()
  const planState = useApi(`hike-plan:${token}`, (signal) => loadPlan(token, signal))
  const plan = planState.data
  const [stored, setStored] = useState<StoredPackage | null>(null)
  const [track, setTrack] = useState<TrackPoint[]>([])
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null)
  const [queued, setQueued] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const [sosOpen, setSosOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null)
  const lastPoint = useRef<TrackPoint | null>(null)

  const trail = useMemo(() => {
    if (!stored || !plan?.trail) return null
    return stored.trails.find((item) => item.id === plan.trail?.id) ?? stored.trails[0] ?? null
  }, [stored, plan])

  const geo = useGeolocation(Boolean(plan && plan.status !== "closed"))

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
    return <div className="min-h-dvh bg-[#0b1117] p-4 text-white"><LoadingBlock rows={3} label="Menyiapkan mode pendakian" /></div>
  }
  if (!plan) {
    return (
      <div className="min-h-dvh bg-[#0b1117] p-5 text-white">
        <p className="text-sm">Rencana tidak dapat dibuka. Periksa token atau koneksi.</p>
        <Link to="/rencana" className="mt-3 inline-block text-xs text-white/70 underline">Kembali ke rencana</Link>
      </div>
    )
  }

  const exposure = trail ? nearestExposurePoint(trail.exposure_points, geo.position?.lat ?? null, geo.position?.lon ?? null) : null
  const poi = trail ? nearestPoi(trail.pois, geo.position?.lat ?? null, geo.position?.lon ?? null) : null
  const gapWarning =
    track.length >= 2 && track[track.length - 1].at - track[track.length - 2].at > 10 * 60 * 1000
      ? "Ada jeda GPS lebih dari 10 menit; jejak tidak disambung lurus."
      : null

  return (
    <div className="flex min-h-dvh flex-col bg-[#0b1117] text-[#e8e4da]">
      <header className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <Link to={`/rencana/${token}`} aria-label="Kembali ke rencana" className="flex size-10 items-center justify-center rounded hover:bg-white/10">
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{plan.trail?.name ?? "Jalur"}</p>
          <p className="truncate text-[0.6875rem] text-white/50">
            {plan.hiker_name} · batas check-in {formatTime(plan.deadline)}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.625rem]", online ? "border-emerald-400/40 text-emerald-300" : "border-amber-400/50 text-amber-300")}>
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
          />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0b1117] p-6 text-center text-sm text-white/60">
            <MapPin className="size-5" aria-hidden="true" />
            <p>Geometri jalur tidak tersedia di perangkat ini.</p>
            <p className="text-[0.6875rem] text-white/40">Unduh paket offline dari halaman gunung sebelum berangkat.</p>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-1.5 p-2.5">
          {!geo.supported ? (
            <div className="pointer-events-auto rounded-md border border-white/15 bg-[#0b1117]/92 px-2.5 py-2 text-[0.6875rem] text-white/70">
              Perangkat ini tidak menyediakan GPS. Mode pendakian tetap menampilkan peta dan tombol darurat.
            </div>
          ) : !geo.position ? (
            <button
              type="button"
              onClick={geo.request}
              className="pointer-events-auto flex min-h-10 items-center gap-2 rounded-md border border-white/15 bg-[#0b1117]/92 px-3 text-left text-xs text-white/80"
            >
              <LocateFixed className="size-4 text-amber-300" aria-hidden="true" />
              Aktifkan lokasi untuk menampilkan posisi dan jejak
            </button>
          ) : (
            <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-white/12 bg-[#0b1117]/88 px-2.5 py-1.5 font-mono text-[0.625rem] text-white/70">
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
          {gapWarning ? (
            <div className="pointer-events-auto rounded-md border border-amber-400/40 bg-amber-400/10 px-2.5 py-1.5 text-[0.6875rem] text-amber-100">
              {gapWarning}
            </div>
          ) : null}
          {!online ? (
            <div className="pointer-events-auto rounded-md border border-amber-400/40 bg-[#0b1117]/92 px-2.5 py-1.5 text-[0.6875rem] text-amber-100">
              Offline. Snapshot {stored ? formatDateTime(stored.downloaded_at) : "tidak tersedia"}; kondisi dapat berubah.
              {queued > 0 ? ` ${queued} event menunggu sinkronisasi.` : ""}
            </div>
          ) : null}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 space-y-2 bg-gradient-to-t from-[#070c11] via-[#070c11]/85 to-transparent p-2.5 pb-3">
          <div className="pointer-events-auto grid grid-cols-2 gap-1.5 rounded-lg border border-white/12 bg-[#0b1117]/92 p-2 text-[0.6875rem]">
            <div>
              <p className="text-white/45">Posisi KRB terdekat</p>
              <p className="mt-0.5 text-white/85">{exposure ? krbLabel(exposure.krb_level) : "tidak tersedia"}</p>
            </div>
            <div>
              <p className="text-white/45">Titik terdekat</p>
              <p className="mt-0.5 truncate text-white/85">{poi?.name ?? "tidak tersedia"}</p>
            </div>
            <div className="col-span-2 border-t border-white/10 pt-1 text-[0.625rem] text-white/45">
              Perkiraan dari geometri tersimpan, bukan penilaian medan resmi.
            </div>
          </div>

          {message ? (
            <p role="status" className="pointer-events-auto rounded-md border border-white/15 bg-[#0b1117]/92 px-2.5 py-1.5 text-[0.6875rem] text-white/80">
              {message}
            </p>
          ) : null}

          <div className="pointer-events-auto grid grid-cols-[1fr_auto] gap-2">
            <Button
              onClick={doCheckin}
              disabled={busy}
              className="min-h-14 bg-emerald-500 text-[#07120d] hover:bg-emerald-400"
            >
              <Check className="size-5" aria-hidden="true" />
              Check-in sekarang
            </Button>
            <Button
              onClick={() => setSosOpen(true)}
              disabled={busy}
              className="min-h-14 min-w-[112px] bg-red-600 text-white hover:bg-red-500"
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
          <DialogFooter>
            <Button variant="outline" onClick={() => setSosOpen(false)}>Batal</Button>
            <Button variant="destructive" onClick={doSos} disabled={busy}>
              <ShieldAlert className="size-4" aria-hidden="true" />
              Kirim SOS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
