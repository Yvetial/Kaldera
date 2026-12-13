import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { AlertTriangle, Check, Clock3, LogOut, MapPin, Radio, RefreshCw, Route, Shield, TriangleAlert, Users } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { closeManagerSos, managerOverview, managerSos, setTrailClosure } from "@/services/manager"
import { ApiError, setManagerToken } from "@/services/api"
import { listTrails } from "@/services/trails"
import { formatDateTime, formatRelative } from "@/lib/format"
import { Button } from "@/components/ui/button"
import { EmptyState, ErrorState, LoadingBlock } from "@/components/shared/feedback"
import { cn } from "@/lib/utils"

/** Kartu bento: satu bentuk untuk semua panel dashboard. */
const CARD = "min-w-0 overflow-hidden rounded-2xl border border-border bg-card"
const EYEBROW = "font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground"

export function ManagerDashboardPage() {
  const navigate = useNavigate()
  const overviewState = useApi("manager-overview", (signal) => managerOverview(signal))
  const trailsState = useApi("manager-trails", (signal) => listTrails(undefined, signal))
  const [busy, setBusy] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [closureReason, setClosureReason] = useState<Record<number, string>>({})

  const unauthorized = overviewState.error instanceof ApiError && overviewState.error.status === 401

  // Token yang ditolak server dibuang, supaya halaman masuk tidak
  // memantulkan pengguna kembali ke dashboard yang sama-sama menolak.
  useEffect(() => {
    if (unauthorized) setManagerToken(null)
  }, [unauthorized])

  if (unauthorized) {
    return (
      <div className="mx-auto w-full max-w-md p-6">
        <div className={cn(CARD, "p-5")}>
          <Shield className="size-6 text-muted-foreground" aria-hidden="true" />
          <h1 className="mt-2 text-lg font-semibold">Sesi pengelola tidak aktif</h1>
          <p className="mt-1 text-sm text-muted-foreground">Masuk kembali untuk membuka dashboard. Backend tetap memvalidasi setiap permintaan.</p>
          <Button className="mt-3" onClick={() => navigate("/pengelola/masuk", { replace: true })}>Masuk pengelola</Button>
        </div>
      </div>
    )
  }

  if (overviewState.loading && !overviewState.data) {
    return <div className="mx-auto w-full max-w-6xl p-4"><LoadingBlock rows={4} label="Memuat dashboard" /></div>
  }
  if (overviewState.error || !overviewState.data) {
    return <div className="mx-auto w-full max-w-3xl p-4"><ErrorState message={overviewState.error?.message ?? "Data dashboard tidak tersedia."} onRetry={overviewState.reload} /></div>
  }

  const overview = overviewState.data
  const counts = overview.counts

  const closeSos = async (id: number) => {
    setBusy(id)
    try {
      await closeManagerSos(id)
      setMessage(`SOS #${id} ditandai selesai.`)
      overviewState.reload()
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "SOS tidak dapat ditutup.")
    } finally {
      setBusy(null)
    }
  }

  const toggleClosure = async (trailId: number, closed: boolean) => {
    setBusy(trailId)
    try {
      await setTrailClosure(trailId, closed, closed ? (closureReason[trailId] || "Ditutup oleh pengelola") : null)
      setMessage(closed ? "Jalur ditutup untuk rencana baru." : "Jalur dibuka kembali.")
      trailsState.reload()
    } catch (error) {
      setMessage(error instanceof ApiError ? error.message : "Status jalur tidak dapat diubah.")
    } finally {
      setBusy(null)
    }
  }

  const tiles: { label: string; value: number; icon: typeof Shield; tone?: "warning" | "danger" }[] = [
    { label: "Gunung", value: counts.volcanoes, icon: Shield },
    { label: "Gunung stale", value: counts.volcanoes_stale, icon: TriangleAlert, tone: counts.volcanoes_stale ? "warning" : undefined },
    { label: "Rencana aktif", value: counts.active_plans, icon: Users },
    { label: "Overdue", value: counts.overdue_plans, icon: Clock3, tone: counts.overdue_plans ? "warning" : undefined },
    { label: "SOS terbuka", value: counts.sos_open, icon: Radio, tone: counts.sos_open ? "danger" : undefined },
    { label: "Peringatan", value: counts.alerts, icon: AlertTriangle },
  ]

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-10 pt-4 sm:px-4">
      <h1 className="sr-only">Dashboard pengelola</h1>

      {/* Kepala bento: identitas pengelola + aksi yang selalu terlihat. */}
      <header className={cn(CARD, "p-4")}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={EYEBROW}>DASHBOARD PENGELOLA</p>
            <p className="mt-1 text-xl font-semibold leading-tight sm:text-2xl">Operasi jalur dan sesi aktif</p>
            <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
              <span className="truncate">{overview.manager.email}</span>
              <span aria-hidden="true">·</span>
              <span className="min-w-0 break-words">
                cakupan {overview.manager.volcano_codes.length ? overview.manager.volcano_codes.join(", ") : "semua gunung"}
              </span>
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" className="min-h-11 rounded-xl px-3" onClick={overviewState.reload} disabled={overviewState.loading}>
              <RefreshCw className={cn("size-3.5", overviewState.loading && "animate-spin")} aria-hidden="true" />
              Muat ulang
            </Button>
            <Button variant="ghost" size="sm" className="min-h-11 rounded-xl px-3" onClick={() => { setManagerToken(null); navigate("/pengelola/masuk", { replace: true }) }}>
              <LogOut className="size-3.5" aria-hidden="true" />
              Keluar
            </Button>
          </div>
        </div>
        {message ? (
          <div role="status" className="mt-3 flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm">
            <Check className="mt-0.5 size-4 shrink-0 text-status-1" aria-hidden="true" />
            <span className="min-w-0 break-words">{message}</span>
          </div>
        ) : null}
      </header>

      {/* Enam angka kunci: dua kolom di ponsel, tiga di tablet. */}
      <section aria-label="Ringkasan" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tiles.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className={cn(CARD, "flex min-h-[88px] flex-col justify-between p-3")}>
              <div className="flex items-start justify-between gap-1.5">
                <p className="min-w-0 text-[0.625rem] leading-tight text-muted-foreground">{item.label}</p>
                <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </div>
              <p
                className={cn(
                  "mt-1 font-mono text-2xl tabular leading-none",
                  item.tone === "danger" && "text-status-4",
                  item.tone === "warning" && "text-status-2",
                )}
              >
                {item.value}
              </p>
            </div>
          )
        })}
      </section>

      {counts.volcanoes_stale > 0 ? (
        <div className="mt-3 flex items-start gap-2 rounded-2xl border border-status-2/40 bg-status-2/10 p-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-status-2" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-medium">Data resmi belum segar untuk {counts.volcanoes_stale} gunung</p>
            <p className="mt-0.5 break-words text-xs text-muted-foreground">
              Kode: {overview.stale_volcano_codes.slice(0, 24).join(", ")}
              {overview.stale_volcano_codes.length > 24 ? `, +${overview.stale_volcano_codes.length - 24}` : ""}.
              Jangan menyebut data ini terkini ke pengguna.
            </p>
          </div>
        </div>
      ) : null}

      {/* Bento: SOS di kolom kanan (desktop) tapi tampil lebih dulu di ponsel. */}
      <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section className={cn(CARD, "order-1 lg:order-2 lg:col-start-2")} aria-labelledby="sos-title">
          <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2.5">
            <h2 id="sos-title" className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
              <Radio className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="truncate">SOS</span>
            </h2>
            <span className="shrink-0 font-mono text-[0.625rem] text-muted-foreground">{counts.sos_open}</span>
          </div>
          {counts.sos_open === 0 ? (
            <p className="px-3.5 py-4 text-sm text-muted-foreground">Tidak ada SOS terbuka.</p>
          ) : (
            <SosList token={overview.manager.email} busy={busy} onClose={closeSos} />
          )}
        </section>

        <div className="order-2 min-w-0 space-y-3 lg:order-1 lg:col-start-1 lg:row-start-1">
          <section className={CARD} aria-labelledby="plans-title">
            <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2.5">
              <h2 id="plans-title" className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                <Users className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">Sesi pendakian aktif</span>
              </h2>
              <span className="shrink-0 font-mono text-[0.625rem] text-muted-foreground">{overview.plans.length}</span>
            </div>
            {overview.plans.length ? (
              <ul className="divide-y divide-border/60">
                {overview.plans.map((plan) => (
                  <li key={plan.id} className="min-w-0 px-3.5 py-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium">{plan.hiker_name}</p>
                        <p className="truncate text-[0.6875rem] text-muted-foreground">{plan.trail?.name ?? "Jalur tidak tersedia"}</p>
                      </div>
                      <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-[0.5625rem]", plan.status === "overdue" ? "border-status-4/40 text-status-4" : "border-status-1/40 text-status-1")}>
                        {plan.status}
                      </span>
                    </div>
                    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[0.625rem] text-muted-foreground">
                      <div className="min-w-0"><dt className="sr-only">Mulai</dt><dd className="truncate">Mulai {formatDateTime(plan.start_at)}</dd></div>
                      <div className="min-w-0"><dt className="sr-only">Batas</dt><dd className="truncate">Batas {formatDateTime(plan.deadline)}</dd></div>
                      <div className="col-span-2 flex min-w-0 items-start gap-1">
                        <MapPin className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 break-words">
                          Posisi terakhir {plan.last_known.at ? formatRelative(plan.last_known.at) : "belum ada"}
                          {plan.last_known.lat != null ? ` · ${plan.last_known.lat.toFixed(3)}, ${plan.last_known.lon?.toFixed(3)}` : ""}
                        </span>
                      </div>
                    </dl>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4"><EmptyState title="Tidak ada sesi aktif" description="Belum ada rencana aktif dalam cakupan pengelola." icon={<Users className="size-4" />} /></div>
            )}
          </section>

          <section className={CARD} aria-labelledby="closure-title">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/70 px-3.5 py-2.5">
              <h2 id="closure-title" className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                <Route className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">Status jalur</span>
              </h2>
              <span className="ml-auto text-[0.625rem] text-muted-foreground">perubahan langsung memengaruhi rencana baru</span>
            </div>
            {trailsState.loading && !trailsState.data ? (
              <div className="p-3"><LoadingBlock rows={2} label="Memuat jalur" /></div>
            ) : trailsState.error ? (
              <div className="p-3"><ErrorState message={trailsState.error.message} onRetry={trailsState.reload} /></div>
            ) : (
              <ul className="divide-y divide-border/60">
                {(trailsState.data ?? []).map((trail) => (
                  <li key={trail.id} className="flex min-w-0 flex-wrap items-center gap-2 px-3.5 py-3">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-medium">{trail.name}</p>
                      <p className="break-words text-[0.625rem] text-muted-foreground">
                        {trail.mountain} · {trail.closed_by_manager ? `ditutup: ${trail.closed_reason ?? "tanpa alasan"}` : "terbuka"}
                      </p>
                    </div>
                    {!trail.closed_by_manager ? (
                      <input
                        value={closureReason[trail.id] ?? ""}
                        onChange={(event) => setClosureReason((current) => ({ ...current, [trail.id]: event.target.value }))}
                        placeholder="Alasan penutupan"
                        aria-label={`Alasan menutup ${trail.name}`}
                        className="min-h-11 min-w-0 flex-1 basis-40 rounded-xl border border-input bg-background px-2.5 text-xs sm:max-w-[220px]"
                      />
                    ) : null}
                    <Button
                      size="sm"
                      className="min-h-11 shrink-0 rounded-xl px-3"
                      variant={trail.closed_by_manager ? "outline" : "destructive"}
                      disabled={busy === trail.id}
                      onClick={() => toggleClosure(trail.id, !trail.closed_by_manager)}
                    >
                      {trail.closed_by_manager ? "Buka jalur" : "Tutup jalur"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="px-1 text-[0.625rem] text-muted-foreground">
            Waktu server {formatDateTime(overview.server_time)}. Posisi terakhir bukan pelacakan real-time; selalu cantumkan waktunya.
          </p>
        </div>
      </div>
    </div>
  )
}

function SosList({ token, busy, onClose }: { token: string; busy: number | null; onClose: (id: number) => void }) {
  const state = useApi(`manager-sos:${token}`, (signal) => managerSos(signal))
  if (state.loading) return <div className="p-3"><LoadingBlock rows={2} label="Memuat SOS" /></div>
  if (state.error) return <div className="p-3"><ErrorState message={state.error.message} onRetry={state.reload} /></div>
  if (!state.data?.length) return <p className="px-3.5 py-4 text-sm text-muted-foreground">Tidak ada SOS dalam daftar.</p>
  return (
    <ul className="divide-y divide-border/60">
      {state.data.map((event) => (
        <li key={event.id} className="min-w-0 px-3.5 py-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm font-medium">{event.hiker_name ?? "Pendaki"} · {event.trail ?? "jalur tidak tersedia"}</p>
              <p className="break-words text-[0.625rem] text-muted-foreground">{formatDateTime(event.received_at)} · status {event.status}</p>
              <p className="break-words text-[0.625rem] text-muted-foreground">{event.lat != null ? `${event.lat.toFixed(4)}, ${event.lon?.toFixed(4)}` : "koordinat tidak tersedia"}</p>
            </div>
            <Button size="sm" variant="outline" className="min-h-11 shrink-0 rounded-xl px-3" disabled={busy === event.id} onClick={() => onClose(event.id)}>
              Tandai selesai
            </Button>
          </div>
        </li>
      ))}
    </ul>
  )
}