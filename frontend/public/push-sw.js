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
      const sameOrigin = windows.filter((client) => client.url.startsWith(self.location.origin))
      // Dahulukan tab yang sudah menampilkan tujuan notifikasi.
      const match = sameOrigin.find((client) => client.url.startsWith(target)) ?? sameOrigin[0]
      if (match) {
        try {
          await match.focus()
        } catch (error) {
          /* fokus bisa ditolak (mis. jendela lain aktif); tetap coba navigasi */
        }
        if ("navigate" in match) {
          try {
            await match.navigate(target)
          } catch (error) {
            /* tab lama tanpa izin navigasi: biarkan fokus saja */
          }
        }
        return
      }
      await self.clients.openWindow(target)
    })(),
  )
})

/** Kunci VAPID berbentuk base64url; subscribe butuh byte mentah. */
function vapidKeyBytes(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")
  const raw = atob(padded)
  const bytes = new Uint8Array(raw.length)
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index)
  return bytes
}

/* Peramban dapat merotasi endpoint langganan (update profil, pemulihan).
 * Tanpa handler ini, server memegang endpoint mati dan push berhenti diam-diam. */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const response = await fetch("/api/push/config", { cache: "no-store" })
        const config = await response.json()
        const key = config?.data?.public_key
        if (!key) return
        const sub =
          event.newSubscription ||
          (await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: vapidKeyBytes(key),
          }))
        const payload = sub.toJSON()
        if (!payload.endpoint || !payload.keys) return
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: payload.endpoint, keys: payload.keys }),
        })
        const oldEndpoint = event.oldSubscription?.endpoint
        if (oldEndpoint && oldEndpoint !== payload.endpoint) {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: oldEndpoint }),
          }).catch(() => undefined)
        }
        await broadcast({ type: "kaldera:push", payload: { title: "Notifikasi diperbarui", body: "Langganan peringatan KALDERA diperbarui di perangkat ini.", tag: "kaldera-subscription", url: "/peringatan", tone: "info", meta: null } })
      } catch (error) {
        /* offline atau izin dicabut: langganan diperbaiki saat aplikasi dibuka */
      }
    })(),
  )
})
