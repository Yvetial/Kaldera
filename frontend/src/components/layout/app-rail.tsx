import { Link, NavLink } from "react-router-dom"
import { motion } from "framer-motion"
import {
  BookOpenCheck,
  Compass,
  Database,
  HardDriveDownload,
  HelpCircle,
  Moon,
  Shield,
  Sun,
  TriangleAlert,
  WifiOff,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { BRAND_SLOT_SIZE, BrandSlot } from "@/components/layout/brand-slot"
import { HazardWatchButton } from "@/components/shared/hazard-watch-button"
import { useTheme } from "@/app/providers/theme-provider"
import { useOnlineStatus } from "@/hooks/use-online"

type RailLinkProps = {
  to: string
  label: string
  icon: typeof Compass
  end?: boolean
}

function RailLink({ to, label, icon: Icon, end }: RailLinkProps) {
  return (
    <NavLink
      to={to}
      end={end}
      title={label}
      aria-label={label}
      className={({ isActive }) =>
        cn(
          "relative flex size-11 items-center justify-center rounded-lg transition-colors",
          isActive ? "bg-white/8 text-primary" : "text-white/50 hover:bg-white/8 hover:text-white",
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive ? (
            <motion.span
              layoutId="rail-active"
              aria-hidden="true"
              className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r bg-primary"
            />
          ) : null}
          <Icon className="size-4.5" aria-hidden="true" />
        </>
      )}
    </NavLink>
  )
}

/**
 * Rail navigasi tetap di desktop untuk semua tab. Dirender sekali oleh AppShell
 * (tanpa remount antar-rute) sehingga logo dan penanda tab aktif tidak berkedip.
 */
export function AppRail() {
  const { theme, toggleTheme } = useTheme()
  const { online } = useOnlineStatus()

  return (
    <aside
      aria-label="Bilah navigasi"
      className="flex h-dvh w-[68px] shrink-0 flex-col items-center gap-1 border-r border-white/8 bg-sidebar py-3"
    >
      <Link
        to="/"
        aria-label="KALDERA, beranda"
        className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <BrandSlot id="rail" size={BRAND_SLOT_SIZE} />
      </Link>
      <nav
        aria-label="Navigasi utama"
        className="mt-4 flex w-full min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <RailLink to="/" label="Beranda" icon={Compass} end />
        <RailLink to="/peringatan" label="Peringatan" icon={TriangleAlert} />
        <RailLink to="/rencana" label="Rencana" icon={BookOpenCheck} />
        <RailLink to="/paket-offline" label="Offline" icon={HardDriveDownload} />
        <span className="my-2 h-px w-7 bg-white/10" aria-hidden="true" />
        <RailLink to="/sumber" label="Sumber" icon={Database} />
        <RailLink to="/bantuan" label="Bantuan" icon={HelpCircle} />
      </nav>
      <div className="flex shrink-0 flex-col items-center gap-2">
        {online ? null : (
          <span
            title="Sedang offline"
            aria-label="Sedang offline"
            className="flex size-11 items-center justify-center text-status-2"
          >
            <WifiOff className="size-4.5" aria-hidden="true" />
          </span>
        )}
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Gunakan tema terang" : "Gunakan tema gelap"}
          className="flex size-11 items-center justify-center rounded-lg text-white/50 hover:bg-white/8 hover:text-white"
        >
          {theme === "dark" ? <Sun className="size-4.5" aria-hidden="true" /> : <Moon className="size-4.5" aria-hidden="true" />}
        </button>
        <HazardWatchButton />
        <NavLink
          to="/pengelola"
          aria-label="Dashboard pengelola"
          className={({ isActive }) =>
            cn(
              "flex size-11 items-center justify-center rounded-lg transition-colors",
              isActive ? "bg-white/8 text-primary" : "text-white/50 hover:bg-white/8 hover:text-white",
            )
          }
        >
          <Shield className="size-4.5" aria-hidden="true" />
        </NavLink>
        <span
          className="relative flex size-8 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground"
          aria-label="Profil pendaki"
        >
          RA
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-sidebar bg-pine"
          />
        </span>
      </div>
    </aside>
  )
}
