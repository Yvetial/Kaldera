import type { Map as MapLibreMap } from "maplibre-gl"
import type { HazardFeature } from "@/types/api"

/**
 * Lapisan MAGMA (gempa, laporan gerakan tanah, dan titik gunung) dipakai bersama
 * oleh peta beranda, peta jalur, dan peta 3D. Definisi layer ada di satu tempat
 * supaya warna dan arti simbolnya konsisten di semua peta.
 */
export const MAGMA_SOURCE = "magma-hazards"

export const MAGMA_LAYER_IDS = ["magma-quake-halo", "magma-quake", "magma-ground", "magma-volcano"]

const QUAKE_HALO = "magma-quake-halo"
const QUAKE = "magma-quake"
const GROUND = "magma-ground"
const VOLCANO = "magma-volcano"

/**
 * Pasang sumber + layer MAGMA pada peta (idempoten).
 *
 * `withVolcano` menambahkan cincin status gunung; peta beranda tidak memakainya
 * karena marker gunungnya sudah digambar sebagai tombol interaktif.
 */
export function installMagmaLayers(map: MapLibreMap, { withVolcano = false } = {}): void {
  if (!map.getSource(MAGMA_SOURCE)) {
    map.addSource(MAGMA_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    })
  }
  if (!map.getLayer(QUAKE_HALO)) {
    map.addLayer({
      id: QUAKE_HALO,
      type: "circle",
      source: MAGMA_SOURCE,
      filter: ["==", ["get", "layer"], "quake"],
      layout: { visibility: "none" },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["coalesce", ["get", "magnitude"], 4], 3, 8, 7, 26],
        "circle-color": "#DC2626",
        "circle-opacity": 0.14,
      },
    })
  }
  if (!map.getLayer(QUAKE)) {
    map.addLayer({
      id: QUAKE,
      type: "circle",
      source: MAGMA_SOURCE,
      filter: ["==", ["get", "layer"], "quake"],
      layout: { visibility: "none" },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["coalesce", ["get", "magnitude"], 4], 2.5, 4, 7, 13],
        "circle-color": [
          "case",
          ["<", ["coalesce", ["get", "depth_km"], 999], 30],
          "#DC2626",
          ["<", ["coalesce", ["get", "depth_km"], 999], 70],
          "#F97316",
          "#EAB308",
        ],
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#0b1017",
        "circle-stroke-opacity": 0.85,
      },
    })
  }
  if (!map.getLayer(GROUND)) {
    map.addLayer({
      id: GROUND,
      type: "circle",
      source: MAGMA_SOURCE,
      filter: ["==", ["get", "layer"], "ground"],
      layout: { visibility: "none" },
      paint: {
        "circle-radius": 4.5,
        "circle-color": "#2D6A4F",
        "circle-stroke-width": 1.5,
        "circle-stroke-color": "#d8f3e5",
        "circle-stroke-opacity": 0.9,
      },
    })
  }
  if (withVolcano && !map.getLayer(VOLCANO)) {
    map.addLayer({
      id: VOLCANO,
      type: "circle",
      source: MAGMA_SOURCE,
      filter: ["==", ["get", "layer"], "volcano"],
      layout: { visibility: "none" },
      paint: {
        "circle-radius": 6,
        "circle-color": "transparent",
        "circle-stroke-width": 2,
        "circle-stroke-color": [
          "match",
          ["get", "level"],
          1,
          "#16a34a",
          2,
          "#eab308",
          3,
          "#f97316",
          4,
          "#dc2626",
          "#94a3b8",
        ],
      },
    })
  }
}

/** Perbarui data + visibilitas tanpa membangun ulang peta. */
export function syncMagmaLayers(
  map: MapLibreMap,
  features: HazardFeature[],
  on: boolean,
): void {
  const source = map.getSource(MAGMA_SOURCE) as { setData?: (data: unknown) => void } | undefined
  if (!source?.setData) return
  source.setData({ type: "FeatureCollection", features: on ? features : [] })
  const visibility = on ? "visible" : "none"
  for (const layer of MAGMA_LAYER_IDS) {
    if (on && layer === VOLCANO && !map.getLayer(layer)) continue
    if (map.getLayer(layer)) map.setLayoutProperty(layer, "visibility", visibility)
  }
}
