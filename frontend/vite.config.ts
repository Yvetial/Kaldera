import { readFileSync } from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { VitePWA } from "vite-plugin-pwa"

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version?: string }

/**
 * Alamat publik situs (mis. https://kaldera.id) untuk URL absolut di kepala
 * dokumen. Tanpa ini, `og:image` tetap relatif dan sebagian perayap sosial
 * tidak menampilkannya.
 */
const SITE_ORIGIN = (process.env.VITE_SITE_ORIGIN ?? "").replace(/\/+$/, "")

function siteOriginPlugin() {
  return {
    name: "kaldera-site-origin",
    transformIndexHtml(html: string) {
      if (SITE_ORIGIN) return html.replaceAll("{{ORIGIN}}", SITE_ORIGIN)
      // Tanpa alamat publik, URL absolut tidak bisa dibentuk: buang tag yang
      // mensyaratkannya daripada meninggalkan placeholder di keluaran.
      return html
        .replace(' content="{{ORIGIN}}/og-image.png"', ' content="/og-image.png"')
        .split("\n")
        .filter((line) => !line.includes("{{ORIGIN}}"))
        .join("\n")
    },
  }
}

export default defineConfig({
  define: {
    __KALDERA_VERSION__: JSON.stringify(pkg.version ?? "0.0.0"),
    __KALDERA_BUILD__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    siteOriginPlugin(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "favicon-32.png", "icons/apple-touch-icon.png", "brand/kaldera-mark.png"],
      manifest: {
        name: "KALDERA · Status Gunung & Rencana Pendakian",
        short_name: "KALDERA",
        description:
          "Status gunung api, peringatan, rencana pendakian, dan paket offline. Bukan kanal peringatan resmi PVMBG.",
        lang: "id",
        id: "/",
        start_url: "/",
        scope: "/",
        display: "standalone",
        display_override: ["standalone", "minimal-ui"],
        prefer_related_applications: false,
        shortcuts: [
          { name: "Paket offline", short_name: "Offline", url: "/paket-offline" },
          { name: "Peringatan", short_name: "Peringatan", url: "/peringatan" },
        ],
        screenshots: [
          {
            src: "/screenshots/beranda-sempit.png",
            sizes: "390x844",
            type: "image/png",
            form_factor: "narrow",
            label: "Status gunung dan peta jalur di ponsel",
          },
          {
            src: "/screenshots/beranda-lebar.png",
            sizes: "1280x800",
            type: "image/png",
            form_factor: "wide",
            label: "Peta status gunung di layar lebar",
          },
        ],
        background_color: "#111318",
        theme_color: "#111318",
        orientation: "portrait-primary",
        categories: ["travel", "navigation", "utilities"],
        dir: "ltr",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,mjs,css,html,svg,png,webp,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        // Foto gunung diunduh sesuai kebutuhan lalu disimpan di cache runtime.
        globIgnores: ["**/volcanoes/**", "**/screenshots/**", "og-image.png"],
        // Handler `push`/`notificationclick` hidup di berkas terpisah.
        importScripts: ["/push-sw.js"],
        runtimeCaching: [
          {
            // Tile relief ikut aturan terrain di bawah, bukan cache API.
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/api/") &&
              !url.pathname.startsWith("/api/terrain/") &&
              // Koordinat pengguna dan status kesehatan tidak boleh tersimpan
              // di cache perangkat.
              !url.pathname.startsWith("/api/geo") &&
              url.pathname !== "/api/health" &&
              !/^\/api\/(plans|manager|sos|auth|push|account)/.test(url.pathname),
            handler: "NetworkFirst",
            options: {
              cacheName: "kaldera-api",
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/api/terrain/demnas/"),
            handler: "CacheFirst",
            options: {
              cacheName: "kaldera-terrain-demnas",
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "kaldera-map-tiles",
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/volcanoes/"),
            handler: "CacheFirst",
            options: {
              cacheName: "kaldera-photos",
              expiration: { maxEntries: 90, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "kaldera-terrain-s3",
              expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: { "@": path.resolve(import.meta.dirname, "./src") },
  },
  optimizeDeps: {
    // Worker MapLibre harus disajikan apa adanya; pra-bundel Vite memutus URL worker.
    exclude: ["maplibre-gl"],
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
    proxy: {
      "/api": { target: process.env.VITE_API_TARGET ?? "http://127.0.0.1:5000", changeOrigin: false },
    },
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    allowedHosts: [
    '.trycloudflare.com'
    ],
    proxy: {
      "/api": {
        target: process.env.VITE_API_TARGET ?? "http://127.0.0.1:5000",
        changeOrigin: false,
      },
    },
  },
})
