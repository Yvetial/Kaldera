/**
 * Penyaring beranda (kata kunci, pulau, panel daftar) disimpan di store supaya
 * bilah cari dan chip pulau bisa hidup di shell dan bergeser mulus antar rute
 * tanpa dipasang dua kali di halaman beranda.
 */
import { useSyncExternalStore } from "react"

export const REGIONS = [
  { key: "semua", label: "Semua" },
  { key: "jawa", label: "Jawa" },
  { key: "sumatra", label: "Sumatra" },
  { key: "bali-nusa-tenggara", label: "Bali & Nusa Tenggara" },
  { key: "sulawesi", label: "Sulawesi" },
  { key: "maluku-papua", label: "Maluku & Papua" },
] as const

export type RegionKey = (typeof REGIONS)[number]["key"]

export type HomeFilter = { query: string; region: RegionKey; listOpen: boolean; searchOpen: boolean }

let state: HomeFilter = { query: "", region: "semua", listOpen: false, searchOpen: false }
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function update(patch: Partial<HomeFilter>) {
  const next = { ...state, ...patch }
  if (
    next.query === state.query &&
    next.region === state.region &&
    next.listOpen === state.listOpen &&
    next.searchOpen === state.searchOpen
  ) {
    return
  }
  state = next
  for (const listener of listeners) listener()
}

export function setQuery(query: string) {
  update({ query })
}

export function setRegion(region: RegionKey) {
  update({ region })
}

export function setListOpen(listOpen: boolean) {
  update({ listOpen })
}

/** Menutup kolom cari sekaligus membersihkan kata kunci agar peta tidak tersaring diam-diam. */
export function closeSearch() {
  update({ searchOpen: false, query: "" })
}

export function setSearchOpen(searchOpen: boolean) {
  update(searchOpen ? { searchOpen } : { searchOpen, query: "" })
}

export function useHomeFilter(): HomeFilter {
  return useSyncExternalStore(subscribe, () => state, () => state)
}