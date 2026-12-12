import { useEffect, useRef } from "react"
import { Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { useMediaQuery } from "@/hooks/use-media-query"
import { closeSearch, REGIONS, setQuery, setRegion, setSearchOpen, useHomeFilter } from "@/lib/home-filter"

/**
 * Pencarian dan chip pulau beranda. Di ponsel kolom cari ringkas jadi satu
 * tombol kaca pembesar di kiri chip; chip tetap bisa digeser mendatar tanpa
 * menggeser tombol itu. Di desktop kolom cari tampil penuh sejajar chip.
 */
export function HomeControls() {
  const { query, region, searchOpen } = useHomeFilter()
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const inputRef = useRef<HTMLInputElement>(null)
  const open = isDesktop || searchOpen

  // Kolom cari yang tampil langsung difokuskan, termasuk lewat pintasan Ctrl/Cmd+K.
  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setSearchOpen(true)
        inputRef.current?.focus()
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
  }, [])

  return (
    <>
      {open ? (
        <label className="relative flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-white/12 bg-white/[0.06] px-3 text-white focus-within:border-primary/70 focus-within:ring-1 focus-within:ring-primary/40 sm:min-h-10 lg:max-w-[320px]">
          <Search className="size-4 shrink-0 text-white/50" aria-hidden="true" />
          <span className="sr-only">Cari gunung atau jalur</span>
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeSearch()
            }}
            placeholder="Cari gunung atau jalur…"
            className="min-w-0 flex-1 bg-transparent py-2 text-xs text-white outline-none placeholder:text-white/40"
          />
          {query || !isDesktop ? (
            <button
              type="button"
              onClick={closeSearch}
              aria-label={query ? "Hapus pencarian" : "Tutup pencarian"}
              className="flex size-7 items-center justify-center rounded text-white/55 hover:text-white"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          ) : (
            <kbd className="hidden rounded border border-white/15 px-1.5 py-0.5 font-mono text-[0.5625rem] text-white/60 lg:block">
              Ctrl K
            </kbd>
          )}
        </label>
      ) : (
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Cari gunung atau jalur"
          aria-expanded={false}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.06] text-white/70 hover:bg-white/10 hover:text-white"
        >
          <Search className="size-4.5" aria-hidden="true" />
        </button>
      )}

      {open && !isDesktop ? null : (
        <div className="-mx-1 flex w-full min-w-0 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden sm:w-auto sm:flex-1">
          {REGIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setRegion(item.key)}
              aria-pressed={region === item.key}
              className={cn(
                "min-h-11 shrink-0 rounded-lg px-3 text-[0.6875rem] font-medium transition-colors sm:min-h-9",
                region === item.key ? "bg-white text-[#111827]" : "text-white/55 hover:bg-white/8 hover:text-white",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </>
  )
}