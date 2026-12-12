import { useEffect } from "react"
import { addNotification, type NotificationTone } from "@/lib/notification-center"
import { toast } from "@/lib/toast-store"

type PushMessage = {
  type: "kaldera:push"
  payload: {
    title?: string
    body?: string
    tag?: string
    url?: string
    tone?: NotificationTone
    meta?: string | null
  }
}

function isPushMessage(value: unknown): value is PushMessage {
  return typeof value === "object" && value !== null && (value as { type?: string }).type === "kaldera:push"
}

/**
 * Notifikasi Web Push yang datang saat aplikasi terbuka: masukkan ke lonceng
 * dan tampilkan toast hanya bila peristiwanya belum pernah dicatat, sehingga
 * push dan pemantauan posisi di tab tidak menampilkan dua kali.
 */
export function usePushInbox(): void {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return

    const onMessage = (event: MessageEvent) => {
      if (!isPushMessage(event.data)) return
      const { title, body, tag, url, tone, meta } = event.data.payload
      if (!title) return
      const isNew = addNotification({
        // Pakai tag yang sama dengan peringatan lokal agar tidak dobel.
        key: tag ?? `push:${title}`,
        tone: tone ?? "info",
        title,
        body,
        meta: meta ?? undefined,
        href: url,
      })
      if (isNew) {
        const notify = toast[tone === "danger" ? "danger" : tone === "warning" ? "warning" : "info"]
        notify({
          title,
          description: body ?? "",
          meta: meta ?? undefined,
          action: url ? { label: "Lihat detail", href: url } : undefined,
          timeoutMs: tone === "danger" ? 14000 : 10000,
        })
      }
    }

    navigator.serviceWorker.addEventListener("message", onMessage)
    return () => navigator.serviceWorker.removeEventListener("message", onMessage)
  }, [])
}
