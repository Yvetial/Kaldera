/* Service worker tambahan: notifikasi Web Push KALDERA.
 * Dimuat lewat `importScripts` dari service worker Workbox, jadi tidak
 * menggantikan penanganan cache/offline.
 *
 * Pesan selalu menyebut sumber dan waktu evaluasi; KALDERA tidak menetapkan
 * radius aman dan tidak mengubah status gunung.
 */

/** Teruskan ke tab yang terbuka agar lonceng & toast ikut terisi. */
function broadcast(message) {
  return self.clients
    .matchAll({ type: "window", includeUncontrolled: true })
    .then((windows) => {
      for (const client of windows) {
        try {
          client.postMessage(message)
        } catch (error) {
          /* tab lama tanpa kanal pesan: abaikan */
        }
      }
    })
    .catch(() => undefined)
}

self.addEventListener("push", (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch (error) {
    payload = {}
  }

  const title = payload.title || "KALDERA"
  const body = payload.body || "Ada pembaruan peringatan dari KALDERA."
  const tag = payload.tag || "kaldera"
  const url = payload.url || "/peringatan"
  const tone = payload.tone === "danger" ? "danger" : payload.tone === "warning" ? "warning" : "info"
  const meta = payload.meta || null

  event.waitUntil(
    (async () => {
      await broadcast({ type: "kaldera:push", payload: { title, body, tag, url, tone, meta } })
      try {
        await self.registration.showNotification(title, {
          body,
          tag,
          renotify: tone !== "info",
          icon: "/icons/icon-192.png",
          badge: "/favicon-32.png",
          data: { url, tag, meta, tone },
          requireInteraction: tone === "danger",
          silent: tone === "info",
          timestamp: Date.now(),
        })
      } catch (error) {
        /* Izin notifikasi dicabut: tab yang terbuka tetap menerima pesan di atas. */
      }
    })(),
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || "/peringatan", self.location.origin).href

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true })
      for (const client of windows) {
        if (client.url.startsWith(self.location.origin)) {
          await client.focus()
          if ("navigate" in client) {
            try {
              await client.navigate(target)
            } catch (error) {
              /* tab lama tanpa izin navigasi: biarkan fokus saja */
            }
          }
          return
        }
      }
      await self.clients.openWindow(target)
    })(),
  )
})
