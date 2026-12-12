/** Kontrak data frontend untuk API KALDERA.
 *  Bentuk mengikuti respons backend, bukan tipe ideal Frontplan §6.
 *  Semua waktu ISO-8601 UTC kecuali ditandai.
 */

export type SourceMeta = {
  source: string
  source_time: string | null
  fetched_at: string
  stale: boolean
  disclaimer?: string
}

export type FetchMeta = {
  fetched_at: string | null
  stale: boolean
}

export type VolcanoSummary = {
  code: string
  name: string
  province: string | null
  regency: string | null
  latitude: number
  longitude: number
  elevation_m: number | null
  smithsonian_id: number | null
  level: number
  level_label: string
  level_since: string | null
  fetch: FetchMeta
  trail_count?: number
}

export type LatestVar = {
  noticenumber: string
  tanggal: string | null
  recommendation: string | null
  visual?: Record<string, unknown> | null
  seismicity?: Record<string, unknown> | null
  source?: string
  source_time?: string | null
  fetched_at?: string | null
  stale?: boolean
  disclaimer?: string
}

export type LatestVen = {
  uuid: string
  local_datetime: string
  time_zone: string
  level_label: string
  recommendation: string | null
  description: string | null
  source?: string
  source_time?: string | null
  fetched_at?: string | null
  stale?: boolean
  disclaimer?: string
}

export type LatestVona = {
  noticenumber: string
  color_code: string
  issued_utc: string
  description: string | null
  source: string
  source_url?: string
  source_time?: string | null
  fetched_at: string
  stale: boolean
  disclaimer: string
}

export type PressItem = {
  id: string
  title: string
  occurred_at: string | null
  data?: Record<string, unknown>
  fetched_at?: string
}

export type VolcanoDetail = VolcanoSummary & {
  latest_var: LatestVar | null
  latest_ven: LatestVen | null
  latest_vona: LatestVona | null
  latest_press: PressItem | null
}

export type TrailSummary = {
  id: number
  name: string
  mountain: string
  magma_code: string
  /** [lat, lon] atau [lat, lon, elevasi_m] bila katalog jalur punya profil DEM. */
  geometry: number[][]
  distance_km: number | null
  ascent_m: number | null
  data_source: string
  verified_at: string | null
  closed_by_manager: boolean
  closed_reason: string | null
  closed_at: string | null
}

export type ExposurePoint = {
  index: number
  lat: number
  lon: number
  krb_level: number
  ground_movement_zone: string | null
}

export type Poi = {
  kind: string
  name: string
  lat: number
  lon: number
  validation_status: string
  source: string
}

export type TrailDetail = TrailSummary & {
  exposure_points: ExposurePoint[]
  pois: Poi[]
  exposure: ExposureSummary | null
  exposure_computed_at: string | null
}

export type ExposureSummary = {
  total_length_km: number
  percent_by_krb: Record<string, number | undefined>
  max_krb_level: number
  ground_movement_zones: string[]
  distance_to_crater_m: number | null
  point_count: number
}

export type WeatherHour = {
  time: string
  class?: string | null
  severity?: number | null
  reasons?: string[]
  variables?: {
    rain_mm?: number | null
    rain_probability?: number | null
    wind_gust_kmh?: number | null
    summit_temp_c?: number | null
    visibility_m?: number | null
    thunderstorm?: number | null
  }
  temp_c?: number | null
  rain_mm?: number | null
  rain_probability?: number | null
  wind_speed_kmh?: number | null
  wind_gust_kmh?: number | null
  cloud_cover_pct?: number | null
  visibility_m?: number | null
  weather_code?: number | null
}

export type WeatherPoint = {
  position: "basecamp" | "midpoint" | "summit" | "tengah" | "puncak" | string
  label?: string
  elevation_m?: number | null
  class: string | null
  severity?: number | null
  source: string | null
  fetched_at?: string | null
  stale?: boolean
  hourly: WeatherHour[]
}

export type WeatherPayload = {
  class: string | null
  severity?: number | null
  points: WeatherPoint[]
  sources: {
    name: string
    attribution: string | null
    attribution_url?: string | null
    fetched_at: string | null
    stale: boolean
    last_error?: string | null
    error?: string | null
  }[]
  errors?: string[]
  window_hours?: number
  rules_version?: string | null
  thresholds_note?: string | null
  disclaimer?: string
}

export type Gate = {
  level: number
  level_label: string
  source: string
  source_time: string | null
  fetched_at: string | null
  stale: boolean
  disclaimer: string
  weather_class: string | null
  combined_class: string | null
  weather_applied: boolean
  requires_ack: boolean
  status: "closed" | "open_requires_ack" | "open" | "not_evaluable" | "not_evaluated"
  summary: string
}

export type Conditions = {
  trail: TrailSummary
  start: string
  window_hours: number
  gate: Gate
  weather: WeatherPayload | null
  weather_error: string | null
  weather_enabled: boolean
  source: string
  source_url: string
  source_time: string | null
  fetched_at: string
  stale: boolean
  disclaimer: string
}

