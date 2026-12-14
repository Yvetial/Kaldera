import { cn } from "@/lib/utils"

/** Logo resmi KALDERA (`public/brand/kaldera-mark.png`). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/brand/kaldera-mark.png"
      alt=""
      width={64}
      height={64}
      className={cn("shrink-0 rounded-[0.7rem] object-cover ring-1 ring-white/15", className)}
    />
  )
}
