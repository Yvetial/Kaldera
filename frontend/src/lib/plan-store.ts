export type SavedPlan = {
  token: string
  hiker_name: string
  trail_id: number
  trail_name: string
  mountain: string
  created_at: string
  start_at: string
  /** Diisi saat rencana ditutup; entri tetap disimpan agar riwayat bisa disinkronkan. */
  closed_at?: string | null
}

const KEY = "kaldera.plans.v1"

export function listSavedPlans(): SavedPlan[] {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is SavedPlan =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as SavedPlan).token === "string" &&
        typeof (item as SavedPlan).hiker_name === "string",
    )
  } catch {
    return []
  }
}

export function savePlan(plan: SavedPlan): void {
  const current = listSavedPlans().filter((item) => item.token !== plan.token)
  const next = [plan, ...current].slice(0, 20)
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* penyimpanan penuh/diblokir: tautan tetap bisa disalin dari halaman rencana */
  }
}

/**
 * Tandai rencana selesai tanpa membuang entrinya: jejak GPS dan tombol
 * "Simpan ke akun" masih perlu dijangkau dari daftar perangkat.
 */
export function markSavedPlanClosed(token: string): void {
  const current = listSavedPlans()
  const target = current.find((item) => item.token === token)
  if (!target || target.closed_at) return
  savePlan({ ...target, closed_at: new Date().toISOString() })
}

export function removeSavedPlan(token: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(listSavedPlans().filter((item) => item.token !== token)))
  } catch {
    /* abaikan */
  }
  // Hapus juga salinan rencana + jejak GPS: data pribadi tidak boleh tertinggal
  // di perangkat setelah pengguna menghapus rencananya.
  clearCachedPlan(token)
}

const PLAN_KEY = "kaldera.plan-cache.v1"
const TRACK_KEY = "kaldera.track.v1"

/**
 * Salinan rencana untuk dibuka tanpa sinyal. Token tetap jadi kunci; data
 * pribadi hanya tersimpan di perangkat dan dibersihkan saat rencana dihapus.
 */
export function cachePlan(token: string, plan: unknown): void {
  try {
    const raw = localStorage.getItem(PLAN_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {}
    parsed[token] = { at: Date.now(), plan }
    const entries = Object.entries(parsed)
      .sort((a, b) => Number((b[1] as { at?: number }).at ?? 0) - Number((a[1] as { at?: number }).at ?? 0))
      .slice(0, 10)
    localStorage.setItem(PLAN_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    /* penyimpanan penuh: mode pendakian tetap butuh jaringan */
  }
}

export function readCachedPlan<T>(token: string): T | null {
  try {
    const raw = localStorage.getItem(PLAN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Record<string, { plan?: T } | undefined>
    return parsed[token]?.plan ?? null
  } catch {
    return null
  }
}

export function cacheTrack(token: string, track: unknown[]): void {
  try {
    localStorage.setItem(`${TRACK_KEY}.${token}`, JSON.stringify(track.slice(-400)))
  } catch {
    /* jejak hilang saat penyimpanan penuh; tidak fatal */
  }
}

export function readCachedTrack<T>(token: string): T[] {
  try {
    const raw = localStorage.getItem(`${TRACK_KEY}.${token}`)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

export function clearCachedPlan(token: string): void {
  try {
    const raw = localStorage.getItem(PLAN_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      delete parsed[token]
      localStorage.setItem(PLAN_KEY, JSON.stringify(parsed))
    }
    localStorage.removeItem(`${TRACK_KEY}.${token}`)
  } catch {
    /* abaikan */
  }
}

const SYNCED_KEY = "kaldera.hike-synced.v1"

/** Waktu unggah terakhir riwayat rencana ini (penanda lokal, bukan data server). */
export function hikeSyncedAt(token: string): string | null {
  try {
    return localStorage.getItem(`${SYNCED_KEY}.${token}`)
  } catch {
    return null
  }
}

export function markHikeSynced(token: string, syncedAt: string | null): void {
  try {
    if (syncedAt) localStorage.setItem(`${SYNCED_KEY}.${token}`, syncedAt)
    else localStorage.removeItem(`${SYNCED_KEY}.${token}`)
  } catch {
    /* penanda hanya untuk tampilan; unggahan tetap idempoten */
  }
}

const RECORD_ID_KEY = "kaldera.hike-record.v1"

/**
 * ID catatan pendakian yang stabil per rencana. Dipakai sebagai kunci
 * idempotensi saat mengunggah ke akun, sehingga menekan tombol simpan dua kali
 * hanya memperbarui catatan yang sama.
 */
export function hikeRecordId(token: string): string {
  const storageKey = `${RECORD_ID_KEY}.${token}`
  try {
    const existing = localStorage.getItem(storageKey)
    if (existing) return existing
    const created = `hk${crypto.randomUUID().replace(/-/g, "").slice(0, 30)}`
    localStorage.setItem(storageKey, created)
    return created
  } catch {
    return `hk${crypto.randomUUID().replace(/-/g, "").slice(0, 30)}`
  }
}
