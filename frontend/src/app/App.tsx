import { useEffect } from "react"
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom"
import { TooltipProvider } from "@/components/ui/tooltip"
import { ThemeProvider } from "@/app/providers/theme-provider"
import { AppShell } from "@/components/layout/app-shell"
import { HomePage } from "@/pages/home-page"
import { VolcanoDetailPage } from "@/pages/volcano-detail-page"
import { TrailDetailPage } from "@/pages/trail-detail-page"
import { CompareTrailsPage } from "@/pages/compare-trails-page"
import { AlertsPage } from "@/pages/alerts-page"
import { PlanPage } from "@/pages/plan-page"
import { PlanDetailPage } from "@/pages/plan-detail-page"
import { OfflinePackagesPage } from "@/pages/offline-packages-page"
import { HikingModePage } from "@/pages/hiking-mode-page"
import { SignInPage } from "@/pages/sign-in-page"
import { AccountPage } from "@/pages/account-page"
import { SourcePage } from "@/pages/source-page"
import { HelpPage } from "@/pages/help-page"
import { NotFoundPage } from "@/pages/not-found-page"
import { ManagerLoginPage } from "@/pages/manager/login-page"
import { ManagerDashboardPage } from "@/pages/manager/dashboard-page"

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
          <Routes>
            <Route element={<AppShell />}>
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
            <Route path="rencana/:token/pendakian" element={<HikingModePage />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </ThemeProvider>
  )
}
