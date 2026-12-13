import { useRef, useState } from "react"
import { Download, Link2, Share2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ShareCardPreview } from "@/components/share/share-card-preview"
import { buildShareCaption, type ShareCardData, type ShareCardVariant } from "@/lib/share-card"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: ShareCardData | null
}

type Status = { tone: "info" | "error"; text: string } | null

const VARIANTS: { id: ShareCardVariant; label: string; hint: string }[] = [
  { id: "story", label: "Story", hint: "9:16" },
  { id: "feed", label: "Feed", hint: "4:5" },
]

function fileName(data: ShareCardData, variant: ShareCardVariant): string {
  const slug = data.mountain.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
  return `kaldera-${slug || "pendakian"}-${variant}.png`
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function ShareHikeDialog({ open, onOpenChange, data }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [variant, setVariant] = useState<ShareCardVariant>("story")
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>(null)

  if (!data) return null

  const caption = buildShareCaption(data)

  const makeBlob = async (): Promise<Blob | null> => {
    const canvas = canvasRef.current
    if (!canvas) return null
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"))
  }

  const share = async () => {
    setBusy(true)
    setStatus(null)
    try {
      const blob = await makeBlob()
      if (!blob) throw new Error("Kartu belum siap")
      const file = new File([blob], fileName(data, variant), { type: "image/png" })
      const canShareFiles = typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })
      if (canShareFiles) {
        await navigator.share({ files: [file], text: caption, title: `Pendakian ${data.mountain}` })
        setStatus({ tone: "info", text: "Kartu dibagikan." })
      } else {
        download(blob, fileName(data, variant))
        setStatus({ tone: "info", text: "Perangkat belum mendukung bagikan langsung, PNG diunduh." })
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return
      setStatus({ tone: "error", text: "Gagal membagikan kartu. Coba unduh PNG." })
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    setBusy(true)
    setStatus(null)
    try {
      const blob = await makeBlob()
      if (!blob) throw new Error("Kartu belum siap")
      download(blob, fileName(data, variant))
      setStatus({ tone: "info", text: "PNG diunduh." })
    } catch {
      setStatus({ tone: "error", text: "Gagal membuat PNG." })
    } finally {
      setBusy(false)
    }
  }

  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption)
      setStatus({ tone: "info", text: "Caption disalin." })
    } catch {
      setStatus({ tone: "error", text: "Clipboard tidak tersedia." })
    }
  }

  const handleOpenChange = (next: boolean) => {
    if (!next) setStatus(null)
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Bagikan pendakian</DialogTitle>
          <DialogDescription>
            Latar kartu adalah peta relief gunung yang didaki; garis oranye adalah jejak GPS perangkat.
            Bila tile medan tidak dapat dimuat (luring), kartu memakai pola kontur.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Format kartu">
          {VARIANTS.map((item) => (
            <Button
              key={item.id}
              variant={variant === item.id ? "default" : "outline"}
              size="sm"
              onClick={() => setVariant(item.id)}
              aria-pressed={variant === item.id}
            >
              {item.label}
              <span className="font-mono text-[0.625rem] opacity-70">{item.hint}</span>
            </Button>
          ))}
        </div>

        <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-xl bg-[#081114] shadow-lg ring-1 ring-foreground/10">
          <ShareCardPreview data={data} variant={variant} canvasRef={canvasRef} />
        </div>

        <p className="text-[0.6875rem] leading-relaxed text-muted-foreground">
          Indikator risiko cuaca &amp; medan (analisis internal KALDERA). Bukan status resmi PVMBG.
        </p>

        {status ? (
          <p
            role="status"
            className={status.tone === "error" ? "text-[0.6875rem] text-destructive" : "text-[0.6875rem] text-muted-foreground"}
          >
            {status.text}
          </p>
        ) : null}

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button onClick={share} disabled={busy}>
            <Share2 className="size-4" aria-hidden="true" />
            Bagikan
          </Button>
          <Button variant="outline" onClick={save} disabled={busy} aria-label="Unduh PNG">
            <Download className="size-4" aria-hidden="true" />
            PNG
          </Button>
        </div>
        <Button variant="ghost" size="sm" onClick={copyCaption} className="justify-start text-muted-foreground">
          <Link2 className="size-3.5" aria-hidden="true" />
          Salin caption
        </Button>
      </DialogContent>
    </Dialog>
  )
}