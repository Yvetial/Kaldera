import { NavLink, Link, useLocation, useNavigate, useOutlet } from "react-router-dom"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import {
  BookOpenCheck,
  Compass,
  Database,
  HardDriveDownload,
  HelpCircle,
  List,
  Menu,
  Moon,
  Shield,
  Sun,
  TriangleAlert,
  UserRound,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { useOnlineStatus } from "@/hooks/use-online"
import { useTheme } from "@/app/providers/theme-provider"
import { OfflineBadge } from "@/components/shared/notices"
import { NotificationBell } from "@/components/shared/notification-bell"
import { HazardWatchButton } from "@/components/shared/hazard-watch-button"
import { Toaster } from "@/components/ui/toast"
import { useHazardWatch } from "@/hooks/use-hazard-watch"
import { useAlertInbox } from "@/hooks/use-alert-inbox"
import { usePushInbox } from "@/hooks/use-push-inbox"
import { BrandMark } from "@/components/shared/brand"
import {
  BRAND_SIZE_PX,
  BRAND_SLOT_SIZE,
  BrandSlot,
  BrandSlotProvider,
  type BrandRect,
  type BrandSlotId,
} from "@/components/layout/brand-slot"
import { AppRail } from "@/components/layout/app-rail"
import { HomeControls } from "@/components/layout/home-controls"
import { setListOpen } from "@/lib/home-filter"
import { syncPendingHikes } from "@/offline/sync"
import { isSignedIn } from "@/services/account"
import { useHikerAccount } from "@/hooks/use-hiker-account"
import { useMediaQuery } from "@/hooks/use-media-query"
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

/** Tab ponsel: Sumber digantikan Akun; Sumber dan Bantuan tetap di menu tetes. */
const MOBILE_NAV = [
  ...NAV.slice(0, 4),
  { to: "/akun", label: "Akun", icon: UserRound },
]

function MobileMenu() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const account = useHikerAccount()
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
            <BrandMark className={BRAND_SLOT_SIZE} />
            <span className="brand-wordmark">KALDERA</span>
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
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              navigate("/")
              setListOpen(true)
            }}
            className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/60"
          >
            <List className="size-4" aria-hidden="true" />
            Daftar gunung
          </button>
          <Link
            to={account ? "/akun" : "/masuk"}
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/60"
          >
            <UserRound className="size-4" aria-hidden="true" />
            {account ? "Akun pendaki" : "Masuk atau daftar"}
          </Link>
          <Link
            to="/pengelola/masuk"
            onClick={() => setOpen(false)}
            className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/60"
          >
            <Shield className="size-4" aria-hidden="true" />
            Masuk pengelola
          </Link>
          <div className="pt-1">
            <HazardWatchButton variant="row" />
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  )
}

