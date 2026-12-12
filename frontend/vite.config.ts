import { readFileSync } from "node:fs"
import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { VitePWA } from "vite-plugin-pwa"

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version?: string }

export default defineConfig({
  define: {
    __KALDERA_VERSION__: JSON.stringify(pkg.version ?? "0.0.0"),
    __KALDERA_BUILD__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "favicon-32.png", "icons/apple-touch-icon.png", "brand/kaldera-mark.png"],
      manifest: {
        name: "KALDERA — Status Gunung & Rencana Pendakian",
        short_name: "KALDERA",
        description:
          "PWA status gunung api, peringatan, rencana pendakian, dan paket offline. Bukan kanal peringatan resmi PVMBG.",
        lang: "id",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#181a1f",
        theme_color: "#181a1f",
        orientation: "portrait-primary",
        categories: ["travel", "navigation", "utilities"],
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        // Handler `push`/`notificationclick` hidup di berkas terpisah.
        importScripts: ["/push-sw.js"],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/api/") &&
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
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "kaldera-map-tiles",
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "kaldera-terrain",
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
  server: {
    host: "0.0.0.0",
    port: 5173,
    allowedHosts: [
    "a3e4-157-85-211-97.ngrok-free.app",
    ],
    proxy: {
      "/api": {
        target: process.env.VITE_API_TARGET ?? "http://127.0.0.1:5000",
        changeOrigin: false,
      },
    },
  },
})
