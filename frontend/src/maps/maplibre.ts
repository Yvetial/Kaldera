import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url"

/**
 * MapLibre v6 menghitung URL worker relatif terhadap berkas bundle. Setelah
 * Vite menggabungkan pustaka itu, alamat tersebut menunjuk ke berkas yang tidak
 * pernah dipancarkan, sehingga worker gagal dimuat dan peta jatuh ke mode 2D.
 * Berkas worker diimpor lewat `?url` agar ikut dipancarkan, lalu didaftarkan
 * sekali sebelum peta pertama dibuat.
 */
let pending: Promise<typeof import("maplibre-gl")> | null = null

export function loadMapLibre(): Promise<typeof import("maplibre-gl")> {
  if (!pending) {
    pending = import("maplibre-gl").then((mod) => {
      mod.setWorkerUrl(workerUrl)
      return mod
    })
  }
  return pending
}
