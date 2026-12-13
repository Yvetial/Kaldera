import { useEffect, useMemo, useState } from "react"
import { Link, Navigate } from "react-router-dom"
import { ArrowLeft, ChevronRight, CloudUpload, Mountain, RefreshCw, TrendingUp } from "lucide-react"
import { cn } from "@/lib/utils"
import { formatNumber } from "@/lib/format"
import { useApi } from "@/hooks/use-api"
import { useHikerAccount } from "@/hooks/use-hiker-account"
import { useOnlineStatus } from "@/hooks/use-online"
import { useMediaQuery } from "@/hooks/use-media-query"
import { deleteHike, fetchAccount, isSignedIn, listHikes, signOut } from "@/services/account"
import { ApiError } from "@/services/api"
import { loadVolcanoCatalog } from "@/services/volcanoes"
import { listTrails } from "@/services/trails"
import { pendingHikeUploads, type QueuedHikeUpload } from "@/offline/db"
import { syncPendingHikes } from "@/offline/sync"
import { findMountainFromList, summarizeSummits } from "@/lib/summits"
import { buildShareCardFromHike, type ShareCardData } from "@/lib/share-card"
import { ShareHikeDialog } from "@/components/share/share-hike-dialog"
import {
  compactDuration,
  currentWeekDays,
  dayBuckets,
  dayIndexFromKey,
  dayKeyFromIndex,
  shortDateLabel,
  todayIndex,
  totalsFor,
  weekBuckets,
  weekStartIndex,
  weekStreak,
  type ActivityBucket,
  type AscentMap,
  type HikeMetric,
  type HikeTotals,
} from "@/lib/hike-stats"
import { AccountHeader } from "@/components/account/profile-header"
import { ActivityChart, MetricChips } from "@/components/account/activity-chart"
import { WeekSparkline } from "@/components/account/week-sparkline"
import { TrackHeatmap, TrainingDots } from "@/components/account/track-heatmap"
import { TrailVisits, TrailVisitsPanel } from "@/components/account/trail-visits"
import { SummitSummary } from "@/components/account/summit-summary"
import { HikeList } from "@/components/account/hike-list"
import { PushSettings } from "@/components/account/push-settings"
import { LoadingBlock, ErrorState } from "@/components/shared/feedback"
import type { HikeRecord } from "@/types/api"
import { Button } from "@/components/ui/button"

type Tab = "ringkasan" | "summit" | "jalur" | "riwayat" | "lainnya"

// Label mengikuti isi yang benar-benar ada: tidak ada tab sosial, lencana,
// atau favorit karena backend tidak menyimpannya.
const DESKTOP_TABS: { id: Tab; label: string }[] = [
  { id: "ringkasan", label: "Ringkasan" },
  { id: "summit", label: "Gunung disummit" },
  { id: "jalur", label: "Jalur didaki" },
  { id: "riwayat", label: "Riwayat" },
]

const MOBILE_TABS: { id: Tab; label: string }[] = [
  { id: "ringkasan", label: "Ringkasan" },
  { id: "riwayat", label: "Riwayat" },
  { id: "lainnya", label: "Lainnya" },
]

