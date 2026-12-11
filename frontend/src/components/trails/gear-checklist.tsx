import { useEffect, useState } from "react"
import { Backpack, Check } from "lucide-react"
import { cn } from "@/lib/utils"

const GEAR = [
  { id: "headlamp", label: "Headlamp + baterai cadangan" },
  { id: "jacket", label: "Jaket tahan angin dan hujan" },
  { id: "layer", label: "Lapisan hangat kering (spare)" },
  { id: "water", label: "Air minum sesuai durasi" },
  { id: "food", label: "Makanan cadangan" },
  { id: "firstaid", label: "P3K pribadi" },
  { id: "navigation", label: "Peta offline + daya cadangan" },
  { id: "communication", label: "Kontak tepercaya dan nomor darurat" },
]

const KEY = "kaldera.checklist.v1"

export function GearChecklist({ className }: { className?: string }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({})

  useEffect(() => {
    try {
      const stored = localStorage.getItem(KEY)
      if (stored) setChecked(JSON.parse(stored) as Record<string, boolean>)
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }, [])

  const toggle = (id: string) => {
    setChecked((current) => {
      const next = { ...current, [id]: !current[id] }
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* abaikan */
      }
      return next
    })
  }

  const total = GEAR.length
  const done = GEAR.filter((item) => checked[item.id]).length

  return (
    <section className={cn("rounded-lg border border-border bg-card p-4", className)} aria-labelledby="gear-title">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <Backpack className="size-4 text-muted-foreground" aria-hidden="true" />
          <h3 id="gear-title" className="text-sm font-semibold">
            Checklist perlengkapan
          </h3>
        </div>
        <span className="font-mono text-[0.6875rem] text-muted-foreground tabular">
          {done} dari {total}
        </span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      <ul className="mt-3 grid gap-1 sm:grid-cols-2">
        {GEAR.map((item) => {
          const isChecked = Boolean(checked[item.id])
          return (
            <li key={item.id}>
              <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded px-1 text-sm hover:bg-accent/50">
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-4.5 shrink-0 items-center justify-center rounded border transition-colors",
                    isChecked ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background",
                  )}
                >
                  {isChecked ? <Check className="size-3" /> : null}
                </span>
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={isChecked}
                  onChange={() => toggle(item.id)}
                />
                <span className={cn(isChecked && "text-muted-foreground line-through")}>{item.label}</span>
              </label>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[0.625rem] text-muted-foreground">
        Checklist ini bukan penilaian kesiapan pendaki dan bukan izin berangkat.
      </p>
    </section>
  )
}
