/** Akun pendaki: autentikasi dan sinkronisasi riwayat pendakian. */

import { apiFetch, clearHikerToken, getHikerToken, setHikerToken } from "./api"
import type { AccountSession, HikerAccount, HikeRecord, HikeRecordInput } from "@/types/api"

const PROFILE_KEY = "kaldera.hiker.profile"

/**
 * Salinan profil di memori + pelanggan, supaya bilah navigasi bisa ikut
 * berubah saat pengguna masuk/keluar tanpa membaca localStorage tiap render.
 */
let snapshot: HikerAccount | null = null
let snapshotLoaded = false
const listeners = new Set<() => void>()

export function accountSnapshot(): HikerAccount | null {
  if (!snapshotLoaded) {
    snapshotLoaded = true
    snapshot = readAccountProfile()
  }
  return snapshot
}

export function subscribeAccount(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function publish(account: HikerAccount | null): void {
  snapshotLoaded = true
  snapshot = account
  for (const listener of listeners) listener()
}

export function saveAccountProfile(account: HikerAccount): void {
  publish(account)
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(account))
  } catch {
    /* profil hanya untuk tampilan cepat; data utama tetap di server */
  }
}

export function readAccountProfile(): HikerAccount | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as HikerAccount
    return typeof parsed?.id === "number" ? parsed : null
  } catch {
    return null
  }
}

export function isSignedIn(): boolean {
  return getHikerToken() !== null
}

export function signOut(): void {
  clearHikerToken()
  publish(null)
  try {
    localStorage.removeItem(PROFILE_KEY)
  } catch {
    /* abaikan */
  }
}

function acceptSession(session: AccountSession): AccountSession {
  setHikerToken(session.token)
  saveAccountProfile(session.account)
  return session
}

export async function registerAccount(
  email: string,
  password: string,
  displayName?: string,
): Promise<HikerAccount> {
  const payload = await apiFetch<{ data: AccountSession }>("/api/account/register", {
    method: "POST",
    body: { email, password, display_name: displayName?.trim() || null },
  })
  return acceptSession(payload.data).account
}

export async function loginAccount(email: string, password: string): Promise<HikerAccount> {
  const payload = await apiFetch<{ data: AccountSession }>("/api/account/login", {
    method: "POST",
    body: { email, password },
  })
  return acceptSession(payload.data).account
}

export async function fetchAccount(signal?: AbortSignal): Promise<HikerAccount> {
  const payload = await apiFetch<{ data: HikerAccount }>("/api/account/me", {
    auth: "hiker",
    signal,
  })
  saveAccountProfile(payload.data)
  return payload.data
}

export async function listHikes(signal?: AbortSignal): Promise<HikeRecord[]> {
  const payload = await apiFetch<{ data: HikeRecord[] }>("/api/account/hikes", {
    auth: "hiker",
    signal,
  })
  return payload.data
}

export async function uploadHike(input: HikeRecordInput): Promise<HikeRecord> {
  const payload = await apiFetch<{ data: HikeRecord }>("/api/account/hikes", {
    method: "POST",
    body: input,
    auth: "hiker",
  })
  return payload.data
}

export async function deleteHike(id: number): Promise<void> {
  await apiFetch<{ data: { deleted: number } }>(`/api/account/hikes/${id}`, {
    method: "DELETE",
    auth: "hiker",
  })
}