export function AccountPage() {
  const account = useHikerAccount()
  const { online } = useOnlineStatus()
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const [tabState, setTabState] = useState<Tab>("ringkasan")
  const [version, setVersion] = useState(0)
  const [pending, setPending] = useState<QueuedHikeUpload[]>([])
  const [syncing, setSyncing] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [shareData, setShareData] = useState<ShareCardData | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const tabs = isDesktop ? DESKTOP_TABS : MOBILE_TABS
  // Resize bisa menyisakan tab yang tidak ada di set aktif (mis. "Jalur" di
  // ponsel); panel jatuh ke Ringkasan alih-alih kosong.
  const tab: Tab = tabs.some((item) => item.id === tabState) ? tabState : "ringkasan"
  const setTab = setTabState
  const [metric, setMetric] = useState<HikeMetric>("distance")
  const [scope, setScope] = useState<"week" | "month">("week")
  // Waktu dibekukan saat halaman dibuka agar bucket minggu tidak bergerak
  // di tengah sesi.
  const [now] = useState(() => new Date())

  // Sesi ditentukan token; profil boleh belum terbaca saat offline.
  const signedIn = isSignedIn()

  const hikesState = useApi(
    `account-hikes:${version}:${signedIn}`,
    (signal) => (signedIn ? listHikes(signal) : Promise.resolve([])),
  )

  const catalogState = useApi(
    `account-volcanoes:${signedIn}`,
    (signal) => (signedIn ? loadVolcanoCatalog(signal) : Promise.resolve([])),
  )

  // Array stabil agar useMemo di bawah tidak dihitung ulang tiap render.
  const hikes = useMemo(() => hikesState.data ?? [], [hikesState.data])
  const volcanoes = useMemo(() => catalogState.data ?? [], [catalogState.data])
  const trailIds = useMemo(
    () =>
      [
        ...new Set(
          hikes
            .map((hike) => hike.trail_id)
            .filter((id): id is number => typeof id === "number"),
        ),
      ]
        .sort((a, b) => a - b)
        .join(","),
    [hikes],
  )

  // Katalog jalur hanya diambil bila ada pendakian, untuk memetakan `ascent_m`
  // (elevasi tidak direkam oleh GPS perangkat).
  const trailsState = useApi(`account-trails:${trailIds}`, (signal) =>
    trailIds ? listTrails(undefined, signal) : Promise.resolve([]),
  )
  const ascents: AscentMap = useMemo(
    () => new Map((trailsState.data ?? []).map((trail) => [trail.id, trail.ascent_m ?? null])),
    [trailsState.data],
  )

  const summits = useMemo(() => summarizeSummits(hikes, volcanoes), [hikes, volcanoes])
  const buckets = useMemo(
    () => (scope === "week" ? dayBuckets(hikes, ascents, 7, now) : weekBuckets(hikes, ascents, 12, now)),
    [hikes, ascents, scope, now],
  )
  const rangeTotals = useMemo(() => {
    if (!buckets.length) return totalsFor([], ascents)
    const from = buckets[0].startIndex
    const to = buckets[buckets.length - 1].startIndex + (scope === "week" ? 0 : 6)
    return totalsFor(hikes, ascents, from, to)
  }, [buckets, hikes, ascents, scope])

  const weekTotals = useMemo(
    () => totalsFor(hikes, ascents, weekStartIndex(todayIndex(now)), todayIndex(now)),
    [hikes, ascents, now],
  )
  const monthTotals = useMemo(
    () => totalsFor(hikes, ascents, todayIndex(now) - 27, todayIndex(now)),
    [hikes, ascents, now],
  )
  const yearTotals = useMemo(
    () => totalsFor(hikes, ascents, dayIndexFromKey(`${now.getFullYear()}-01-01`), todayIndex(now)),
    [hikes, ascents, now],
  )
  const allTotals = useMemo(() => totalsFor(hikes, ascents), [hikes, ascents])
  const streak = useMemo(() => weekStreak(hikes, now), [hikes, now])
  const weekDays = useMemo(() => currentWeekDays(hikes, now), [hikes, now])
  const lastWeekDay = buckets.length ? buckets[buckets.length - 1].startIndex : todayIndex(now)
  const rangeText =
    scope === "week"
      ? `${shortDateLabel(buckets[0]?.startIndex ?? lastWeekDay)} – ${shortDateLabel(lastWeekDay)} ${dayKeyFromIndex(lastWeekDay).slice(0, 4)}`
      : "12 minggu terakhir"

  // Elevasi baru muncul setelah katalog jalur termuat; selama itu jangan
  // tampilkan "—" yang berarti "tidak ada data".
  const elevationPending = trailsState.loading || (trailsState.data === null && trailIds !== "")
  const elevator = (totals: HikeTotals) =>
    elevationPending ? "…" : totals.elevationHikes ? `${formatNumber(totals.elevationM, 0)} m` : "—"

  const elevationNote =
    rangeTotals.hikes === 0
      ? null
      : rangeTotals.elevationHikes === 0
        ? "Elevasi tidak tersedia: tidak ada jalur katalog yang cocok dengan riwayat ini."
        : rangeTotals.elevationHikes < rangeTotals.hikes
          ? `${rangeTotals.elevationHikes} dari ${rangeTotals.hikes} pendakian punya data elevasi jalur.`
          : "Elevasi dari profil jalur katalog, bukan dari GPS perangkat."

  useEffect(() => {
    if (!isSignedIn()) return
    fetchAccount().catch((failure: unknown) => {
      // Hanya sesi kedaluwarsa yang mengeluarkan pengguna; gangguan jaringan
      // tidak boleh menghapus sesi yang masih berlaku (mode lapangan).
      if (failure instanceof ApiError && failure.status === 401) signOut()
    })
  }, [])

  useEffect(() => {
    pendingHikeUploads().then(setPending)
  }, [version, signedIn])

  useEffect(() => {
    if (online && pending.length) void syncPendingHikes().then(() => setVersion((v) => v + 1))
  }, [online, pending.length])

  const handleShare = (hike: HikeRecord) => {
    const trail = (trailsState.data ?? []).find((item) => item.id === hike.trail_id) ?? null
    const volcano = findMountainFromList(volcanoes, hike.mountain_name ?? trail?.mountain ?? null)
    setShareData(buildShareCardFromHike({ hike, trail, volcano }))
    setShareOpen(true)
  }

  const handleDelete = async (id: number) => {
    setDeletingId(id)
    try {
      await deleteHike(id)
      setVersion((value) => value + 1)
    } finally {
      setDeletingId(null)
    }
  }

  const syncNow = async () => {
    setSyncing(true)
    try {
      await syncPendingHikes()
      setVersion((value) => value + 1)
    } finally {
      setSyncing(false)
    }
  }

  // Tab profil hanya untuk pendaki yang sudah masuk; tamu diarahkan ke tab masuk.
  if (!signedIn) return <Navigate to="/masuk" replace />

  const pendingCard = pending.length ? (
    <PendingCard pending={pending} online={online} syncing={syncing} onSync={syncNow} />
  ) : null

  const hikesBlock =
    hikesState.loading && !hikesState.data ? (
      <LoadingBlock label="Memuat riwayat…" rows={3} />
    ) : hikesState.error ? (
      <ErrorState
        message={hikesState.error.message}
        hint="Periksa koneksi lalu coba lagi."
        onRetry={hikesState.reload}
      />
    ) : (
      <HikeList hikes={hikes} deletingId={deletingId} onDelete={handleDelete} onShare={handleShare} />
    )

  return (
    <div
      className={cn(
        "mx-auto w-full px-3 pb-12 sm:px-4",
        isDesktop ? "max-w-[1320px] pt-4" : "max-w-[520px] pt-4",
      )}
    >
      {isDesktop ? null : (
        <Link
          to="/"
          className="mb-3 inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Kembali ke peta
        </Link>
      )}

      {isDesktop ? (
        <header className="border-b border-border pb-3">
          <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">AKUN PENDAKI</p>
          <h1 className="mt-1 text-2xl font-semibold">Akun pendaki</h1>
          <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">
            Riwayat pendakian dari mode offline, statistik ringkas, dan pengaturan notifikasi
            perangkat. Statistik dihitung hanya dari riwayat yang benar-benar tersinkron.
          </p>
        </header>
      ) : (
        <h1 className="sr-only">Akun pendaki</h1>
      )}

      <div className="mt-4">
        <AccountHeader
          account={account}
          hikes={hikes}
          summits={summits.length}
          now={now}
          variant={isDesktop ? "desktop" : "mobile"}
          onSignOut={signOut}
        />
      </div>

      <TabBar tabs={tabs} tab={tab} onChange={setTab} />

      <div
        role="tabpanel"
        id={`panel-${tab}`}
        aria-labelledby={`tab-${tab}`}
        className="mt-4 focus-visible:outline-none"
        tabIndex={-1}
      >
        {tab === "ringkasan" ? (
          isDesktop ? (
            <div className="grid items-start gap-[18px] lg:grid-cols-[minmax(0,1fr)_360px]">
              <div className="flex flex-col gap-[18px]">
                <PromoCard hikes={hikes} onOpenTrails={() => setTab("jalur")} />
                <ActivityCard
                  buckets={buckets}
                  metric={metric}
                  scope={scope}
                  rangeText={rangeText}
                  totals={rangeTotals}
                  elevationNote={elevationNote}
                  elevationValue={elevator(rangeTotals)}
                  onMetric={setMetric}
                  onScope={setScope}
                />
                <PushSettings />
                {pendingCard}
              </div>
              <div className="flex flex-col gap-[18px]">
                <StatsCard
                  monthTotals={monthTotals}
                  yearTotals={yearTotals}
                  allTotals={allTotals}
                  year={now.getFullYear()}
                  elevator={elevator}
                />
                <SummitSummary hikes={hikes} volcanoes={volcanoes} variant="panel" />
                <TrailVisitsPanel hikes={hikes} />
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="minggu-ini-title">
                <h2 id="minggu-ini-title" className="text-sm font-semibold">
                  Minggu ini
                </h2>
                <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                  <Tile label="Jarak" value={`${formatNumber(weekTotals.distanceKm, 1)} km`} />
                  <Tile label="Waktu" value={compactDuration(weekTotals.durationMin)} />
                  <Tile label="Elevasi gain" value={elevator(weekTotals)} />
                </dl>
                <WeekSparkline buckets={weekBuckets(hikes, ascents, 12, now)} className="mt-3" />
                <details className="mt-2 text-[0.6875rem] text-muted-foreground">
                  <summary className="cursor-pointer">Catatan angka</summary>
                  <p className="mt-1 leading-relaxed">
                    Elevasi berasal dari profil jalur katalog; pendakian tanpa jalur dikenal tidak
                    dihitung. Jarak dan waktu diambil dari riwayat tersimpan.
                  </p>
                </details>
              </section>

              <section className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3.5">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold">Runtutan</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {streak > 0
                      ? `${streak} minggu berturut-turut ada pendakian`
                      : "Belum ada runtutan mingguan"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("riwayat")}
                  className="flex min-h-11 shrink-0 items-center gap-1 rounded-xl border border-border px-3 text-xs font-medium hover:bg-accent"
                >
                  Riwayat
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </button>
              </section>

              <PushSettings />

              <div className="grid grid-cols-2 gap-3.5">
                <SummitTile summits={summits.length} total={volcanoes.length} />
                <ElevationTile
                  metres={allTotals.elevationM}
                  hikes={allTotals.hikes}
                  known={allTotals.elevationHikes}
                  pending={elevationPending}
                />
              </div>

              <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="riwayat-ringkas-title">
                <div className="flex items-center justify-between gap-3">
                  <h2 id="riwayat-ringkas-title" className="text-sm font-semibold">
                    Riwayat pendakian
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("riwayat")}
                    className="-mr-2 inline-flex min-h-11 items-center rounded-lg px-2 text-[0.6875rem] font-medium text-primary-ink underline decoration-dotted underline-offset-2"
                  >
                    Buka riwayat
                  </button>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {shortDateLabel(weekDays[0].index)} – {shortDateLabel(weekDays[6].index)}{" "}
                  {dayKeyFromIndex(weekDays[0].index).slice(0, 4)} ·{" "}
                  <span className="tabular">{weekTotals.hikes}</span> pendakian
                </p>
                <TrainingDots hikes={hikes} now={now} className="mt-3" />
                {hikes.length ? null : (
                  <p className="mt-3 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                    Belum ada riwayat tersinkron. Selesai mendaki di mode offline, lalu tekan “Simpan
                    ke akun”. Riwayat akan dikirim otomatis saat jaringan tersedia.
                  </p>
                )}
              </section>

              {pendingCard}
            </div>
          )
        ) : null}

        {tab === "summit" ? (
          <div className="space-y-3.5">
            <SummitSummary hikes={hikes} volcanoes={volcanoes} />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Pencocokan memakai nama gunung pada riwayat terhadap katalog MAGMA; gunung yang tidak
              dikenal tidak dihitung. KALDERA tidak menambahkan klaim puncak yang tidak ada di
              riwayat.
            </p>
          </div>
        ) : null}

        {tab === "jalur" ? (
          <div className="space-y-3.5">
            <TrailVisits hikes={hikes} />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Daftar ini dihitung dari riwayat pendakian, bukan penanda favorit. Nama jalur berasal
              dari rencana yang Anda pakai saat mendaki.
            </p>
          </div>
        ) : null}

        {tab === "riwayat" ? (
          <div className="space-y-3.5">
            {pendingCard}
            {hikesBlock}
          </div>
        ) : null}

        {tab === "lainnya" ? (
          <div className="space-y-3.5">
            <StatsCard
              monthTotals={monthTotals}
              yearTotals={yearTotals}
              allTotals={allTotals}
              year={now.getFullYear()}
              elevator={elevator}
            />
            <SummitSummary hikes={hikes} volcanoes={volcanoes} variant="panel" />
            <TrailVisitsPanel hikes={hikes} />
            <p className="text-xs leading-relaxed text-muted-foreground">
              KALDERA belum menyimpan fitur sosial (mengikuti/pengikut), lencana, atau penanda jalur
              favorit, jadi bagian itu tidak ditampilkan di sini.
            </p>
          </div>
        ) : null}
      </div>
      <ShareHikeDialog open={shareOpen} onOpenChange={setShareOpen} data={shareData} />
    </div>
  )
}

