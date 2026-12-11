import type { StyleSpecification } from "maplibre-gl"

/** Gaya peta vektor dari OpenFreeMap (OpenMapTiles, © OpenStreetMap contributors).
 *  Warna disetel ulang ke palet KALDERA: kanvas navy gelap untuk beranda,
 *  topografi terang untuk peta jalur. Tidak ada layer status buatan.
 */
const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf"
const SPRITE = "https://tiles.openfreemap.org/sprites/ofm_f384/ofm"
const TILES = "https://tiles.openfreemap.org/planet"
const HILLSHADE_TILES = "https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png"

const attribution =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors · Tiles OpenFreeMap'

function baseSources(): StyleSpecification["sources"] {
  return {
    openmaptiles: { type: "vector", url: TILES, attribution },
  }
}

export function overviewStyle(dark: boolean): StyleSpecification {
  const palette = dark
    ? {
        background: "#20302a",
        water: "#07131d",
        land: "#20302a",
        wood: "#263a30",
        park: "#2a4034",
        contour: "#33505a",
        building: "#0e1a21",
        road: "#26383f",
        roadMajor: "#33474e",
        boundary: "#4d6773",
        label: "#a8bcc5",
        labelHalo: "#0a141c",
      }
    : {
        background: "#eef0ec",
        water: "#d3dedd",
        land: "#eef0ec",
        wood: "#dfe6d9",
        park: "#e2e9dc",
        contour: "#c6c9bd",
        building: "#e6e3d9",
        road: "#fbfbf9",
        roadMajor: "#f6f4ed",
        boundary: "#a9aea1",
        label: "#4c5a5f",
        labelHalo: "#f3f4f0",
      }

  return {
    version: 8,
    name: "KALDERA Overview",
    glyphs: GLYPHS,
    sprite: SPRITE,
    sources: {
      ...baseSources(),
      hillshade: {
        type: "raster",
        tiles: [HILLSHADE_TILES],
        tileSize: 256,
        maxzoom: 6,
        attribution,
      },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": palette.background } },
      {
        id: "hillshade",
        type: "raster",
        source: "hillshade",
        paint: {
          "raster-opacity": dark ? 0.42 : 0.25,
          "raster-saturation": dark ? -0.35 : -0.4,
          "raster-contrast": dark ? 0.15 : 0,
        },
      },
      {
        id: "landcover",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        paint: { "fill-color": palette.wood, "fill-opacity": 0.7 },
      },
      {
        id: "park",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "park",
        paint: { "fill-color": palette.park, "fill-opacity": 0.6 },
      },
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: { "fill-color": palette.water },
      },
      {
        id: "boundary",
        type: "line",
        source: "openmaptiles",
        "source-layer": "boundary",
        filter: ["<=", ["get", "admin_level"], 4],
        paint: {
          "line-color": palette.boundary,
          "line-width": 0.8,
          "line-dasharray": [3, 2],
          "line-opacity": 0.55,
        },
      },
      {
        id: "roads-minor",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["minor", "service", "track", "path"]]],
        minzoom: 7,
        paint: {
          "line-color": palette.road,
          "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.4, 13, 2.2],
          "line-opacity": 0.65,
        },
      },
      {
        id: "roads-major",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        filter: ["in", ["get", "class"], ["literal", ["primary", "secondary", "tertiary", "trunk", "motorway"]]],
        paint: {
          "line-color": palette.roadMajor,
          "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.6, 10, 2.4],
          "line-opacity": 0.8,
        },
      },
      {
        id: "place-labels",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        filter: ["in", ["get", "class"], ["literal", ["country", "state", "province"]]],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 3, 10, 7, 13],
          "text-transform": "uppercase",
          "text-letter-spacing": 0.12,
        },
        paint: { "text-color": palette.label, "text-halo-color": palette.labelHalo, "text-halo-width": 1.4, "text-opacity": 0.75 },
      },
    ],
  }
}

export function trailStyle(dark: boolean): StyleSpecification {
  const palette = dark
    ? {
        background: "#0d171e",
        water: "#0a1a22",
        wood: "#132420",
        contour: "#2d444d",
        road: "#26363d",
        label: "#9fb3bc",
        labelHalo: "#0d171e",
      }
    : {
        background: "#f4f3ee",
        water: "#cfdedd",
        wood: "#e2e9db",
        contour: "#c9c8b8",
        road: "#ffffff",
        label: "#4a575c",
        labelHalo: "#f6f5f0",
      }

  return {
    version: 8,
    name: "KALDERA Trail",
    glyphs: GLYPHS,
    sprite: SPRITE,
    sources: {
      ...baseSources(),
      hillshade: {
        type: "raster",
        tiles: [HILLSHADE_TILES],
        tileSize: 256,
        maxzoom: 6,
        attribution,
      },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": palette.background } },
      {
        id: "hillshade",
        type: "raster",
        source: "hillshade",
        paint: { "raster-opacity": dark ? 0.3 : 0.35, "raster-saturation": -0.5 },
      },
      {
        id: "landcover",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "landcover",
        paint: { "fill-color": palette.wood, "fill-opacity": 0.75 },
      },
      {
        id: "water",
        type: "fill",
        source: "openmaptiles",
        "source-layer": "water",
        paint: { "fill-color": palette.water },
      },
      {
        id: "roads",
        type: "line",
        source: "openmaptiles",
        "source-layer": "transportation",
        paint: {
          "line-color": palette.road,
          "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.5, 14, 2.4],
          "line-opacity": 0.7,
        },
      },
      {
        id: "place-labels",
        type: "symbol",
        source: "openmaptiles",
        "source-layer": "place",
        filter: ["in", ["get", "class"], ["literal", ["country", "state", "province", "town", "village"]]],
        layout: {
          "text-field": ["get", "name"],
          "text-font": ["Noto Sans Regular"],
          "text-size": ["interpolate", ["linear"], ["zoom"], 5, 10, 12, 13],
        },
        paint: { "text-color": palette.label, "text-halo-color": palette.labelHalo, "text-halo-width": 1.4 },
      },
    ],
  }
}

/** Sumber terrain 3D. Hanya dimuat oleh halaman detail gunung. */
export const TERRAIN_SOURCE = {
  type: "raster-dem" as const,
  tiles: ["https://demotiles.maplibre.org/terrain-tiles/{z}/{x}/{y}.png"],
  tileSize: 256,
  encoding: "terrarium" as const,
  maxzoom: 12,
  attribution: "Terrain: MapLibre demo tiles (SRTM/JAXA)",
}
