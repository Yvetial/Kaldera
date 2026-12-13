import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url"

/**
 * MapLibre v6 menghitung URL worker relatif terhadap berkas bundle. Setelah
 * Vite menggabungkan pustaka itu, alamat tersebut menunjuk ke berkas yang tidak
 * pernah dipancarkan, sehingga worker gagal dimuat dan peta jatuh ke mode 2D.
 * Berkas worker diimpor lewat `?url` agar ikut dipancarkan, lalu didaftarkan
 * sekali sebelum peta pertama dibuat.
 *
 * Worker juga dimuat ulang sebagai Blob `text/javascript`. Alasannya: MapLibre
 * membuatnya sebagai *module worker*, dan peramban menolak module worker yang
 * disajikan dengan MIME bukan JavaScript. Nginx bawaan tidak mengenal `.mjs`
 * sehingga mengirim `application/octet-stream` → "Worker failed to load" dan
 * peta (serta hover penanda) mati. Blob membuat aplikasi tidak bergantung pada
 * konfigurasi MIME server.
 */
let pending: Promise<typeof import("maplibre-gl")> | null = null
let workerBlobUrl: string | null = null

async function resolveWorkerUrl(): Promise<string> {
  if (workerBlobUrl) return workerBlobUrl
  try {
    const response = await fetch(workerUrl)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const source = await response.text()
    workerBlobUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }))
    return workerBlobUrl
  } catch {
    // Jaringan memblokir fetch: biarkan MapLibre memakai URL aslinya.
    return workerUrl
  }
}

export function loadMapLibre(): Promise<typeof import("maplibre-gl")> {
  if (!pending) {
    pending = Promise.all([import("maplibre-gl"), resolveWorkerUrl()]).then(([mod, url]) => {
      mod.setWorkerUrl(url)
      return mod
    })
  }
  return pending
}
