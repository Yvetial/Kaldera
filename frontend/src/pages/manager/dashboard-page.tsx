import { useState } from "react"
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

export function ManagerDashboardPage() {
  const navigate = useNavigate()
  const overviewState = useApi("manager-overview", (signal) => managerOverview(signal))
  const trailsState = useApi("manager-trails", (signal) => listTrails(undefined, signal))
  const [busy, setBusy] = useState<number | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [closureReason, setClosureReason] = useState<Record<number, string>>({})

  const unauthorized = overviewState.error instanceof ApiError && overviewState.error.status === 401

  if (unauthorized) {
    return (
      <div className="mx-auto w-full max-w-md p-6">
        <div className="rounded-lg border border-border bg-card p-5">
          <Shield className="size-6 text-muted-foreground" aria-hidden="true" />
          <h1 className="mt-2 text-lg font-semibold">Sesi pengelola tidak aktif</h1>
          <p className="mt-1 text-sm text-muted-foreground">Masuk kembali untuk membuka dashboard. Backend tetap memvalidasi setiap permintaan.</p>
          <Button className="mt-3" onClick={() => navigate("/pengelola/masuk")}>Masuk pengelola</Button>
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

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-8 pt-4 sm:px-4">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
        <div>
          <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">DASHBOARD PENGELOLA</p>
          <h1 className="mt-1 text-2xl font-semibold">Operasi jalur dan sesi aktif</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {overview.manager.email} · cakupan {overview.manager.volcano_codes.length ? overview.manager.volcano_codes.join(", ") : "semua gunung"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={overviewState.reload} disabled={overviewState.loading}>
            <RefreshCw className={cn("size-3.5", overviewState.loading && "animate-spin")} aria-hidden="true" />
            Muat ulang
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { setManagerToken(null); navigate("/pengelola/masuk") }}>
            <LogOut className="size-3.5" aria-hidden="true" />
            Keluar
          </Button>
        </div>
      </header>

      {message ? (
        <div role="status" className="mt-3 flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm">
          <Check className="size-4 text-status-1" aria-hidden="true" />
          {message}
        </div>
      ) : null}

      <section aria-label="Ringkasan" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Gunung", value: counts.volcanoes, icon: Shield },
          { label: "Gunung stale", value: counts.volcanoes_stale, icon: TriangleAlert },
          { label: "Rencana aktif", value: counts.active_plans, icon: Users },
          { label: "Overdue", value: counts.overdue_plans, icon: Clock3 },
          { label: "SOS terbuka", value: counts.sos_open, icon: Radio },
          { label: "Peringatan", value: counts.alerts, icon: AlertTriangle },
        ].map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-center justify-between gap-1">
                <p className="text-[0.625rem] text-muted-foreground">{item.label}</p>
                <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </div>
              <p className="mt-1 font-mono text-xl tabular">{item.value}</p>
            </div>
          )
        })}
      </section>

      {counts.volcanoes_stale > 0 ? (
        <div className="mt-3 rounded-lg border border-status-2/40 bg-status-2/10 p-3 text-sm">
          <p className="font-medium">Data resmi belum segar untuk {counts.volcanoes_stale} gunung</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Kode: {overview.stale_volcano_codes.slice(0, 24).join(", ")}
            {overview.stale_volcano_codes.length > 24 ? `, +${overview.stale_volcano_codes.length - 24}` : ""}.
            Jangan menyebut data ini terkini ke pengguna.
          </p>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-card" aria-labelledby="plans-title">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <h2 id="plans-title" className="flex items-center gap-1.5 text-sm font-semibold">
              <Users className="size-4 text-muted-foreground" aria-hidden="true" />
              Sesi pendakian aktif
            </h2>
            <span className="font-mono text-[0.625rem] text-muted-foreground">{overview.plans.length}</span>
          </div>
          {overview.plans.length ? (
            <ul className="divide-y divide-border/60">
              {overview.plans.map((plan) => (
                <li key={plan.id} className="px-3 py-2.5 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{plan.hiker_name}</p>
                      <p className="text-[0.6875rem] text-muted-foreground">{plan.trail?.name ?? "Jalur tidak tersedia"}</p>
                    </div>
                    <span className={cn("shrink-0 rounded border px-1.5 py-0.5 text-[0.5625rem]", plan.status === "overdue" ? "border-status-4/40 text-status-4" : "border-status-1/40 text-status-1")}>
                      {plan.status}
                    </span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-2 gap-2 text-[0.625rem] text-muted-foreground">
                    <p>Mulai {formatDateTime(plan.start_at)}</p>
                    <p>Batas {formatDateTime(plan.deadline)}</p>
                    <p className="col-span-2 flex items-center gap-1">
                      <MapPin className="size-3" aria-hidden="true" />
                      Posisi terakhir {plan.last_known.at ? formatRelative(plan.last_known.at) : "belum ada"}
                      {plan.last_known.lat != null ? ` · ${plan.last_known.lat.toFixed(3)}, ${plan.last_known.lon?.toFixed(3)}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4"><EmptyState title="Tidak ada sesi aktif" description="Belum ada rencana aktif dalam cakupan pengelola." icon={<Users className="size-4" />} /></div>
          )}
        </section>

        <section className="rounded-lg border border-border bg-card" aria-labelledby="sos-title">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <h2 id="sos-title" className="flex items-center gap-1.5 text-sm font-semibold">
              <Radio className="size-4 text-muted-foreground" aria-hidden="true" />
              SOS
            </h2>
            <span className="font-mono text-[0.625rem] text-muted-foreground">{counts.sos_open}</span>
          </div>
          {counts.sos_open === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">Tidak ada SOS terbuka.</p>
          ) : (
            <SosList token={overview.manager.email} busy={busy} onClose={closeSos} />
          )}
        </section>
      </div>

      <section className="mt-4 rounded-lg border border-border bg-card" aria-labelledby="closure-title">
        <div className="flex items-center gap-1.5 border-b border-border/70 px-3 py-2">
          <Route className="size-4 text-muted-foreground" aria-hidden="true" />
          <h2 id="closure-title" className="text-sm font-semibold">Status jalur</h2>
          <span className="ml-auto text-[0.625rem] text-muted-foreground">perubahan langsung memengaruhi rencana baru</span>
        </div>
        {trailsState.loading && !trailsState.data ? (
          <div className="p-3"><LoadingBlock rows={2} label="Memuat jalur" /></div>
        ) : trailsState.error ? (
          <div className="p-3"><ErrorState message={trailsState.error.message} onRetry={trailsState.reload} /></div>
        ) : (
          <ul className="divide-y divide-border/60">
            {(trailsState.data ?? []).map((trail) => (
              <li key={trail.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{trail.name}</p>
                  <p className="text-[0.625rem] text-muted-foreground">
                    {trail.mountain} · {trail.closed_by_manager ? `ditutup: ${trail.closed_reason ?? "tanpa alasan"}` : "terbuka"}
                  </p>
                </div>
                {!trail.closed_by_manager ? (
                  <input
                    value={closureReason[trail.id] ?? ""}
                    onChange={(event) => setClosureReason((current) => ({ ...current, [trail.id]: event.target.value }))}
                    placeholder="Alasan penutupan"
                    aria-label={`Alasan menutup ${trail.name}`}
                    className="min-h-9 min-w-[150px] rounded border border-input bg-background px-2 text-xs"
                  />
                ) : null}
                <Button
                  size="sm"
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

      <p className="mt-3 text-[0.625rem] text-muted-foreground">
        Waktu server {formatDateTime(overview.server_time)}. Posisi terakhir bukan pelacakan real-time; selalu cantumkan waktunya.
      </p>
    </div>
  )
}

function SosList({ token, busy, onClose }: { token: string; busy: number | null; onClose: (id: number) => void }) {
  const state = useApi(`manager-sos:${token}`, (signal) => managerSos(signal))
  if (state.loading) return <div className="p-3"><LoadingBlock rows={2} label="Memuat SOS" /></div>
  if (state.error) return <div className="p-3"><ErrorState message={state.error.message} onRetry={state.reload} /></div>
  if (!state.data?.length) return <p className="px-3 py-4 text-sm text-muted-foreground">Tidak ada SOS dalam daftar.</p>
  return (
    <ul className="divide-y divide-border/60">
      {state.data.map((event) => (
        <li key={event.id} className="px-3 py-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{event.hiker_name ?? "Pendaki"} · {event.trail ?? "jalur tidak tersedia"}</p>
              <p className="text-[0.625rem] text-muted-foreground">{formatDateTime(event.received_at)} · status {event.status}</p>
              <p className="text-[0.625rem] text-muted-foreground">{event.lat != null ? `${event.lat.toFixed(4)}, ${event.lon?.toFixed(4)}` : "koordinat tidak tersedia"}</p>
            </div>
            <Button size="sm" variant="outline" disabled={busy === event.id} onClick={() => onClose(event.id)}>
              Tandai selesai
            </Button>
          </div>
        </li>
      ))}
    </ul>
  )
}
