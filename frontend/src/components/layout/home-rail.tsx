import { Link, NavLink } from "react-router-dom"
import { motion } from "framer-motion"
import { BookOpenCheck, Compass, Database, HardDriveDownload, HelpCircle, Shield, TriangleAlert } from "lucide-react"
import { cn } from "@/lib/utils"
import { BrandSlot } from "@/components/layout/brand-slot"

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

/** Rail navigasi khusus Beranda. Dirender oleh AppShell agar bisa dianimasikan saat berpindah shell. */
export function HomeRail() {
  return (
    <aside className="flex h-dvh w-[68px] shrink-0 flex-col items-center border-r border-white/8 bg-sidebar py-3">
      <Link
        to="/"
        aria-label="KALDERA, beranda"
        className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <BrandSlot id="rail" size="size-10" />
      </Link>
      <nav aria-label="Navigasi utama" className="mt-5 flex w-full flex-1 flex-col items-center gap-1">
        <RailLink to="/" label="Beranda" icon={Compass} end />
        <RailLink to="/peringatan" label="Peringatan" icon={TriangleAlert} />
        <RailLink to="/rencana" label="Rencana" icon={BookOpenCheck} />
        <RailLink to="/paket-offline" label="Offline" icon={HardDriveDownload} />
        <span className="my-2 h-px w-7 bg-white/10" aria-hidden="true" />
        <RailLink to="/sumber" label="Sumber" icon={Database} />
        <RailLink to="/bantuan" label="Bantuan" icon={HelpCircle} />
      </nav>
      <div className="flex flex-col items-center gap-2">
        <Link
          to="/pengelola"
          aria-label="Dashboard pengelola"
          className="flex size-11 items-center justify-center rounded-lg text-white/50 hover:bg-white/8 hover:text-white"
        >
          <Shield className="size-4.5" aria-hidden="true" />
        </Link>
        <Link
          to="/akun"
          title="Akun pendaki"
          aria-label="Akun pendaki"
          className="relative flex size-8 items-center justify-center rounded-full bg-primary text-[0.625rem] font-bold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          RA
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-sidebar bg-pine"
          />
        </Link>
      </div>
    </aside>
  )
}
