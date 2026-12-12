import { useSyncExternalStore } from "react"
import { accountSnapshot, subscribeAccount } from "@/services/account"
import type { HikerAccount } from "@/types/api"

/** Profil akun pendaki yang reaktif terhadap masuk dan keluar. */
export function useHikerAccount(): HikerAccount | null {
  return useSyncExternalStore(subscribeAccount, accountSnapshot, () => null)
}