export type AlertItem = {
  identifier: string
  kind: "ven" | "vona"
  title: string
  summary: string
  sent: string | null
  expires: string | null
  link: string | null
  fetched_at: string
  stale: boolean
  expired: boolean
}

export type CapAlert = {
  identifier: string
  sender: string
  sent: string
  sent_at: string
  status: string
  msgType: string
  scope: string
  language: string
  event: string
  severity: string
  certainty: string
  effective: string | null
  expires: string | null
  expires_at: string | null
  headline: string
  description: string
  instruction: string | null
  web: string | null
  parameters: Record<string, unknown>
  areas: unknown[]
}

export type AlertDetail = AlertItem & { cap: CapAlert | null }

export type PlanContact = {
  name: string
  email: string | null
  phone: string | null
}

export type Plan = {
  token: string
  hiker_name: string
  contact_name: string | null
  has_contact_email: boolean
  has_contact_phone: boolean
  trail: { id: number; name: string; magma_code?: string | null } | null
  start_at: string
  expected_down_at: string
  tolerance_minutes: number
  deadline: string
  status: "active" | "closed" | "overdue" | string
  last_known: { lat: number | null; lon: number | null; at: string | null }
  created_at: string
  closed_at: string | null
  plan_url?: string
  note?: string
  checkins?: Checkin[]
  sos?: SosEvent[]
}

export type Checkin = {
  client_event_id: string
  kind: string
  checked_at: string
  lat: number | null
  lon: number | null
}

export type SosEvent = {
  id: number
  client_event_id?: string
  lat: number | null
  lon: number | null
  client_time: string
  received_at: string
  status: string
}

export type SosReceipt = {
  data: SosEvent
  status_label: string
}

export type ManagerUser = {
  email: string
  role: string
  volcano_codes: string[]
}

export type ManagerOverview = {
  counts: {
    volcanoes: number
    volcanoes_stale: number
    active_plans: number
    overdue_plans: number
    sos_open: number
    alerts: number
  }
  plans: ManagerPlan[]
  stale_volcano_codes: string[]
  manager: ManagerUser
  server_time: string
}

export type ManagerPlan = {
  id: number
  token: string
  hiker_name: string
  contact: PlanContact
  trail: { id: number; name: string; magma_code?: string | null } | null
  start_at: string
  expected_down_at: string
  deadline: string
  status: string
  last_known: { lat: number | null; lon: number | null; at: string | null }
  overdue_notified_at: string | null
}

export type ManagerSos = {
  id: number
  plan_id: number | null
  hiker_name: string | null
  trail: string | null
  lat: number | null
  lon: number | null
  client_time: string
  received_at: string
  status: string
}

export type OfficialMagma = {
  available: boolean
  source: string
  attribution?: string
  code?: string
  name?: string
  level?: number
  level_label?: string
  level_since?: string | null
  fetched_at?: string | null
  note?: string
}

export type SummitAnalysis = {
  trail_id: null
  checkpoint_name: string
  elevation_m: number
  source: string
  attribution: string
  attribution_url: string
  cached: boolean
  stale: boolean
  hourly: {
    time: string | null
    temp_c: number | null
    wind_kmh: number | null
    rain_mm: number | null
    humidity_pct: number | null
  }[]
  segment_hypothermia_risk: HypothermiaRisk[]
  model_available: boolean
}

export type OfflineBundle = {
  mountain: { id: number; name: string; magma_code: string; package_version: string }
  official_magma: OfficialMagma
  supporting_weather: {
    source: string
    attribution: string
    attribution_url: string
    hours: number
    hourly: WeatherHour[]
    points: {
      trail_id: number | null
      checkpoint_name: string
      elevation_m: number
      source: string
      attribution: string
      attribution_url: string
      cached: boolean
      stale: boolean
      hourly: WeatherHour[]
    }[]
    hypothermia_model: {
      algorithm: string
      version: string | null
      available: boolean
      macro_f1_test: number | null
      error: string | null
    }
    hypothermia_disclaimer: string
    errors: { trail: string; error: string }[]
  }
  trails: {
    id: number
    name: string
    distance_km: number | null
    ascent_m: number | null
    segment_hypothermia_risk: HypothermiaRisk[]
    hypothermia_model: string
    model_available: boolean
    error: string | null
    disclaimer: string
  }[]
  summit_analysis: SummitAnalysis | null
  analysis_disclaimer: string
  generated_at?: string
  schema_version?: string
  hours?: number
}

export type HypothermiaRisk = {
  checkpoint_name: string
  forecast_time: string
  hypothermia_risk_code: number
  hypothermia_risk_label: string
  confidence: number
  effective_wind_chill_c: number
  primary_factors: string[]
  weather_source: string
  disclaimer: string
}

export type OfflinePackage = {
  mountain: string
  magma_code: string
  version: string
  available: boolean
  manifest_url: string
}

