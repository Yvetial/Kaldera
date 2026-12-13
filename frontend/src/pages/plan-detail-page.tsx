import { useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { AlertOctagon, ArrowLeft, CheckCircle2, Clock3, CloudUpload, Footprints, MapPin, PhoneCall, Radio, ShieldAlert } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { checkIn, closePlan, loadPlan, sendSos } from "@/services/plans"
import type { Plan } from "@/types/api"
import { loadTrail } from "@/services/trails"
import { loadVolcano } from "@/services/volcanoes"
import { archiveCachedHike, enqueueCheckin, enqueueClose, enqueueSos, syncPendingEvents } from "@/offline/sync"
import { useOnlineStatus } from "@/hooks/use-online"
import { formatDateTime, formatRelative } from "@/lib/format"
import { cachePlan, hikeSyncedAt, markSavedPlanClosed, readCachedPlan, readCachedTrack } from "@/lib/plan-store"
import { PRIMARY_EMERGENCY_NUMBER } from "@/lib/emergency"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { LoadingBlock, ErrorState } from "@/components/shared/feedback"
import { OfflineBadge } from "@/components/shared/notices"
import { TrailPreview } from "@/components/trails/trail-preview"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export function PlanDetailPage() {
  const { token = "" } = useParams()
  const { online } = useOnlineStatus()
  const state = useApi(`plan:${token}`, (signal) => loadPlan(token, signal))
  // Tanpa sinyal, buka salinan terakhir yang tersimpan di perangkat.
  const cachedPlan = useMemo(() => readCachedPlan<Plan>(token), [token])
  const plan = state.data ?? (state.error ? cachedPlan : null)
  const [busy, setBusy] = useState<"checkin" | "sos" | "close" | "sync" | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [sosOpen, setSosOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [syncedAt, setSyncedAt] = useState<string | null>(() => hikeSyncedAt(token))
  // Jejak yang masih tersimpan di perangkat; dasar tombol sinkron manual.
  const cachedTrack = useMemo(
    () => readCachedTrack<{ lat: number; lon: number; at: number }>(token),
    [token],
  )

  useEffect(() => {
    if (state.data) cachePlan(token, state.data)
  }, [state.data, token])

  useEffect(() => {
    if (online) syncPendingEvents(token).then((result) => {
      if (result.sent > 0) state.reload()
    })
  }, [online, token]) // eslint-disable-line react-hooks/exhaustive-deps

  const trailId = plan?.trail?.id ?? null
  const magmaCode = plan?.trail?.magma_code ?? null
  // Peta jalur tetap tersedia di halaman rencana tersimpan, bukan hanya saat
  // menyusun rencana: geometri + puncak dimuat sekali per rencana.
  const trailState = useApi(`plan-trail:${trailId ?? "none"}`, (signal) =>
    trailId ? loadTrail(trailId, signal) : Promise.resolve(null),
  )
  const volcanoState = useApi(`plan-volcano:${magmaCode ?? "none"}`, (signal) =>
    magmaCode ? loadVolcano(magmaCode, signal) : Promise.resolve(null),
  )
  const previewMountain = volcanoState.data
    ? {
        name: volcanoState.data.name,
        latitude: volcanoState.data.latitude,
        longitude: volcanoState.data.longitude,
        elevation_m: volcanoState.data.elevation_m,
      }
    : null

  if (state.loading && !plan) {
    return <div className="mx-auto w-full max-w-4xl p-4"><LoadingBlock rows={3} label="Memuat rencana" /></div>
  }
  if (!plan) {
    return (
      <div className="mx-auto w-full max-w-2xl p-4">
        <h1 className="sr-only">Rencana pendakian</h1>
        <ErrorState
          title="Rencana tidak dapat dibuka"
          message={state.error?.message ?? "Tautan rencana tidak valid atau sudah ditutup."}
          onRetry={state.reload}
        />
        <Button asChild variant="outline" className="mt-3"><Link to="/rencana">Buat rencana baru</Link></Button>
      </div>
    )
  }

  const active = plan.status !== "closed"
  const checkin = async () => {
    setBusy("checkin")
    setMessage(null)
    const position = await new Promise<GeolocationPosition | null>((resolve) => {
      if (!navigator.geolocation) return resolve(null)
      navigator.geolocation.getCurrentPosition(
        (value) => resolve(value),
        () => resolve(null),
        { timeout: 6000, maximumAge: 60000 },
      )
    })
    const coords = position ? { latitude: position.coords.latitude, longitude: position.coords.longitude } : { latitude: null, longitude: null }
    const eventId = crypto.randomUUID().replace(/-/g, "").slice(0, 32)
    if (!online) {
      await enqueueCheckin(token, { ...coords, checked_at: new Date().toISOString() })
      setMessage("Check-in tersimpan di perangkat; belum terkirim.")
      setBusy(null)
      return
    }
    try {
      await checkIn(token, {
        client_event_id: eventId,
        checked_at: new Date().toISOString(),
        ...coords,
        kind: "manual",
      })
      setMessage("Check-in terkirim.")
      state.reload()
    } catch {
      await enqueueCheckin(token, { ...coords, checked_at: new Date().toISOString() })
      setMessage("Check-in gagal terkirim; menunggu di perangkat.")
    } finally {
      setBusy(null)
    }
  }

  const sos = async () => {
    setSosOpen(false)
    setBusy("sos")
    setMessage(null)
    const position = await new Promise<GeolocationPosition | null>((resolve) => {
      if (!navigator.geolocation) return resolve(null)
      navigator.geolocation.getCurrentPosition((value) => resolve(value), () => resolve(null), { timeout: 6000 })
    })
    const coords = position ? { latitude: position.coords.latitude, longitude: position.coords.longitude } : { latitude: null, longitude: null }
    if (!online) {
      await enqueueSos(token, { ...coords, client_time: new Date().toISOString() })
      setMessage("SOS tersimpan di perangkat; belum terkirim. Cari sinyal atau hubungi nomor darurat.")
      setBusy(null)
      return
    }
    try {
      const receipt = await sendSos(token, {
        client_event_id: crypto.randomUUID().replace(/-/g, "").slice(0, 32),
        client_time: new Date().toISOString(),
        ...coords,
      })
      setMessage(`SOS: ${receipt.status_label}. Koordinat ${coords.latitude ?? "tidak tersedia"}.`)
      state.reload()
    } catch {
      await enqueueSos(token, { ...coords, client_time: new Date().toISOString() })
      setMessage("SOS gagal terkirim; menunggu di perangkat.")
    } finally {
      setBusy(null)
    }
  }

  const close = async () => {
    setCloseOpen(false)
    setBusy("close")
    try {
      // Riwayat disimpan LEBIH DULU: menutup rencana tidak boleh membuat jejak
      // GPS yang sudah direkam hilang sebelum sempat disinkronkan ke akun.
      const archived = await archiveCachedHike(token, plan)
      if (online) {
        await closePlan(token)
      } else {
        // Tanpa sinyal: tutup lokal, kirim penutupan saat jaringan kembali.
        await enqueueClose(token)
      }
      // Entri tetap ada di daftar perangkat, hanya ditandai selesai.
      markSavedPlanClosed(token)
      const closing = online
        ? "Rencana ditutup"
        : "Rencana ditutup di perangkat; penutupan dikirim saat terhubung"
      setMessage(
        archived === "synced"
          ? `${closing}; riwayat pendakian sudah tersimpan ke akun.`
          : archived === "queued"
            ? `${closing}; riwayat menunggu di perangkat.`
            : `${closing}. Belum ada jejak GPS yang bisa disimpan ke akun.`,
      )
      setSyncedAt(archived === "synced" ? new Date().toISOString() : null)
      state.reload()
    } catch {
      setMessage("Rencana tidak dapat ditutup. Coba lagi saat terhubung.")
    } finally {
      setBusy(null)
    }
  }

  const syncHike = async () => {
    setBusy("sync")
    try {
      // Idempoten: kunci catatan tetap sama, jadi menekan dua kali hanya
      // memperbarui catatan yang sama di akun.
      const result = await archiveCachedHike(token, plan)
      if (result === "synced") {
        const now = new Date().toISOString()
        setSyncedAt(now)
        setMessage("Riwayat pendakian tersimpan ke akun.")
      } else if (result === "queued") {
        setMessage("Riwayat menunggu di perangkat.")
      } else {
        setMessage("Tidak ada jejak GPS tersimpan untuk rencana ini.")
      }
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-3 pb-10 pt-3 sm:px-4">
      <div className="mb-3 flex min-w-0 flex-wrap items-center gap-2">
        <Button asChild variant="outline" size="sm" className="min-h-11 shrink-0 rounded-lg px-3">
          <Link to="/rencana">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Kembali ke Rencana
          </Link>
        </Button>
        <p className="min-w-0 truncate text-xs text-muted-foreground">Rencana · {plan.hiker_name}</p>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className={plan.status === "closed" ? "text-muted-foreground" : plan.status === "overdue" ? "text-status-4" : "text-status-1"}>
              {plan.status === "active" ? <CheckCircle2 className="size-4" aria-hidden="true" /> : <Clock3 className="size-4" aria-hidden="true" />}
            </span>
            <p className="text-sm font-medium">
              {plan.status === "active" ? "Rencana aktif" : plan.status === "closed" ? "Rencana ditutup" : `Status: ${plan.status}`}
            </p>
            <OfflineBadge online={online} />
          </div>
          <h1 className="mt-1 text-2xl font-semibold">{plan.hiker_name}</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {plan.trail ? <Link to={`/jalur/${plan.trail.id}`} className="underline decoration-dotted underline-offset-2">{plan.trail.name}</Link> : "Jalur tidak tersedia"}
            {active ? " · mulai " : " · "}
            {formatDateTime(plan.start_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {active ? (
            <>
              <Button asChild size="sm">
                <Link to={`/rencana/${plan.token}/pendakian`}>
                  <Footprints className="size-3.5" aria-hidden="true" />
                  Mode Pendakian
                </Link>
              </Button>
              <Button variant="outline" size="sm" onClick={checkin} disabled={busy !== null}>
                {busy === "checkin" ? "Check-in…" : "Check-in"}
              </Button>
            </>
          ) : null}
          {active ? (
            <Button variant="destructive" size="sm" onClick={() => setSosOpen(true)} disabled={busy !== null}>
              <AlertOctagon className="size-3.5" aria-hidden="true" />
              SOS
            </Button>
          ) : null}
        </div>
      </header>

      {plan.trail ? (
        <TrailPreview className="mt-3" trail={trailState.data} mountain={previewMountain} />
      ) : null}

      <div className="mt-3 space-y-2">
        {message ? (
          <Alert variant="default" role="status">
            <AlertTitle>Status aksi</AlertTitle>
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        ) : null}
        {plan.status === "overdue" ? (
          <Alert variant="destructive">
            <AlertTitle>Check-in terlewat</AlertTitle>
            <AlertDescription>Batas check-in {formatDateTime(plan.deadline)}. Kontak tepercaya dapat menerima pemberitahuan otomatis.</AlertDescription>
          </Alert>
        ) : null}
        <div className="rounded-lg border border-border bg-card p-3.5">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[0.625rem] text-muted-foreground">Batas check-in</dt>
              <dd className="mt-0.5 font-mono text-xs">{formatDateTime(plan.deadline)}</dd>
            </div>
            <div>
              <dt className="text-[0.625rem] text-muted-foreground">Target turun</dt>
              <dd className="mt-0.5 font-mono text-xs">{formatDateTime(plan.expected_down_at)}</dd>
            </div>
            <div>
              <dt className="text-[0.625rem] text-muted-foreground">Toleransi</dt>
              <dd className="mt-0.5 font-mono text-xs">{plan.tolerance_minutes} menit</dd>
            </div>
            <div>
              <dt className="text-[0.625rem] text-muted-foreground">Kontak tepercaya</dt>
              <dd className="mt-0.5 truncate text-xs">{plan.contact_name ?? "tidak tersedia"} {plan.has_contact_email ? "· email" : ""} {plan.has_contact_phone ? "· telepon" : ""}</dd>
              {plan.has_contact_phone && !plan.has_contact_email ? (
                <dd className="mt-1 text-[0.625rem] text-status-3">
                  Kontak ini tidak punya email, jadi peringatan keterlambatan dan SOS tidak dikirim otomatis — hubungi lewat telepon.
                </dd>
              ) : null}
            </div>
          </dl>
          <p className="mt-2 text-[0.625rem] text-muted-foreground">
            Posisi terakhir diketahui {plan.last_known.at ? formatRelative(plan.last_known.at) : "belum ada"}, bukan pelacakan langsung.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="checkins-title">
          <h2 id="checkins-title" className="flex items-center gap-2 text-sm font-semibold">
            <Radio className="size-4 text-muted-foreground" aria-hidden="true" />
            Riwayat check-in
          </h2>
          {plan.checkins?.length ? (
            <ul className="mt-2 divide-y divide-border/60">
              {plan.checkins.map((item) => (
                <li key={item.client_event_id} className="flex items-center gap-2 py-2 text-sm">
                  <CheckCircle2 className="size-3.5 text-status-1" aria-hidden="true" />
                  <span className="font-mono text-xs">{formatDateTime(item.checked_at)}</span>
                  <span className="ml-auto text-[0.625rem] text-muted-foreground">
                    {item.lat != null && item.lon != null ? `${item.lat.toFixed(4)}, ${item.lon.toFixed(4)}` : "tanpa koordinat"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Belum ada check-in. Kirim check-in saat mencapai pos atau kembali.</p>
          )}
        </section>

        <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="sos-history-title">
          <h2 id="sos-history-title" className="flex items-center gap-2 text-sm font-semibold">
            <ShieldAlert className="size-4 text-muted-foreground" aria-hidden="true" />
            Riwayat SOS
          </h2>
          {plan.sos?.length ? (
            <ul className="mt-2 divide-y divide-border/60">
              {plan.sos.map((event) => (
                <li key={event.id} className="py-2 text-sm">
                  <p className="font-medium">{event.status === "forwarded" ? "Diteruskan ke kontak" : event.status === "received" ? "Diterima KALDERA" : event.status}</p>
                  <p className="text-[0.625rem] text-muted-foreground">{formatDateTime(event.received_at)} · {event.lat != null ? `${event.lat.toFixed(4)}, ${event.lon?.toFixed(4)}` : "tanpa koordinat"}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">Belum ada SOS. Gunakan hanya untuk keadaan darurat.</p>
          )}
          <div className="mt-3 rounded-md border border-border/70 bg-muted/40 p-2.5 text-[0.6875rem] text-muted-foreground">
            <p className="flex items-center gap-1.5 font-medium text-foreground"><PhoneCall className="size-3.5" aria-hidden="true" /> Nomor darurat</p>
            <p className="mt-1">Hubungi {PRIMARY_EMERGENCY_NUMBER} atau kantor SAR/Basarnas setempat. KALDERA meneruskan SOS ke kontak rencana, bukan ke layanan darurat.</p>
          </div>
        </section>
      </div>

      {!active ? (
        <section className="mt-4 rounded-2xl border border-border bg-card p-4" aria-labelledby="riwayat-akun-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="riwayat-akun-title" className="flex items-center gap-2 text-sm font-semibold">
                <CloudUpload className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                Riwayat di akun
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {syncedAt
                  ? `Tersimpan ke akun pada ${formatDateTime(syncedAt)}.`
                  : cachedTrack.length >= 2
                    ? `Jejak ${cachedTrack.length} titik masih tersimpan di perangkat dan belum masuk akun.`
                    : "Tidak ada jejak GPS tersimpan untuk rencana ini."}
              </p>
            </div>
            <Button
              size="sm"
              className="min-h-11 rounded-xl px-3"
              variant={syncedAt ? "outline" : "default"}
              onClick={syncHike}
              disabled={busy !== null || cachedTrack.length < 2}
            >
              <CloudUpload className="size-3.5" aria-hidden="true" />
              {busy === "sync" ? "Mengirim…" : syncedAt ? "Kirim ulang" : "Kirim ke akun"}
            </Button>
          </div>
          {cachedTrack.length >= 2 ? (
            <p className="mt-2 text-[0.625rem] leading-relaxed text-muted-foreground">
              {online ? "Kirim ulang bila riwayat belum masuk akun." : "Tanpa internet, riwayat menunggu di perangkat."}
            </p>
          ) : null}
        </section>
      ) : null}

      {active ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setCloseOpen(true)} disabled={busy !== null}>
            Tutup rencana
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to={`/paket-offline?gunung=${plan.trail ? plan.trail.id : ""}`}>
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Siapkan paket offline
            </Link>
          </Button>
        </div>
      ) : null}

      <Dialog open={sosOpen} onOpenChange={setSosOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kirim SOS?</DialogTitle>
            <DialogDescription>
              Pesan berisi nama, jalur, waktu, dan koordinat terakhir dikirim ke KALDERA dan kontak tepercaya bila email tersedia. Ini bukan panggilan darurat resmi.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSosOpen(false)}>Batal</Button>
            <Button variant="destructive" onClick={sos} disabled={busy !== null}>Kirim SOS</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Tutup rencana ini?</DialogTitle>
            <DialogDescription>Setelah ditutup, check-in dan SOS untuk rencana ini tidak dapat dikirim lagi.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCloseOpen(false)}>Batal</Button>
            <Button variant="destructive" onClick={close} disabled={busy !== null}>Tutup rencana</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <footer className="mt-5 flex flex-wrap items-center gap-2 text-[0.625rem] text-muted-foreground">
        <MapPin className="size-3" aria-hidden="true" />
        Tautan rencana bersifat rahasia. Jangan tempel di chat publik.
        <Link to="/bantuan" className="underline decoration-dotted underline-offset-2">Batasan data</Link>
      </footer>
    </div>
  )
}
