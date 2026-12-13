import { Link, NavLink } from "react-router-dom"
import { motion } from "framer-motion"
import {
  BookOpenCheck,
  Compass,
  Database,
  HardDriveDownload,
  HelpCircle,
  Moon,
  Sun,
  TriangleAlert,
  UserRound,
  WifiOff,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { BRAND_SLOT_SIZE, BrandSlot } from "@/components/layout/brand-slot"
import { NotificationBell } from "@/components/shared/notification-bell"
import { useTheme } from "@/app/providers/theme-provider"
import { useOnlineStatus } from "@/hooks/use-online"
import { useHikerAccount } from "@/hooks/use-hiker-account"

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

/** Inisial pendaki untuk tombol akun; tamu melihat ikon orang. */
function initials(name: string | null | undefined): string | null {
  if (!name) return null
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
  return letters || null
}

/**
 * Rail navigasi tetap di desktop untuk semua tab. Dirender sekali oleh AppShell
 * (tanpa remount antar-rute) sehingga logo dan penanda tab aktif tidak berkedip.
 */
export function AppRail() {
  const { theme, toggleTheme } = useTheme()
  const account = useHikerAccount()
  const signedIn = account !== null
  const accountLabel = signedIn
    ? `Akun pendaki: ${account.display_name ?? account.email}`
    : "Masuk ke akun"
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
        <NotificationBell align="start" />
        <Link
          to={signedIn ? "/akun" : "/masuk"}
          title={accountLabel}
          aria-label={accountLabel}
          className="relative flex size-9 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground outline-none transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-primary"
        >
          {initials(account?.display_name) ?? <UserRound className="size-4.5" aria-hidden="true" />}
          <span
            aria-hidden="true"
            className={cn(
              "absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-sidebar",
              signedIn ? "bg-pine" : "bg-muted-foreground",
            )}
          />
        </Link>
      </div>
    </aside>
  )
}
