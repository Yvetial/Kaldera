import type { Map as MapLibreMap } from "maplibre-gl"

/** Window dengan pegangan peta untuk alat uji; hanya diisi saat mode dev. */
type DevWindow = Window & {
  __kalderaMap?: MapLibreMap
  __kaldera3D?: MapLibreMap
  __kalderaTrail?: MapLibreMap
}

const target = window as DevWindow

/**
 * Simpan pegangan instance peta agar skrip verifikasi bisa memeriksa layer.
 * Dipakai `overview-map` (peta beranda) dan `mountain-overview-3d`.
 */
export function exposeDevMap(
  which: "map" | "three" | "trail",
  map: MapLibreMap | null,
): void {
  if (!import.meta.env.DEV) return
  if (which === "map") target.__kalderaMap = map ?? undefined
  else if (which === "three") target.__kaldera3D = map ?? undefined
  else target.__kalderaTrail = map ?? undefined
}
