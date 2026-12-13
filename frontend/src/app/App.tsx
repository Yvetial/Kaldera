import { lazy, Suspense, useEffect } from "react"
import { BrowserRouter, Link, Route, Routes, useLocation, useRouteError } from "react-router-dom"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ThemeProvider } from "@/app/providers/theme-provider"
import { AppShell } from "@/components/layout/app-shell"
import { HomePage } from "@/pages/home-page"

/**
 * Halaman selain beranda dimuat saat rutenya dibuka. Chunk awal cukup memuat
 * beranda; sisanya (termasuk pengelola dan mode pendakian) menyusul.
 */
const VolcanoDetailPage = lazy(() => import("@/pages/volcano-detail-page").then((m) => ({ default: m.VolcanoDetailPage })))
const TrailDetailPage = lazy(() => import("@/pages/trail-detail-page").then((m) => ({ default: m.TrailDetailPage })))
const CompareTrailsPage = lazy(() => import("@/pages/compare-trails-page").then((m) => ({ default: m.CompareTrailsPage })))
const AlertsPage = lazy(() => import("@/pages/alerts-page").then((m) => ({ default: m.AlertsPage })))
const PlanPage = lazy(() => import("@/pages/plan-page").then((m) => ({ default: m.PlanPage })))
const PlanDetailPage = lazy(() => import("@/pages/plan-detail-page").then((m) => ({ default: m.PlanDetailPage })))
const OfflinePackagesPage = lazy(() => import("@/pages/offline-packages-page").then((m) => ({ default: m.OfflinePackagesPage })))
const HikingModePage = lazy(() => import("@/pages/hiking-mode-page").then((m) => ({ default: m.HikingModePage })))
const SignInPage = lazy(() => import("@/pages/sign-in-page").then((m) => ({ default: m.SignInPage })))
const AccountPage = lazy(() => import("@/pages/account-page").then((m) => ({ default: m.AccountPage })))
const SourcePage = lazy(() => import("@/pages/source-page").then((m) => ({ default: m.SourcePage })))
const HelpPage = lazy(() => import("@/pages/help-page").then((m) => ({ default: m.HelpPage })))
const NotFoundPage = lazy(() => import("@/pages/not-found-page").then((m) => ({ default: m.NotFoundPage })))
const ManagerLoginPage = lazy(() => import("@/pages/manager/login-page").then((m) => ({ default: m.ManagerLoginPage })))
const ManagerDashboardPage = lazy(() => import("@/pages/manager/dashboard-page").then((m) => ({ default: m.ManagerDashboardPage })))

/** Jaring pengaman bila rute gagal dirender (mis. chunk tidak dapat diunduh). */
function RouteError() {
  const error = useRouteError()
  const detail = error instanceof Error ? error.message : null
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-lg font-semibold">Halaman tidak dapat dimuat</h1>
      <p className="text-sm text-muted-foreground">
        Sambungan mungkin terputus atau versi aplikasi baru saja diperbarui. Muat ulang halaman, lalu coba lagi.
      </p>
      {detail ? <p className="text-xs text-muted-foreground/70">Detail teknis: {detail}</p> : null}
      <div className="flex gap-2">
        <button type="button" className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground" onClick={() => window.location.reload()}>
          Muat ulang
        </button>
        <Link to="/" className="rounded-md border px-3 py-2 text-sm">
          Kembali ke beranda
        </Link>
      </div>
    </div>
  )
}

/** Layar tunggu singkat saat chunk rute sedang diunduh. */
function PageFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4 text-sm text-muted-foreground" role="status">
      Memuat halaman…
    </div>
  )
}

function RouteEffects() {
  const location = useLocation()
  useEffect(() => {
    const main = document.getElementById("isi-utama")
    main?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: "auto" })
  }, [location.pathname])
  return null
}

export default function App() {
  return (
    <ThemeProvider>
      <TooltipProvider delayDuration={250}>
        <BrowserRouter>
          <RouteEffects />
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route element={<AppShell />} errorElement={<RouteError />}>
                <Route index element={<HomePage />} />
                <Route path="gunung/:code" element={<VolcanoDetailPage />} />
                <Route path="jalur/:id" element={<TrailDetailPage />} />
                <Route path="bandingkan" element={<CompareTrailsPage />} />
                <Route path="peringatan" element={<AlertsPage />} />
                <Route path="rencana" element={<PlanPage />} />
                <Route path="rencana/:token" element={<PlanDetailPage />} />
                <Route path="paket-offline" element={<OfflinePackagesPage />} />
                <Route path="akun" element={<AccountPage />} />
                <Route path="sumber" element={<SourcePage />} />
                <Route path="bantuan" element={<HelpPage />} />
                <Route path="pengelola" element={<ManagerDashboardPage />} />
                <Route path="pengelola/masuk" element={<ManagerLoginPage />} />
                <Route path="masuk" element={<SignInPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
              <Route path="rencana/:token/pendakian" element={<HikingModePage />} errorElement={<RouteError />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  )
}
