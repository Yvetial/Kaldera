import { useEffect, type RefObject } from "react"
import { cn } from "@/lib/utils"
import { renderShareCard, SHARE_CARD_SIZES } from "@/lib/share-card-render"
import type { ShareCardData, ShareCardVariant } from "@/lib/share-card"

type Props = {
  data: ShareCardData
  variant: ShareCardVariant
  canvasRef?: RefObject<HTMLCanvasElement | null>
  className?: string
}

/** Pratinjau kartu dirender langsung ke canvas agar PNG yang dibagikan identik. */
export function ShareCardPreview({ data, variant, canvasRef, className }: Props) {
  const size = SHARE_CARD_SIZES[variant]

  useEffect(() => {
    const canvas = canvasRef?.current
    if (!canvas) return
    void renderShareCard(canvas, data, variant).catch(() => undefined)
  }, [canvasRef, data, variant])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`Kartu pendakian ${data.mountain}`}
      className={cn("block h-auto w-full", className)}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
    />
  )
}