/** Nilai mentah MAGMA yang dipakai halaman sumber (bukan seluruh respons API). */
export type SourceRaw = {
  ga_code?: string
  ga_nama_gapi?: string
  ga_kab_gapi?: string
  ga_koter_gapi?: string
  ga_prov_gapi?: string
  ga_elev_gapi?: number | null
  ga_lat_gapi?: number | null
  ga_lon_gapi?: number | null
  ga_status?: number | null
  has_vona?: boolean
  since?: { date?: string } | null
}

export type SourceVolcano = {
  code: string
  name: string
  ga_status: number | null
  level_label_from_source: string | null
  level_since: string | null
  fetched_at: string
  raw: SourceRaw
}

export type SourceVarRow = {
  noticenumber?: string
  tanggal?: string
  level?: number
  url?: string
  recommendation_raw?: string
}

export type SourcePayload = {
  volcanoes: SourceVolcano[]
  var?: Record<string, SourceVarRow[]>
  ven?: Record<string, unknown[]>
  vona?: Record<string, unknown[]>
  fetched_at?: string | null
}

export type AnalysisRisk = {
  code: number | null
  label: string | null
  wind_chill_c: number | null
  confidence: number | null
  forecast_time: string | null
  checkpoint: string | null
  factors: string[]
  model_available: boolean
  disclaimer: string
}

export type AnalysisPoint = {
  label: string
  latitude: number
  longitude: number
  elevation_m: number
  is_summit: boolean
  hours: {
    time: string | null
    temperature_c: number | null
    wind_speed_kmh: number | null
    rain_mm: number | null
    cloud_cover_pct: number | null
  }[]
  source: string
  attribution: string
  attribution_url: string
  fetched_at: string
  stale: boolean
  error: string | null
}

export type VolcanoAnalysis = {
  code: string
  name: string
  province: string | null
  elevation_m: number | null
  level: number
  level_label: string
  level_since: string | null
  hours: number
  gate: Gate
  weather: {
    class: string | null
    severity: number | null
    rules_version: string | null
    thresholds_note: string | null
    now: {
      temperature_c: number | null
      wind_speed_kmh: number | null
      rain_mm: number | null
      cloud_cover_pct: number | null
      time: string | null
    } | null
    points: AnalysisPoint[]
    error: string | null
    enabled: boolean
  }
  kaldera: AnalysisRisk
  busy?: boolean
  trail: {
    id: number
    name: string
    distance_km: number | null
    ascent_m: number | null
    data_source: string
  } | null
  trail_count: number | null
  magma: {
    latest_var: { noticenumber: string; tanggal: string | null; stale: boolean } | null
    latest_ven: { local_datetime: string | null; level_label: string | null; stale: boolean } | null
    latest_vona: { color_code: string | null; issued_utc: string | null; stale: boolean } | null
    nearby: {
      earthquakes: number
      ground_movements: number
      nearest_km: number | null
      window_days: number
    }
  }
  source: string
  source_time: string | null
  fetched_at: string | null
  stale: boolean
  disclaimer: string
  analysis_source?: {
    weather: string
    attribution: string
    attribution_url: string
  }
}

export type HazardFeature = {
  type: "Feature"
  geometry: { type: "Point"; coordinates: [number, number] }
  properties: {
    layer: "quake" | "ground" | "volcano"
    id?: string
    title?: string
    magnitude?: number | null
    depth_km?: number | null
    place?: string | null
    tsunami_potential?: boolean | null
    occurred_at?: string | null
    fetched_at?: string | null
    code?: string
    name?: string
    province?: string | null
    elevation_m?: number | null
    level?: number
    level_label?: string
    level_since?: string | null
    vona_color_code?: string | null
    vona_issued_at?: string | null
    ven_level_label?: string | null
    ven_local_datetime?: string | null
    regency?: string | null
  }
}

export type HazardFeatureCollection = {
  type: "FeatureCollection"
  features: HazardFeature[]
}

/** Akun pendaki: hanya menyimpan riwayat perjalanan milik sendiri. */
export type HikerAccount = {
  id: number
  email: string
  display_name: string | null
  created_at: string | null
}

export type AccountSession = {
  token: string
  expires_in: number
  account: HikerAccount
}

export type HikeTrackPoint = {
  lat: number
  lon: number
  /** Epoch milidetik dari perangkat. */
  at: number | null
}

export type HikeRecord = {
  id: number
  client_record_id: string
  plan_token: string | null
  trail_id: number | null
  mountain_name: string | null
  trail_name: string | null
  started_at: string | null
  ended_at: string | null
  track: HikeTrackPoint[]
  stats: Record<string, number>
  created_at: string | null
  updated_at: string | null
}

export type HikeRecordInput = {
  client_record_id: string
  plan_token?: string | null
  trail_id?: number | null
  mountain_name?: string | null
  trail_name?: string | null
  started_at?: string | null
  ended_at?: string | null
  track?: HikeTrackPoint[]
  stats?: Record<string, number>
}
