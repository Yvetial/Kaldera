import { Link } from "react-router-dom"
import { Compass } from "lucide-react"

export function NotFoundPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-start px-4 py-16">
      <span className="flex size-11 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden="true">
        <Compass className="size-5" />
      </span>
      <h1 className="mt-3 text-2xl font-semibold">Halaman tidak ditemukan</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Tautan mungkin salah atau halaman sudah dipindahkan. Kembali ke peta status gunung untuk memulai lagi.
      </p>
      <Link to="/" className="mt-4 inline-flex min-h-10 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground">
        Kembali ke beranda
      </Link>
    </div>
  )
}