function TabBar({
  tabs,
  tab,
  onChange,
}: {
  tabs: { id: Tab; label: string }[]
  tab: Tab
  onChange: (tab: Tab) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="Bagian akun"
      className="mt-4 flex gap-1 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((item) => (
        <button
          key={item.id}
          id={`tab-${item.id}`}
          role="tab"
          type="button"
          aria-selected={tab === item.id}
          aria-controls={`panel-${item.id}`}
          onClick={() => onChange(item.id)}
          className={cn(
            "min-h-11 shrink-0 border-b-2 px-3 text-sm font-medium transition-colors",
            tab === item.id
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[0.6875rem] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-mono text-base font-semibold tabular">{value}</dd>
    </div>
  )
}

function PromoCard({ hikes, onOpenTrails }: { hikes: HikeRecord[]; onOpenTrails: () => void }) {
  const count = hikes.length
  return (
    <section className="rounded-2xl border border-border bg-card p-5" aria-labelledby="promo-title">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="promo-title" className="text-sm font-semibold">
            Peta jejak pendakian
          </h2>
          <p className="mt-1 max-w-[52ch] text-xs leading-relaxed text-muted-foreground">
            Visualisasi jalur dari seluruh riwayat mode offline Anda. Titik jejak diambil sampel dan
            tetap di perangkat ini — tidak ada jejak yang dikirim keluar dari akun Anda.
          </p>
          <button
            type="button"
            onClick={onOpenTrails}
            className="mt-2 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-primary-ink underline decoration-dotted underline-offset-2"
          >
            Lihat jalur yang pernah didaki
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
        <span
          className="hidden size-13 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground sm:flex"
          aria-hidden="true"
        >
          <TrendingUp className="size-5" />
        </span>
      </div>
      <TrackHeatmap hikes={hikes} className="mt-4" />
      <p className="mt-2 text-[0.6875rem] text-muted-foreground">
        <span className="tabular">{count}</span> pendakian tersinkron menjadi sumber peta ini.
      </p>
    </section>
  )
}

function ActivityCard({
  buckets,
  metric,
  scope,
  rangeText,
  totals,
  elevationNote,
  elevationValue,
  onMetric,
  onScope,
}: {
  buckets: ActivityBucket[]
  metric: HikeMetric
  scope: "week" | "month"
  rangeText: string
  totals: HikeTotals
  elevationNote: string | null
  elevationValue: string
  onMetric: (metric: HikeMetric) => void
  onScope: (scope: "week" | "month") => void
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5" aria-labelledby="aktivitas-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="aktivitas-title" className="text-sm font-semibold">
          Aktivitas
        </h2>
        <span className="text-[0.6875rem] text-muted-foreground">{rangeText}</span>
      </div>

      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
        <Tile label="Pendakian" value={formatNumber(totals.hikes, 0)} />
        <Tile label="Waktu" value={compactDuration(totals.durationMin)} />
        <Tile label="Jarak" value={`${formatNumber(totals.distanceKm, 1)} km`} />
        <Tile label="Elevasi" value={elevationValue} />
      </dl>

      <ActivityChart buckets={buckets} metric={metric} scope={scope} className="mt-5" />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <MetricChips metric={metric} onChange={onMetric} />
        <button
          type="button"
          aria-pressed={scope === "month"}
          onClick={() => onScope(scope === "month" ? "week" : "month")}
          className={cn(
            "min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors",
            scope === "month"
              ? "border-primary/50 bg-primary/12 font-semibold text-foreground"
              : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          {scope === "month" ? "12 minggu" : "Mingguan"}
        </button>
      </div>

      {elevationNote ? (
        <p className="mt-2 text-[0.6875rem] leading-relaxed text-muted-foreground">{elevationNote}</p>
      ) : null}
    </section>
  )
}

function StatsCard({
  monthTotals,
  yearTotals,
  allTotals,
  year,
  elevator,
}: {
  monthTotals: HikeTotals
  yearTotals: HikeTotals
  allTotals: HikeTotals
  year: number
  elevator: (totals: HikeTotals) => string
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="statistik-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="statistik-title" className="text-sm font-semibold">
          Statistik saya
        </h2>
        <Mountain className="size-4.5 text-muted-foreground" aria-hidden="true" />
      </div>

      <StatSection
        title="4 minggu terakhir"
        rows={[
          { label: "Pendakian", value: formatNumber(monthTotals.hikes, 0) },
          { label: "Waktu", value: compactDuration(monthTotals.durationMin) },
          { label: "Elevasi", value: elevator(monthTotals) },
        ]}
        className="mt-3"
      />
      <StatSection
        title={`${year} (tahun berjalan)`}
        rows={[
          { label: "Pendakian", value: formatNumber(yearTotals.hikes, 0) },
          { label: "Waktu", value: compactDuration(yearTotals.durationMin) },
          { label: "Elevasi", value: elevator(yearTotals) },
        ]}
        className="mt-3 border-t border-border pt-3"
      />
      <StatSection
        title="Sepanjang waktu"
        rows={[
          { label: "Pendakian", value: formatNumber(allTotals.hikes, 0) },
          { label: "Waktu", value: compactDuration(allTotals.durationMin) },
          { label: "Jarak", value: `${formatNumber(allTotals.distanceKm, 1)} km` },
          { label: "Elevasi", value: elevator(allTotals) },
        ]}
        className="mt-3 border-t border-border pt-3"
      />
      <p className="mt-3 text-[0.625rem] leading-relaxed text-muted-foreground">
        Elevasi dijumlahkan dari profil jalur katalog untuk pendakian yang jalurnya dikenal
        ({allTotals.elevationHikes} dari {allTotals.hikes}), bukan dari GPS perangkat.
      </p>
    </section>
  )
}

function StatSection({
  title,
  rows,
  className,
}: {
  title: string
  rows: { label: string; value: string }[]
  className?: string
}) {
  return (
    <div className={className}>
      <h3 className="font-mono text-[0.625rem] font-bold uppercase tracking-[0.12em] text-muted-foreground">
        {title}
      </h3>
      <dl className="mt-2 space-y-1.5 text-xs">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="font-mono font-semibold tabular">{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function SummitTile({ summits, total }: { summits: number; total: number }) {
  const ratio = total > 0 ? Math.min(1, summits / total) : 0
  const radius = 20
  const circumference = 2 * Math.PI * radius
  return (
    <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="summit-tile-title">
      <h2 id="summit-tile-title" className="text-[0.8125rem] font-semibold">
        Gunung disummit
      </h2>
      <svg viewBox="0 0 48 48" className="mt-3 size-12" role="img" aria-label={`${summits} dari ${total} gunung`}>
        <circle cx="24" cy="24" r={radius} fill="none" stroke="var(--border)" strokeWidth="4" />
        <circle
          cx="24"
          cy="24"
          r={radius}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${(circumference * ratio).toFixed(1)} ${circumference.toFixed(1)}`}
          transform="rotate(-90 24 24)"
        />
      </svg>
      <p className="mt-2 text-xs text-muted-foreground">
        <span className="font-mono font-semibold tabular text-foreground">{summits}</span> dari{" "}
        <span className="tabular">{total}</span> gunung katalog
      </p>
    </section>
  )
}

function ElevationTile({
  metres,
  hikes,
  known,
  pending,
}: {
  metres: number
  hikes: number
  known: number
  pending: boolean
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="elevasi-tile-title">
      <h2 id="elevasi-tile-title" className="text-[0.8125rem] font-semibold">
        Total elevasi
      </h2>
      <p className="mt-3 font-mono text-xl font-semibold tabular text-primary-ink">
        {pending ? "…" : known ? `${formatNumber(metres, 0)} m` : "—"}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {pending
          ? "Memuat profil jalur…"
          : known
            ? `Dari ${known} dari ${hikes} pendakian`
            : "Belum ada jalur katalog yang cocok"}
      </p>
    </section>
  )
}

function PendingCard({
  pending,
  online,
  syncing,
  onSync,
}: {
  pending: QueuedHikeUpload[]
  online: boolean
  syncing: boolean
  onSync: () => void
}) {
  return (
    <section className="rounded-2xl border border-status-2/40 bg-status-2/[0.07] p-4" aria-labelledby="pending-title">
      <h2 id="pending-title" className="flex items-center gap-2 text-sm font-semibold">
        <CloudUpload className="size-4" aria-hidden="true" />
        <span className="tabular">{pending.length}</span> riwayat menunggu sinkron
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        {online ? "Jaringan tersedia — kirim sekarang." : "Akan dikirim otomatis saat jaringan kembali."}
      </p>
      <Button className="mt-3 min-h-11 rounded-xl px-3.5" variant="outline" onClick={onSync} disabled={syncing || !online}>
        <RefreshCw className={syncing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
        Sinkronkan sekarang
      </Button>
    </section>
  )
}
