import { useEffect } from "react"
import { Link, useNavigate } from "react-router-dom"
import { ArrowLeft, Shield } from "lucide-react"
import { isSignedIn } from "@/services/account"
import { useHikerAccount } from "@/hooks/use-hiker-account"
import { AccountAuthForm } from "@/components/account/account-auth-form"

/** Tab masuk akun pendaki. Pintu masuknya tombol akun di bilah navigasi. */
export function SignInPage() {
  const account = useHikerAccount()
  const navigate = useNavigate()

  // Token adalah sumber kebenaran: profil lokal boleh belum terbaca.
  useEffect(() => {
    if (account || isSignedIn()) navigate("/akun", { replace: true })
  }, [account, navigate])

  return (
    <div className="mx-auto w-full max-w-md px-4 pb-12 pt-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Kembali ke peta
      </Link>

      <h1 className="text-xl font-semibold">Masuk atau daftar</h1>
      <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">
        Akun menyimpan riwayat pendakian Anda dari mode offline, lalu bisa dibuka kembali
        dari perangkat lain.
      </p>

      <div className="mt-5">
        <AccountAuthForm onSignedIn={() => navigate("/akun", { replace: true })} />
      </div>

      <Link
        to="/pengelola/masuk"
        className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <Shield className="size-4" aria-hidden="true" />
        Masuk sebagai pengelola
      </Link>
    </div>
  )
}