function MobileTopBar() {
  const { online } = useOnlineStatus()
  const { theme, toggleTheme } = useTheme()

  return (
    <header className="z-50 bg-sidebar text-sidebar-foreground shadow-[0_1px_0_rgba(255,255,255,0.06)]">
      <div className="mx-auto flex h-16 max-w-[1680px] items-center gap-2 px-3 sm:px-5">
        <MobileMenu />
        <Link to="/" className="flex shrink-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <BrandSlot id="topbar" size={BRAND_SLOT_SIZE} />
          <span className="leading-none">
            <span className="brand-wordmark block text-[1.05rem] tracking-[-0.02em]">KALDERA</span>
            <span className="mt-1 hidden font-mono text-[0.5rem] tracking-[0.22em] text-sidebar-foreground/60 sm:block">
              VOLCANO FIELD DESK
            </span>
          </span>
        </Link>

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <OfflineBadge
            online={online}
            className="hidden border-white/15 bg-white/[0.06] text-white/75 sm:inline-flex"
          />
          <NotificationBell />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Gunakan tema terang" : "Gunakan tema gelap"}
            className="flex size-10 items-center justify-center rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          >
            {theme === "dark" ? <Sun className="size-4.5" aria-hidden="true" /> : <Moon className="size-4.5" aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  )
}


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
  const { pathname } = useLocation()
  useHazardWatch()
  useAlertInbox()
  usePushInbox()
  const isHome = pathname === "/"
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const { online } = useOnlineStatus()
  const account = useHikerAccount()

  // Sinkronisasi bawaan: begitu ada internet dan pengguna sudah masuk, antrean
  // riwayat pendakian dikirim tanpa perlu membuka halaman Akun.
  useEffect(() => {
    if (!online || !account || !isSignedIn()) return
    void syncPendingHikes().catch(() => undefined)
  }, [online, account])
  const reduced = useReducedMotion()
  const outlet = useOutlet()
  const [slots, setSlots] = useState<Record<BrandSlotId, BrandRect | null>>({ rail: null, topbar: null })
  const brandRef = useRef<HTMLSpanElement>(null)
  const brandCurrent = useRef<{ x: number; y: number; scale: number } | null>(null)
  const brandAnimation = useRef<Animation | null>(null)
  const reportSlot = useCallback((id: BrandSlotId, rect: BrandRect) => {
    setSlots((previous) => {
      const current = previous[id]
      if (
        current &&
        Math.abs(current.left - rect.left) < 0.5 &&
        Math.abs(current.top - rect.top) < 0.5 &&
        Math.abs(current.width - rect.width) < 0.5 &&
        Math.abs(current.height - rect.height) < 0.5
      ) {
        return previous
      }
      return { ...previous, [id]: rect }
    })
  }, [])

  // Logo digambar satu kali di sini, lalu meluncur antar-slot saat rail ⇄ top bar.
  // Logo selalu berakhir di rail pada desktop; di ponsel slotnya digambar langsung di bilah atas.
  const brandRect = isDesktop ? slots.rail ?? null : null

  useEffect(() => {
    const element = brandRef.current
    if (!element || !brandRect) return
    const next = {
      x: brandRect.left + (brandRect.width - BRAND_SIZE_PX) / 2,
      y: brandRect.top + (brandRect.height - BRAND_SIZE_PX) / 2,
      scale: brandRect.width / BRAND_SIZE_PX,
    }
    // Posisi tujuan selalu jadi transform dasar, sehingga bila animasi
    // dibatalkan di tengah jalan logo tetap berakhir di slot yang benar.
    element.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})`

    // Jika animasi sebelumnya belum selesai, mulai dari posisi visual saat ini
    // supaya navigasi cepat berturut-turut tetap mulus tanpa lompatan.
    let previous = brandCurrent.current
    if (brandAnimation.current) {
      const rect = element.getBoundingClientRect()
      previous = { x: rect.left, y: rect.top, scale: rect.width / BRAND_SIZE_PX }
      brandAnimation.current.cancel()
      brandAnimation.current = null
    }
    brandCurrent.current = next

    if (!previous || reduced) return
    if (
      Math.abs(previous.x - next.x) < 0.5 &&
      Math.abs(previous.y - next.y) < 0.5 &&
      Math.abs(previous.scale - next.scale) < 0.001
    ) {
      return
    }

    const animation = element.animate(
      [
        { transform: `translate3d(${previous.x}px, ${previous.y}px, 0) scale(${previous.scale})` },
        { transform: `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale})` },
      ],
      { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    )
    brandAnimation.current = animation
    // Transform dasar sudah di posisi tujuan, jadi setelah animasi dilepas logo
    // selalu mendarat tepat di slot — termasuk bila tab di latar belakang.
    const release = window.setTimeout(() => {
      if (brandAnimation.current !== animation) return
      animation.cancel()
      brandAnimation.current = null
    }, 420)
    animation.onfinish = () => {
      window.clearTimeout(release)
      if (brandAnimation.current !== animation) return
      animation.cancel()
      brandAnimation.current = null
    }
  }, [brandRect, reduced])

  return (
    <BrandSlotProvider report={reportSlot}>
      <div className="relative flex min-h-dvh flex-col bg-background">
        <a href="#isi-utama" className="skip-link">
          Lewati ke isi utama
        </a>

        {/* Selalu dirender agar urutan anak tidak berubah dan logo tidak di-remount saat rute berganti. */}
        <div
          aria-hidden="true"
          className={cn(
            "page-ridges pointer-events-none fixed inset-0 z-0 bg-background transition-opacity duration-300 motion-reduce:transition-none",
            isHome ? "opacity-0" : "opacity-100",
          )}
        >
          <div className="absolute inset-0 bg-gradient-to-b from-background/10 via-background/80 to-background" />
        </div>

        {/* Satu navigasi tetap per ukuran layar: rail di desktop, bilah atas di
            ponsel. Tidak ada pertukaran antar-rute sehingga perpindahan tab
            mulus dan logo tetap di tempatnya. */}
        {isDesktop ? (
          <div className="fixed inset-y-0 left-0 z-40 hidden lg:block">
            <AppRail />
          </div>
        ) : (
          <div className="fixed inset-x-0 top-0 z-50">
            <MobileTopBar />
          </div>
        )}

        {brandRect ? (
          <span
            ref={brandRef}
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-[60] hidden lg:block"
            style={{ width: BRAND_SIZE_PX, height: BRAND_SIZE_PX, willChange: "transform" }}
          >
            <BrandMark className="size-full" />
          </span>
        ) : null}

        <Toaster />

        <main
          id="isi-utama"
          tabIndex={-1}
          className="relative z-10 flex min-h-0 flex-1 flex-col pb-14 outline-none transition-[padding] duration-300 ease-out motion-reduce:transition-none lg:pb-0"
          style={{ paddingTop: isDesktop ? 0 : 64, paddingLeft: isDesktop ? 68 : 0 }}
        >
          {/* Bilah cari + chip pulau beranda: hanya satu salinan, hidup di shell
              pada ponsel agar membuka/menutup beranda mengalir tanpa kedip. */}
          {isDesktop ? null : (
            <motion.div
              initial={false}
              animate={{ height: isHome ? "auto" : 0, opacity: isHome ? 1 : 0 }}
              transition={reduced ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              inert={!isHome}
              data-home-bar={isHome ? "terbuka" : "tertutup"}
              className={cn(
                "z-20 shrink-0 overflow-hidden bg-sidebar text-sidebar-foreground",
                isHome && "border-b border-white/10",
              )}
            >
              <div className="flex items-center gap-2 px-3 py-2 sm:px-5">
                <HomeControls />
              </div>
            </motion.div>
          )}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={pathname}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={
                reduced
                  ? { opacity: 0 }
                  : { opacity: 0, y: -6, transition: { duration: 0.12, ease: [0.22, 1, 0.36, 1] } }
              }
              transition={{ duration: reduced ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-h-0 flex-1 flex-col"
            >
              {outlet}
            </motion.div>
          </AnimatePresence>
        </main>
        <BottomNav />
      </div>
    </BrandSlotProvider>
  )
}
