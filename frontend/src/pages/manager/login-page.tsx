import { useState } from "react"
import { Link, Navigate, useNavigate } from "react-router-dom"
import { ArrowLeft, KeyRound, Shield } from "lucide-react"
import { managerLogin } from "@/services/manager"
import { ApiError, getManagerToken } from "@/services/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"

export function ManagerLoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Sesi pengelola disimpan di tab ini; halaman masuk tidak boleh meminta
  // kredensial lagi hanya karena tombol Back peramban ditekan.
  if (getManagerToken()) return <Navigate to="/pengelola" replace />

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await managerLogin(email.trim(), password)
      // `replace` membuang halaman masuk dari riwayat: Back kembali ke halaman
      // sebelumnya, bukan ke formulir login.
      navigate("/pengelola", { replace: true })
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Gagal masuk.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 pb-10 pt-10">
      <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" aria-hidden="true" />
        Kembali ke peta
      </Link>
      <div className="rounded-xl border border-border bg-card p-5">
        <span className="flex size-10 items-center justify-center rounded-lg bg-sidebar text-sidebar-foreground">
          <Shield className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-3 text-xl font-semibold">Masuk pengelola</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Khusus pengelola jalur berwenang. Sesi berlaku 12 jam di tab ini.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Kata sandi</Label>
            <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
          </div>
          <Button type="submit" className="w-full" disabled={submitting}>
            <KeyRound className="size-4" aria-hidden="true" />
            {submitting ? "Memeriksa…" : "Masuk"}
          </Button>
        </form>
        {/* Kredensial demo hanya muncul saat pengembangan, bukan di build produksi. */}
        {import.meta.env.DEV ? (
          <p className="mt-3 text-[0.625rem] leading-relaxed text-muted-foreground">
            Akun demo: <span className="font-mono">manager@example.com</span> /{" "}
            <span className="font-mono">rahasia12345</span>
          </p>
        ) : null}
      </div>
    </div>
  )
}
