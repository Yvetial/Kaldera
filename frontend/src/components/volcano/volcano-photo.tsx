import { useState } from "react"
import { cn } from "@/lib/utils"
import { VOLCANO_PHOTOS } from "@/lib/volcano-photos"
import { MountainArt } from "@/components/volcano/mountain-art"

/**
 * Latar foto gunung untuk kartu. Dekoratif: nama gunung sudah ada sebagai teks
 * di kartu, jadi gambar diberi alt kosong agar pembaca layar tidak mengulang.
 * Bila gunung tidak punya foto berlisensi bebas, dipakai ilustrasi siluet.
 */
export function VolcanoPhoto({
  code,
  level,
  className,
}: {
  code: string
  level?: number | null
  className?: string
}) {
  const credit = VOLCANO_PHOTOS[code]
  const [failed, setFailed] = useState(false)

  if (!credit || failed) {
    return <MountainArt code={code} level={level} className={className} />
  }

  return (
    <img
      src={credit.file}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn("h-full w-full object-cover", className)}
    />
  )
}

/** Atribusi wajib untuk foto berlisensi CC: penulis, lisensi, tautan berkas. */
export function PhotoCredit({ code, className }: { code: string; className?: string }) {
  const credit = VOLCANO_PHOTOS[code]

  if (!credit) {
    return <span className={className}>Ilustrasi KALDERA</span>
  }

  return (
    <a
      href={credit.source}
      target="_blank"
      rel="noreferrer"
      className={cn("underline decoration-dotted underline-offset-2 hover:text-foreground", className)}
    >
      Foto: {credit.artist} · {credit.license}
    </a>
  )
}