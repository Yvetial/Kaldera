/** Klien API KALDERA. Semua panggilan lewat origin yang sama (`/api`),
 *  sehingga token pengelola tidak pernah menyentuh layanan pihak ketiga.
 */

export class ApiError extends Error {
  status: number
  details?: unknown
  hint?: string | null

  constructor(message: string, status: number, details?: unknown, hint?: string | null) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.details = details
    this.hint = hint ?? null
  }
}

const MANAGER_TOKEN_KEY = "kaldera.manager.token"
let memoryToken: string | null = null

export function getManagerToken(): string | null {
  try {
    return sessionStorage.getItem(MANAGER_TOKEN_KEY) ?? memoryToken
  } catch {
    return memoryToken
  }
}

export function setManagerToken(token: string | null) {
  memoryToken = token
  try {
    if (token) sessionStorage.setItem(MANAGER_TOKEN_KEY, token)
    else sessionStorage.removeItem(MANAGER_TOKEN_KEY)
  } catch {
    /* penyimpanan diblokir: sesi tetap berlaku di memori halaman */
  }
}

export function clearManagerToken() {
  setManagerToken(null)
}

/** Token akun pendaki disimpan di localStorage agar sesi bertahan antar kunjungan. */
const HIKER_TOKEN_KEY = "kaldera.hiker.token"

export function getHikerToken(): string | null {
  try {
    return localStorage.getItem(HIKER_TOKEN_KEY)
  } catch {
    return null
  }
}

export function setHikerToken(token: string | null) {
  try {
    if (token) localStorage.setItem(HIKER_TOKEN_KEY, token)
    else localStorage.removeItem(HIKER_TOKEN_KEY)
  } catch {
    /* penyimpanan diblokir: unggahan riwayat akan gagal sampai masuk lagi */
  }
}

export function clearHikerToken() {
  setHikerToken(null)
}

type RequestOptions = {
  method?: string
  body?: unknown
  signal?: AbortSignal
  /** `true` = token pengelola (perilaku lama); `"hiker"` = akun pendaki. */
  auth?: boolean | "hiker"
  timeoutMs?: number
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal, auth = false, timeoutMs = 20000 } = options
  const headers: Record<string, string> = { Accept: "application/json" }
  if (body !== undefined) headers["Content-Type"] = "application/json"
  if (auth) {
    const token = auth === "hiker" ? getHikerToken() : getManagerToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener("abort", () => controller.abort(), { once: true })
  }

  let response: Response
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      credentials: "same-origin",
    })
  } catch (error) {
    clearTimeout(timer)
    if ((error as Error).name === "AbortError") {
      throw new ApiError("Koneksi terlalu lama. Coba lagi.", 0)
    }
    throw new ApiError("Tidak dapat terhubung. Periksa koneksi lalu coba lagi.", 0)
  }
  clearTimeout(timer)

  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (!response.ok) {
    const record = (payload ?? {}) as Record<string, unknown>
    const message =
      typeof record.error === "string"
        ? record.error
        : `Gagal memuat data (${response.status}).`
    throw new ApiError(
      message,
      response.status,
      record.details,
      typeof record.hint === "string" ? record.hint : null,
    )
  }

  return payload as T
}
