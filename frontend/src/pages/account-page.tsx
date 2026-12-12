import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, CloudUpload, LogOut, RefreshCw, UserRound } from "lucide-react"
import { useApi } from "@/hooks/use-api"
import { useOnlineStatus } from "@/hooks/use-online"
import {
  deleteHike,
  fetchAccount,
  isSignedIn,
  listHikes,
  readAccountProfile,
  signOut,
} from "@/services/account"
import { ApiError } from "@/services/api"
import { loadVolcanoCatalog } from "@/services/volcanoes"
import { pendingHikeUploads, type QueuedHikeUpload } from "@/offline/db"
import { syncPendingHikes } from "@/offline/sync"
import { AccountAuthForm } from "@/components/account/account-auth-form"
import { HikeList } from "@/components/account/hike-list"
import { SummitSummary } from "@/components/account/summit-summary"
import { LoadingBlock, ErrorState } from "@/components/shared/feedback"
import { Button } from "@/components/ui/button"
import type { HikerAccount } from "@/types/api"

export function AccountPage() {
  const { online } = useOnlineStatus()
  const [account, setAccount] = useState<HikerAccount | null>(() =>
    isSignedIn() ? readAccountProfile() : null,
  )
  const [version, setVersion] = useState(0)
  const [pending, setPending] = useState<QueuedHikeUpload[]>([])
  const [syncing, setSyncing] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)

  const signedIn = account !== null

  const hikesState = useApi(
    `account-hikes:${version}:${signedIn}`,
    (signal) => (signedIn ? listHikes(signal) : Promise.resolve([])),
  )

  const catalogState = useApi(
    `account-volcanoes:${signedIn}`,
    (signal) => (signedIn ? loadVolcanoCatalog(signal) : Promise.resolve([])),
  )

  useEffect(() => {
    if (!isSignedIn()) return
    fetchAccount()
      .then(setAccount)
      .catch((failure: unknown) => {
        // Hanya sesi kedaluwarsa yang mengeluarkan pengguna; gangguan jaringan
        // tidak boleh menghapus sesi yang masih berlaku (mode lapangan).
        if (failure instanceof ApiError && failure.status === 401) {
          signOut()
          setAccount(null)
        }
      })
  }, [])

  useEffect(() => {
    pendingHikeUploads().then(setPending)
  }, [version, signedIn])

  useEffect(() => {
    if (online && pending.length) void syncPendingHikes().then(() => setVersion((v) => v + 1))
  }, [online, pending.length])

  const onSignedIn = (next: HikerAccount) => {
    setAccount(next)
    setVersion((value) => value + 1)
  }

  const onSignOut = () => {
    signOut()
    setAccount(null)
  }

  const handleDelete = async (id: number) => {
    setDeletingId(id)
    try {
      await deleteHike(id)
      setVersion((value) => value + 1)
    } finally {
      setDeletingId(null)
    }
  }

  const syncNow = async () => {
    setSyncing(true)
    try {
      await syncPendingHikes()
      setVersion((value) => value + 1)
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-12 pt-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Kembali ke peta
      </Link>

      <h1 className="text-xl font-semibold">Akun pendaki</h1>
      <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">
        Simpan riwayat pendakian dari mode offline ke akun Anda, lalu buka kembali dari
        perangkat lain.
      </p>

      <div className="mt-5">
        {!signedIn ? (
          <AccountAuthForm onSignedIn={onSignedIn} />
        ) : (
          <div className="space-y-5">
            <section className="rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"
                    aria-hidden="true"
                  >
                    <UserRound className="size-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {account.display_name ?? "Pendaki"}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{account.email}</p>
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={onSignOut}>
                  <LogOut className="size-3.5" aria-hidden="true" />
                  Keluar
                </Button>
              </div>
            </section>

            {hikesState.data && catalogState.data ? (
              <SummitSummary hikes={hikesState.data} volcanoes={catalogState.data} />
            ) : null}

            {pending.length ? (
              <section className="rounded-xl border border-border bg-muted/40 p-4">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <CloudUpload className="size-4" aria-hidden="true" />
                  {pending.length} riwayat menunggu sinkron
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {online
                    ? "Jaringan tersedia — kirim sekarang."
                    : "Akan dikirim otomatis saat jaringan kembali."}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-3"
                  onClick={syncNow}
                  disabled={syncing || !online}
                >
                  <RefreshCw className={syncing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
                  Sinkronkan sekarang
                </Button>
              </section>
            ) : null}

            <section>
              <h2 className="mb-2 text-sm font-semibold">Riwayat pendakian</h2>
              {hikesState.loading && !hikesState.data ? (
                <LoadingBlock label="Memuat riwayat…" rows={3} />
              ) : hikesState.error ? (
                <ErrorState
                  message={hikesState.error.message}
                  hint="Periksa koneksi lalu coba lagi."
                  onRetry={hikesState.reload}
                />
              ) : (
                <HikeList
                  hikes={hikesState.data ?? []}
                  deletingId={deletingId}
                  onDelete={handleDelete}
                />
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  )
}
