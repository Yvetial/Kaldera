import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./index.css"
import App from "./app/App"

// Setelah deploy, tab yang lama terbuka bisa meminta chunk yang sudah tidak ada.
// Vite memancarkan event ini; muat ulang sekali agar bundel cocok dengan HTML.
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
