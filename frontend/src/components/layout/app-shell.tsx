import { NavLink, Link, Outlet, useLocation } from "react-router-dom"
import {
  BookOpenCheck,
  Compass,
  Database,
  HardDriveDownload,
  HelpCircle,
  LogIn,
  Menu,
  Moon,
  Shield,
  Sun,
  TriangleAlert,
} from "lucide-react"
import { useState } from "react"
import { cn } from "@/lib/utils"
import { useOnlineStatus } from "@/hooks/use-online"
import { useTheme } from "@/app/providers/theme-provider"
import { OfflineBadge } from "@/components/shared/notices"
import { BrandMark } from "@/components/shared/brand"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"

const NAV = [
  { to: "/", label: "Beranda", icon: Compass, end: true },
  { to: "/peringatan", label: "Peringatan", icon: TriangleAlert },
  { to: "/rencana", label: "Rencana", icon: BookOpenCheck },
  { to: "/paket-offline", label: "Offline", icon: HardDriveDownload },
  { to: "/sumber", label: "Sumber", icon: Database },
  { to: "/bantuan", label: "Bantuan", icon: HelpCircle },
]

const TITLES: Record<string, string> = {
  "/": "Peta status gunung",
  "/peringatan": "Peringatan CAP",
  "/rencana": "Rencana pendakian",
  "/paket-offline": "Paket offline",
  "/sumber": "Pencocokan sumber",
  "/bantuan": "Bantuan dan batasan",
  "/pengelola": "Dashboard pengelola",
  "/pengelola/masuk": "Masuk pengelola",
}

function MobileMenu() {
  const [open, setOpen] = useState(false)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Buka menu navigasi"
          className="flex size-10 items-center justify-center rounded-lg text-sidebar-foreground/80 hover:bg-sidebar-accent lg:hidden"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent side="left" className="border-sidebar-border bg-sidebar text-sidebar-foreground">
        <SheetHeader className="border-b border-sidebar-border/70 px-4 py-4 text-left">
          <SheetTitle className="flex items-center gap-2.5 text-sidebar-foreground">
            <BrandMark className="size-8" />
            KALDERA
          </SheetTitle>
          <SheetDescription className="text-sidebar-foreground/50">
            PWA status gunung dan rencana pendakian.
          </SheetDescription>
        </SheetHeader>
        <nav aria-label="Navigasi seluler" className="space-y-0.5 p-3">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60",
                  )
                }
              >
                <Icon className="size-4" aria-hidden="true" />
                {item.label}
              </NavLink>
            )
          })}
          <Link
            to="/pengelola"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/60"
          >
            <LogIn className="size-4" aria-hidden="true" />
            Dashboard pengelola
          </Link>
        </nav>
      </SheetContent>
    </Sheet>
  )
}

function TopBar() {
  const { online } = useOnlineStatus()
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()
  const title =
    TITLES[location.pathname] ??
    (location.pathname.startsWith("/gunung/")
      ? "Detail gunung"
      : location.pathname.startsWith("/jalur/")
        ? "Detail jalur"
        : location.pathname.startsWith("/rencana/")
          ? "Rencana"
          : location.pathname.startsWith("/pengelola")
            ? "Dashboard pengelola"
            : "KALDERA")

  return (
    <header className="sticky top-0 z-50 bg-sidebar text-sidebar-foreground shadow-[0_1px_0_rgba(255,255,255,0.06)]">
      <div className="mx-auto flex h-16 max-w-[1680px] items-center gap-3 px-3 sm:px-5">
        <Link to="/" className="flex shrink-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <BrandMark className="size-9" />
          <span className="leading-none">
            <span className="block text-[1.05rem] font-bold tracking-[-0.02em]">KALDERA</span>
            <span className="mt-1 hidden font-mono text-[0.5rem] tracking-[0.22em] text-sidebar-foreground/45 sm:block">
              VOLCANO FIELD DESK
            </span>
          </span>
        </Link>

        <nav aria-label="Navigasi utama" className="ml-2 hidden items-center gap-0.5 lg:flex">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "relative flex h-9 items-center gap-2 rounded-lg px-2.5 text-[0.8125rem] font-medium transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground/60 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={cn("size-4", isActive ? "text-sidebar-primary" : "opacity-70")} aria-hidden="true" />
                    {item.label}
                  </>
                )}
              </NavLink>
            )
          })}
        </nav>

        <p className="ml-2 hidden min-w-0 truncate text-sm text-sidebar-foreground/55 xl:block">{title}</p>

        <div className="ml-auto flex items-center gap-1.5">
          <OfflineBadge
            online={online}
            className="hidden border-white/15 bg-white/[0.06] text-white/75 sm:inline-flex"
          />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Gunakan tema terang" : "Gunakan tema gelap"}
            className="flex size-10 items-center justify-center rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            {theme === "dark" ? <Sun className="size-4.5" aria-hidden="true" /> : <Moon className="size-4.5" aria-hidden="true" />}
          </button>
          <Link
            to="/pengelola"
            className="hidden min-h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[0.8125rem] font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent sm:inline-flex"
          >
            <Shield className="size-3.5" aria-hidden="true" />
            Pengelola
          </Link>
          <MobileMenu />
        </div>
      </div>
    </header>
  )
}

const MOBILE_NAV = NAV.slice(0, 5)

function BottomNav() {
  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-sidebar pb-[env(safe-area-inset-bottom)] text-sidebar-foreground lg:hidden"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {MOBILE_NAV.map((item) => {
          const Icon = item.icon
          return (
            <li key={item.to}>
              <NavLink
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-14 flex-col items-center justify-center gap-1 text-[0.625rem]",
                    isActive ? "text-primary" : "text-sidebar-foreground/58 hover:text-sidebar-foreground",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="size-5" aria-hidden="true" />
                    {item.label}
                    <span
                      aria-hidden="true"
                      className={cn("h-0.5 w-6 rounded-full", isActive ? "bg-primary" : "bg-transparent")}
                    />
                  </>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export function AppShell() {
  const isHome = useLocation().pathname === "/"
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <a href="#isi-utama" className="skip-link">
        Lewati ke isi utama
      </a>
      {isHome ? null : <TopBar />}
      <main
        id="isi-utama"
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col pb-14 outline-none lg:pb-0"
      >
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
