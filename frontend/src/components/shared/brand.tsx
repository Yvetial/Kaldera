import { cn } from "@/lib/utils"

/** Logo resmi KALDERA (Frame 2278). */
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
