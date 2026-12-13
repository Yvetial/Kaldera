import { formatNumber } from "@/lib/format"
import { levelMeta } from "@/lib/status"
import type { SourceVolcano } from "@/types/api"

/** Nilai turunan yang dipakai kartu sumber (tetap, tidak mengubah makna data). */
export function sourceCardValues(volcano: SourceVolcano) {
  const meta = levelMeta(volcano.ga_status, volcano.level_label_from_source)
  const raw = volcano.raw
  return {
    meta,
    raw,
    levelText: volcano.ga_status ? `Level ${meta.short} · ${meta.description}` : "Level tidak diketahui",
    statusText: volcano.ga_status ? `${meta.description} (Level ${meta.short})` : "tidak diketahui",
    elevation: typeof raw.ga_elev_gapi === "number" ? formatNumber(raw.ga_elev_gapi) : "-",
    lat: typeof raw.ga_lat_gapi === "number" ? raw.ga_lat_gapi.toFixed(3).replace(".", ",") : "-",
    lon: typeof raw.ga_lon_gapi === "number" ? raw.ga_lon_gapi.toFixed(3).replace(".", ",") : "-",
    province: raw.ga_prov_gapi ?? "provinsi tidak tersedia",
  }
}
