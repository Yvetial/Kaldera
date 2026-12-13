import { useEffect } from "react"
import { listAlerts } from "@/services/alerts"
import { addNotification } from "@/lib/notification-center"

const POLL_MS = 10 * 60 * 1000

/**
 * Masukkan peringatan VONA/VEN terbaru ke pusat notifikasi agar lonceng tidak
 * kosong walau peringatan posisi belum dinyalakan. Toast tetap dikhususkan
 * untuk peringatan yang menyangkut posisi pengguna.
 */
export function useAlertInbox(): void {
  useEffect(() => {
    let cancelled = false

    const run = async () => {
      try {
        const payload = await listAlerts({ limit: 8 })
        if (cancelled) return
        for (const item of payload.data) {
          if (item.expired) continue
          addNotification({
            key: `cap:${item.identifier}`,
            tone: "warning",
            title: item.title,
            body: item.summary,
            meta: `${payload.source}${item.sent ? ` · ${item.sent}` : ""}${payload.stale ? " · belum terkini" : ""}`,
            href: item.link ?? "/peringatan",
            at: item.sent ? Date.parse(item.sent) : undefined,
          })
        }
      } catch {
        // Jaringan lambat/offline: coba lagi pada putaran berikutnya.
      }
    }

    void run()
    const timer = window.setInterval(run, POLL_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])
}
