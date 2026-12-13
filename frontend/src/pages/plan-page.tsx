import { useEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { motion, useReducedMotion } from "framer-motion"
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom"
import { AlertCircle, CalendarClock, ChevronDown, ChevronRight, CloudUpload, Trash2 } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { loadVolcanoIndex } from "@/services/volcanoes"
import { listTrails, loadConditions } from "@/services/trails"
import { createPlan } from "@/services/plans"
import { ApiError } from "@/services/api"
import { jakartaInputValue, toIsoFromJakartaInput, formatDateTime } from "@/lib/format"
import { hikeSyncedAt, listSavedPlans, readCachedTrack, removeSavedPlan, savePlan } from "@/lib/plan-store"
import { archiveCachedHike } from "@/offline/sync"
import { LevelBadge } from "@/components/volcano/level-badge"
import { WeatherHourStrip } from "@/components/weather/weather-hour-strip"
import { GearChecklist } from "@/components/trails/gear-checklist"
import { SourceFooter } from "@/components/shared/source-footer"
import { LoadingBlock, ErrorState } from "@/components/shared/feedback"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { gateLabel } from "@/lib/status"
import { TrailPreview } from "@/components/trails/trail-preview"
import { cn } from "@/lib/utils"

type FormErrors = Record<string, string>

export function PlanPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Halaman tetap terpasang selama animasi keluar shell, jadi bar bisa
  // meluncur turun dengan mulus alih-alih hilang mendadak.
  const onPlanRoute = pathname === "/rencana"
  const indexState = useApi("plan-volcanoes", (signal) => loadVolcanoIndex(signal))
  const saved = useMemo(() => listSavedPlans(), [])
  const [mountainCode, setMountainCode] = useState(searchParams.get("gunung") ?? "")
  const [trailId, setTrailId] = useState(Number(searchParams.get("jalur") ?? 0) || 0)
  const [hikerName, setHikerName] = useState("")
  const [contactName, setContactName] = useState("")
  const [contactEmail, setContactEmail] = useState("")
  const [contactPhone, setContactPhone] = useState("")
  const [startAt, setStartAt] = useState(() => jakartaInputValue(new Date(Date.now() + 2 * 3600_000)))
  const [downAt, setDownAt] = useState(() => jakartaInputValue(new Date(Date.now() + 8 * 3600_000)))
  const [tolerance, setTolerance] = useState(60)
  const [errors, setErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [savedOpen, setSavedOpen] = useState(false)
  const [syncingToken, setSyncingToken] = useState<string | null>(null)
  const reduced = useReducedMotion()
  const errorRef = useRef<HTMLDivElement>(null)

  const volcano = indexState.data?.volcanoes.find((item) => item.code === mountainCode) ?? null
  const trailsState = useApi(`plan-trails:${volcano?.name ?? "none"}`, (signal) =>
    volcano ? listTrails(volcano.name, signal) : Promise.resolve([]),
  )
  const trail = trailsState.data?.find((item) => item.id === trailId) ?? null
  const conditionsState = useApi(`plan-conditions:${trailId}`, (signal) =>
    trailId ? loadConditions(trailId, { hours: 6 }, signal) : Promise.resolve(null),
  )

  useEffect(() => {
    if (!mountainCode && indexState.data?.volcanoes.length === 1) {
      setMountainCode(indexState.data.volcanoes[0].code)
    }
  }, [indexState.data, mountainCode])

  useEffect(() => {
    if (trailsState.data?.length && !trailsState.data.some((item) => item.id === trailId)) {
      setTrailId(trailsState.data[0].id)
    }
  }, [trailsState.data, trailId])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const next: FormErrors = {}
    if (!trailId) next.trail = "Pilih jalur terlebih dahulu."
    if (hikerName.trim().length === 0) next.hiker = "Nama pendaki wajib diisi."
    if (contactName.trim().length === 0) next.contact = "Nama kontak tepercaya wajib diisi."
    if (!contactEmail.trim() && !contactPhone.trim()) next.contactChannel = "Isi email atau nomor telepon kontak."
    if (!startAt) next.start = "Waktu mulai wajib diisi."
    if (!downAt) next.down = "Target turun wajib diisi."
    if (startAt && downAt && new Date(downAt) <= new Date(startAt)) next.down = "Target turun harus setelah waktu mulai."
    setErrors(next)
    if (Object.keys(next).length > 0) {
      window.setTimeout(() => errorRef.current?.focus(), 0)
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const plan = await createPlan({
        trail_id: trailId,
        hiker_name: hikerName.trim(),
        start_at: toIsoFromJakartaInput(startAt),
        expected_down_at: toIsoFromJakartaInput(downAt),
        tolerance_minutes: tolerance,
        contact: {
          name: contactName.trim(),
          email: contactEmail.trim() || null,
          phone: contactPhone.trim() || null,
        },
      })
      savePlan({
        token: plan.token,
        hiker_name: plan.hiker_name,
        trail_id: trailId,
        trail_name: trail?.name ?? "Jalur",
        mountain: volcano?.name ?? "Gunung",
        created_at: plan.created_at,
        start_at: plan.start_at,
      })
      navigate(`/rencana/${plan.token}`)
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : "Rencana tidak dapat dibuat.")
    } finally {
      setSubmitting(false)
    }
  }

  const gate = conditionsState.data?.gate

  const mountainPreview =
    volcano && volcano.latitude != null && volcano.longitude != null
      ? {
          name: volcano.name,
          latitude: volcano.latitude,
          longitude: volcano.longitude,
          elevation_m: volcano.elevation_m,
        }
      : null
  const latest = saved[0] ?? null

  const card = "rounded-2xl border border-border bg-card px-4 py-3.5"

  return (
    <div className="flex flex-col lg:h-dvh lg:overflow-hidden">
      <h1 className="sr-only">Susun rencana pendakian</h1>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 pb-20 lg:h-full lg:grid-cols-[1.75fr_1fr] lg:grid-rows-[minmax(0,1fr)] lg:p-[18px_24px]">
        {/* Cell kiri: peta jalur mengisi seluruh tinggi kolom. */}
        <TrailPreview
          fill
          className="h-[420px] min-h-0 shrink-0 lg:h-full lg:shrink"
          trail={trail}
          mountain={mountainPreview}
        />

        {/* Cell kanan: ringkasan tersimpan, form yang bisa digulir, lalu tombol tetap di bawah. */}
        <div className="flex min-h-0 flex-col gap-3.5 lg:h-full">
          <section className="shrink-0 rounded-2xl border border-border bg-card" aria-labelledby="saved-title">
            <div className="flex items-center gap-2.5 px-3.5 py-3">
              <CalendarClock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <h2 id="saved-title" className="truncate text-sm font-semibold">
                  {latest ? `${latest.hiker_name} · ${latest.trail_name}` : "Belum ada rencana tersimpan"}
                </h2>
                <p className="truncate text-[0.625rem] text-muted-foreground">
                  {latest
                    ? `${latest.mountain} · mulai ${formatDateTime(latest.start_at)}`
                    : "Rencana yang Anda buat muncul di sini, hanya di perangkat ini."}
                </p>
              </div>
              {saved.length ? (
                <button
                  type="button"
                  onClick={() => navigate(0)}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-2.5 text-[0.6875rem] text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  Muat ulang
                </button>
              ) : null}
            </div>
            {saved.length ? (
              <>
                <button
                  type="button"
                  aria-expanded={savedOpen}
                  onClick={() => setSavedOpen((open) => !open)}
                  className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-border/70 px-3.5 py-2 text-[0.6875rem] text-muted-foreground hover:bg-accent/40"
                >
                  <span>
                    {saved.length} rencana di perangkat · token adalah kunci akses, jangan dibagikan
                  </span>
                  <ChevronDown
                    className={cn("size-3.5 shrink-0 transition-transform", savedOpen && "rotate-180")}
                    aria-hidden="true"
                  />
                </button>
                {savedOpen ? (
                  <ul className="max-h-40 space-y-1 overflow-y-auto border-t border-border/70 p-2">
                    {saved.map((plan) => (
                      <li key={plan.token} className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-accent/40">
                        <Link to={`/rencana/${plan.token}`} className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium hover:underline">
                            {plan.hiker_name} · {plan.trail_name}
                          </span>
                          <span className="block truncate text-[0.625rem] text-muted-foreground">
                            {plan.mountain} · {formatDateTime(plan.start_at)}
                            {plan.closed_at ? " · ditutup, riwayat bisa disimpan" : ""}
                          </span>
                        </Link>
                        {plan.closed_at && !hikeSyncedAt(plan.token) && readCachedTrack<unknown>(plan.token).length >= 2 ? (
                          <button
                            type="button"
                            disabled={syncingToken === plan.token}
                            onClick={async () => {
                              setSyncingToken(plan.token)
                              try {
                                await archiveCachedHike(plan.token)
                              } finally {
                                setSyncingToken(null)
                                navigate(0)
                              }
                            }}
                            aria-label={`Sinkronkan riwayat ${plan.hiker_name} ke akun`}
                            className="flex size-11 shrink-0 items-center justify-center rounded-lg text-primary-ink hover:bg-accent"
                          >
                            <CloudUpload className="size-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            removeSavedPlan(plan.token)
                            navigate(0)
                          }}
                          aria-label={`Hapus ${plan.hiker_name} dari daftar perangkat`}
                          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </section>

          <form id="plan-form" onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col gap-3.5">
            <div className="relative min-h-0 space-y-3.5 lg:flex-1 lg:overflow-y-auto lg:pr-0.5">
              {Object.keys(errors).length > 0 ? (
                <div
                  ref={errorRef}
                  tabIndex={-1}
                  role="alert"
                  // Jarak gulir agar pesan tidak tertutup bar aksi di ponsel.
                  className={cn(card, "scroll-mb-32 border-status-4/45 bg-status-4/5")}
                >
                  <p className="flex items-center gap-1.5 text-sm font-medium">
                    <AlertCircle className="size-4 text-status-4" aria-hidden="true" />
                    Periksa kembali isian rencana
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                    {Object.values(errors).map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {submitError ? <ErrorState title="Rencana gagal dibuat" message={submitError} /> : null}

              <fieldset className={card}>
                <legend className="px-1 text-sm font-semibold">Lokasi dan jalur</legend>
                {indexState.loading && !indexState.data ? (
                  <LoadingBlock rows={2} label="Memuat gunung" />
                ) : (
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="mountain">Gunung</Label>
                      <select
                        id="mountain"
                        value={mountainCode}
                        onChange={(event) => {
                          setMountainCode(event.target.value)
                          setTrailId(0)
                        }}
                        className="min-h-10 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm"
                        aria-invalid={Boolean(errors.mountain)}
                      >
                        <option value="">Pilih gunung</option>
                        {(indexState.data?.volcanoes ?? []).map((item) => (
                          <option key={item.code} value={item.code}>
                            {item.name} — {item.level_label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="trail">Jalur</Label>
                      <select
                        id="trail"
                        value={trailId || ""}
                        onChange={(event) => setTrailId(Number(event.target.value))}
                        disabled={!trailsState.data?.length}
                        aria-invalid={Boolean(errors.trail)}
                        aria-describedby={errors.trail ? "trail-error" : undefined}
                        className="min-h-10 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm disabled:opacity-55"
                      >
                        <option value="">{trailsState.loading ? "Memuat jalur…" : "Pilih jalur"}</option>
                        {(trailsState.data ?? []).map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {item.distance_km ?? "?"} km
                          </option>
                        ))}
                      </select>
                      {errors.trail ? (
                        <p id="trail-error" className="text-xs text-status-4">
                          {errors.trail}
                        </p>
                      ) : null}
                      {!trailsState.loading && volcano && !trailsState.data?.length ? (
                        <p className="text-xs text-muted-foreground">Gunung ini belum memiliki jalur terkurasi.</p>
                      ) : null}
                    </div>
                  </div>
                )}
                {volcano ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <LevelBadge level={volcano.level} label={volcano.level_label} size="sm" />
                    {trail?.data_source.toLowerCase().includes("contoh") ? (
                      <span className="rounded border border-status-3/40 bg-status-3/10 px-1.5 py-0.5 text-[0.625rem]">
                        Jalur contoh — bukan jalur resmi
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </fieldset>

              {trail ? (
                <section className={card} aria-labelledby="conditions-title">
                  <div className="flex items-center justify-between gap-2">
                    <h2 id="conditions-title" className="text-sm font-semibold">
                      Kondisi jalur
                    </h2>
                    {conditionsState.loading && !conditionsState.data ? (
                      <span className="text-[0.625rem] text-muted-foreground">Memuat…</span>
                    ) : null}
                  </div>
                  {conditionsState.data ? (
                    <>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Gerbang:{" "}
                        <strong className="text-foreground">{gateLabel(conditionsState.data.gate.status).label}</strong>
                      </p>
                      <p className="mt-1 text-xs leading-relaxed">{conditionsState.data.gate.summary}</p>
                      <div className="mt-3">
                        <WeatherHourStrip weather={conditionsState.data.weather} showReasons={false} />
                      </div>
                      <SourceFooter
                        source={conditionsState.data.source}
                        sourceTime={conditionsState.data.source_time}
                        fetchedAt={conditionsState.data.fetched_at}
                        stale={conditionsState.data.stale}
                        disclaimer={conditionsState.data.disclaimer}
                        className="mt-3"
                        compact
                      />
                    </>
                  ) : conditionsState.loading ? (
                    <div className="mt-2">
                      <LoadingBlock rows={2} label="Memuat kondisi jalur" />
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-muted-foreground">Kondisi belum dapat dimuat.</p>
                  )}
                  {gate?.requires_ack ? (
                    <p className="mt-3 rounded-lg border border-status-2/45 bg-status-2/10 p-3 text-xs">
                      Level II: baca rekomendasi resmi di halaman gunung sebelum check-in.
                    </p>
                  ) : null}
                </section>
              ) : null}

              <fieldset className={card}>
                <legend className="px-1 text-sm font-semibold">Waktu dan pendaki</legend>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="hiker">Nama pendaki</Label>
                    <Input
                      id="hiker"
                      value={hikerName}
                      onChange={(event) => setHikerName(event.target.value)}
                      maxLength={120}
                      aria-invalid={Boolean(errors.hiker)}
                    />
                    {errors.hiker ? <p className="text-xs text-status-4">{errors.hiker}</p> : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="tolerance">Toleransi check-in (menit)</Label>
                    <select
                      id="tolerance"
                      value={tolerance}
                      onChange={(event) => setTolerance(Number(event.target.value))}
                      className="min-h-10 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm"
                    >
                      {[30, 60, 120, 180].map((value) => (
                        <option key={value} value={value}>
                          {value} menit
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="start">Mulai (WIB)</Label>
                    <Input
                      id="start"
                      type="datetime-local"
                      value={startAt}
                      onChange={(event) => setStartAt(event.target.value)}
                      aria-invalid={Boolean(errors.start)}
                    />
                    {errors.start ? <p className="text-xs text-status-4">{errors.start}</p> : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="down">Target turun (WIB)</Label>
                    <Input
                      id="down"
                      type="datetime-local"
                      value={downAt}
                      onChange={(event) => setDownAt(event.target.value)}
                      aria-invalid={Boolean(errors.down)}
                      aria-describedby={errors.down ? "down-error" : undefined}
                    />
                    {errors.down ? (
                      <p id="down-error" className="text-xs text-status-4">
                        {errors.down}
                      </p>
                    ) : null}
                  </div>
                </div>
              </fieldset>

              <fieldset className={card}>
                <legend className="px-1 text-sm font-semibold">Kontak tepercaya</legend>
                <p className="mt-1 text-xs text-muted-foreground">
                  Dihubungi hanya saat check-in terlewat atau SOS. Jangan gunakan kontak yang tidak memberi izin.
                </p>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-name">Nama kontak</Label>
                    <Input
                      id="contact-name"
                      value={contactName}
                      onChange={(event) => setContactName(event.target.value)}
                      maxLength={120}
                      aria-invalid={Boolean(errors.contact)}
                    />
                    {errors.contact ? <p className="text-xs text-status-4">{errors.contact}</p> : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-phone">Telepon (opsional)</Label>
                    <Input
                      id="contact-phone"
                      type="tel"
                      value={contactPhone}
                      onChange={(event) => setContactPhone(event.target.value)}
                      maxLength={40}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="contact-email">Email (opsional)</Label>
                    <Input
                      id="contact-email"
                      type="email"
                      value={contactEmail}
                      onChange={(event) => setContactEmail(event.target.value)}
                      maxLength={200}
                      aria-invalid={Boolean(errors.contactChannel)}
                      aria-describedby={errors.contactChannel ? "contact-error" : undefined}
                    />
                    {errors.contactChannel ? (
                      <p id="contact-error" className="text-xs text-status-4">
                        {errors.contactChannel}
                      </p>
                    ) : null}
                  </div>
                </div>
              </fieldset>

              <GearChecklist className="rounded-2xl" />

              <p className="text-center text-[0.625rem] leading-relaxed text-muted-foreground lg:hidden">
                Rencana bukan izin berangkat; status resmi MAGMA tetap acuan. Token rencana dibuat server dan hanya
                disimpan di perangkat ini.
              </p>
            </div>

            <div className="hidden shrink-0 space-y-1.5 lg:block">
              <Button
                type="submit"
                disabled={submitting || !trailId}
                className="h-11 w-full rounded-xl text-sm font-bold"
              >
                {submitting ? "Menyimpan rencana…" : "Buat rencana"}
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
              <p className="text-center text-[0.625rem] leading-relaxed text-muted-foreground">
                Rencana bukan izin berangkat; status resmi MAGMA tetap acuan. Token rencana dibuat server dan hanya
                disimpan di perangkat ini.
              </p>
            </div>
          </form>
        </div>
      </div>

      {/* Bar aksi ponsel: dirender lewat portal agar `fixed` benar-benar
          menempel ke viewport, bukan ke pembungkus halaman yang dianimasikan.
          Muncul dengan geser halus, dan tetap di atas navigasi bawah. */}
      {createPortal(
        <motion.div
          initial={reduced ? false : { y: "120%", opacity: 0 }}
          animate={onPlanRoute ? { y: 0, opacity: 1 } : { y: "120%", opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.26, ease: [0.22, 1, 0.36, 1] }}
          aria-hidden={!onPlanRoute}
          className={cn(
            "fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 bg-primary px-3 py-2 shadow-[0_-10px_24px_-12px_rgba(2,8,16,0.45)] has-[button:disabled]:bg-primary/85 lg:hidden",
            !onPlanRoute && "pointer-events-none",
          )}
        >
          <button
            type="submit"
            form="plan-form"
            disabled={submitting || !trailId}
            tabIndex={onPlanRoute ? 0 : -1}
            className="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-bold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-55"
          >
            {submitting ? "Menyimpan rencana…" : !trailId ? "Pilih jalur untuk melanjutkan" : "Buat rencana"}
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </motion.div>,
        document.body,
      )}
    </div>
  )
}
