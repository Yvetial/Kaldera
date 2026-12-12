import { useState } from "react"
import { KeyRound, UserPlus } from "lucide-react"
import { loginAccount, registerAccount } from "@/services/account"
import { ApiError } from "@/services/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { cn } from "@/lib/utils"
import type { HikerAccount } from "@/types/api"

type Mode = "masuk" | "daftar"

/** Formulir akun pendaki. Dipakai halaman akun untuk masuk atau mendaftar. */
export function AccountAuthForm({
  onSignedIn,
  initialMode = "masuk",
}: {
  onSignedIn: (account: HikerAccount) => void
  initialMode?: Mode
}) {
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [displayName, setDisplayName] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const account =
        mode === "daftar"
          ? await registerAccount(email.trim(), password, displayName)
          : await loginAccount(email.trim(), password)
      onSignedIn(account)
    } catch (failure) {
      setError(
        failure instanceof ApiError ? failure.message : "Tidak dapat memproses akun.",
      )
    } finally {
      setBusy(false)
    }
  }

  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex gap-1 rounded-lg bg-muted p-1" role="tablist" aria-label="Mode akun">
        {(["masuk", "daftar"] as const).map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={mode === item}
            onClick={() => switchMode(item)}
            className={cn(
              "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              mode === item
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item === "masuk" ? "Masuk" : "Daftar"}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="mt-4 space-y-3">
        {error ? (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        {mode === "daftar" ? (
          <div className="space-y-1.5">
            <Label htmlFor="nama-tampilan">Nama pendaki (opsional)</Label>
            <Input
              id="nama-tampilan"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              autoComplete="nickname"
              maxLength={120}
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="akun-email">Email</Label>
          <Input
            id="akun-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="username"
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="akun-sandi">Kata sandi</Label>
          <Input
            id="akun-sandi"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === "daftar" ? "new-password" : "current-password"}
            minLength={8}
            required
          />
          {mode === "daftar" ? (
            <p className="text-[0.6875rem] text-muted-foreground">Minimal 8 karakter.</p>
          ) : null}
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {mode === "daftar" ? (
            <UserPlus className="size-4" aria-hidden="true" />
          ) : (
            <KeyRound className="size-4" aria-hidden="true" />
          )}
          {busy ? "Memproses…" : mode === "daftar" ? "Buat akun" : "Masuk"}
        </Button>
      </form>

      <p className="mt-4 text-[0.625rem] leading-relaxed text-muted-foreground">
        Akun hanya menyimpan riwayat pendakian Anda. Data status gunung tetap berasal dari
        MAGMA PVMBG dan tidak dipengaruhi akun ini.
      </p>
    </div>
  )
}
