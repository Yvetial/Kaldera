import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { AlertCircle, CalendarClock, ChevronRight, Trash2 } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { loadVolcanoIndex } from "@/services/volcanoes"
import { listTrails, loadConditions } from "@/services/trails"
import { createPlan } from "@/services/plans"
import { ApiError } from "@/services/api"
import { jakartaInputValue, toIsoFromJakartaInput, formatDateTime } from "@/lib/format"
import { listSavedPlans, savePlan, removeSavedPlan } from "@/lib/plan-store"
import { LevelBadge } from "@/components/volcano/level-badge"
import { WeatherHourStrip } from "@/components/weather/weather-hour-strip"
import { GearChecklist } from "@/components/trails/gear-checklist"
import { SourceFooter } from "@/components/shared/source-footer"
import { LoadingBlock, EmptyState, ErrorState } from "@/components/shared/feedback"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { gateLabel } from "@/lib/status"
import { TrailPreview } from "@/components/trails/trail-preview"

type FormErrors = Record<string, string>

export function PlanPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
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

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-8 pt-4 sm:px-4">
      <header className="border-b border-border pb-3">
        <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">RENCANA PENDAKIAN</p>
        <h1 className="mt-1 text-2xl font-semibold">Susun rencana, bukan izin berangkat</h1>
        <p className="mt-1 max-w-[65ch] text-sm text-muted-foreground">
          Rencana membantu memeriksa jalur, cuaca, dan kontak tepercaya. Status resmi MAGMA tetap menjadi acuan utama.
        </p>
      </header>

      <TrailPreview
        className="mt-3"
        trail={trail}
        mountain={
          volcano && volcano.latitude != null && volcano.longitude != null
            ? {
                name: volcano.name,
                latitude: volcano.latitude,
                longitude: volcano.longitude,
                elevation_m: volcano.elevation_m,
              }
            : null
        }
      />

      {saved.length ? (
        <section className="mt-3" aria-labelledby="saved-title">
          <div className="flex items-center justify-between">
            <h2 id="saved-title" className="text-sm font-semibold">Rencana tersimpan di perangkat</h2>
            <Link to="/rencana" className="text-xs text-muted-foreground hover:text-foreground">Muat ulang daftar</Link>
          </div>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {saved.map((plan) => (
              <li key={plan.token} className="flex items-center gap-2 rounded-lg border border-border bg-card p-2.5">
                <CalendarClock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <Link to={`/rencana/${plan.token}`} className="block truncate text-sm font-medium hover:underline">
                    {plan.hiker_name} · {plan.trail_name}
                  </Link>
                  <p className="text-[0.625rem] text-muted-foreground">{formatDateTime(plan.start_at)} · {plan.mountain}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { removeSavedPlan(plan.token); navigate(0) }}
                  aria-label={`Hapus ${plan.hiker_name} dari daftar perangkat`}
                  className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[0.625rem] text-muted-foreground">
            Daftar ini hanya di perangkat Anda; token rencana adalah kunci akses, jangan dibagikan sembarangan.
          </p>
        </section>
      ) : null}

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <form onSubmit={submit} noValidate className="min-w-0 space-y-4">
          {Object.keys(errors).length > 0 ? (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="rounded-lg border border-status-4/45 bg-status-4/5 p-3 text-sm"
            >
              <p className="flex items-center gap-1.5 font-medium">
                <AlertCircle className="size-4 text-status-4" aria-hidden="true" />
                Periksa kembali isian rencana
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                {Object.values(errors).map((message) => <li key={message}>{message}</li>)}
              </ul>
            </div>
          ) : null}
          {submitError ? <ErrorState title="Rencana gagal dibuat" message={submitError} /> : null}

          <fieldset className="rounded-lg border border-border bg-card p-4">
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
                      <option key={item.code} value={item.code}>{item.name} — {item.level_label}</option>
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
                  {errors.trail ? <p id="trail-error" className="text-xs text-status-4">{errors.trail}</p> : null}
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

          <fieldset className="rounded-lg border border-border bg-card p-4">
            <legend className="px-1 text-sm font-semibold">Waktu dan pendaki</legend>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="hiker">Nama pendaki</Label>
                <Input id="hiker" value={hikerName} onChange={(event) => setHikerName(event.target.value)} maxLength={120} aria-invalid={Boolean(errors.hiker)} />
                {errors.hiker ? <p className="text-xs text-status-4">{errors.hiker}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tolerance">Toleransi check-in (menit)</Label>
                <select id="tolerance" value={tolerance} onChange={(event) => setTolerance(Number(event.target.value))} className="min-h-10 w-full min-w-0 rounded-md border border-input bg-background px-2.5 text-sm">
                  {[30, 60, 120, 180].map((value) => <option key={value} value={value}>{value} menit</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="start">Mulai (WIB)</Label>
                <Input id="start" type="datetime-local" value={startAt} onChange={(event) => setStartAt(event.target.value)} aria-invalid={Boolean(errors.start)} />
                {errors.start ? <p className="text-xs text-status-4">{errors.start}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="down">Target turun (WIB)</Label>
                <Input id="down" type="datetime-local" value={downAt} onChange={(event) => setDownAt(event.target.value)} aria-invalid={Boolean(errors.down)} aria-describedby={errors.down ? "down-error" : undefined} />
                {errors.down ? <p id="down-error" className="text-xs text-status-4">{errors.down}</p> : null}
              </div>
            </div>
          </fieldset>

          <fieldset className="rounded-lg border border-border bg-card p-4">
            <legend className="px-1 text-sm font-semibold">Kontak tepercaya</legend>
            <p className="mt-1 text-xs text-muted-foreground">Dihubungi hanya saat check-in terlewat atau SOS. Jangan gunakan kontak yang tidak memberi izin.</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="contact-name">Nama kontak</Label>
                <Input id="contact-name" value={contactName} onChange={(event) => setContactName(event.target.value)} maxLength={120} aria-invalid={Boolean(errors.contact)} />
                {errors.contact ? <p className="text-xs text-status-4">{errors.contact}</p> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="contact-phone">Telepon (opsional)</Label>
                <Input id="contact-phone" type="tel" value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} maxLength={40} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="contact-email">Email (opsional)</Label>
                <Input id="contact-email" type="email" value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} maxLength={200} aria-invalid={Boolean(errors.contactChannel)} aria-describedby={errors.contactChannel ? "contact-error" : undefined} />
                {errors.contactChannel ? <p id="contact-error" className="text-xs text-status-4">{errors.contactChannel}</p> : null}
              </div>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={submitting || !trailId}>
              {submitting ? "Menyimpan rencana…" : "Buat rencana"}
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
            <p className="text-[0.625rem] text-muted-foreground">Token rencana dibuat server dan hanya disimpan di perangkat ini.</p>
          </div>
        </form>

        <aside className="space-y-3">
          {trail ? (
            <section className="rounded-lg border border-border bg-card p-4" aria-labelledby="preview-title">
              <h2 id="preview-title" className="text-sm font-semibold">Pratinjau kondisi</h2>
              {conditionsState.loading && !conditionsState.data ? (
                <div className="mt-2"><LoadingBlock rows={2} label="Memuat kondisi jalur" /></div>
              ) : conditionsState.data ? (
                <>
                  <p className="mt-2 text-xs text-muted-foreground">Gerbang: <strong className="text-foreground">{gateLabel(conditionsState.data.gate.status).label}</strong></p>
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
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Kondisi belum dapat dimuat.</p>
              )}
            </section>
          ) : (
            <EmptyState
              title="Belum ada jalur dipilih"
              description="Pilih gunung dan jalur untuk melihat cuaca, gerbang keputusan, dan menyiapkan paket offline."
              icon={<CalendarClock className="size-4" />}
            />
          )}
          <GearChecklist />
          {gate?.requires_ack ? (
            <p className="rounded-lg border border-status-2/45 bg-status-2/10 p-3 text-xs">
              Level II: baca rekomendasi resmi di halaman gunung sebelum check-in.
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
