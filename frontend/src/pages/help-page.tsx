import { Link } from "react-router-dom"
import { AlertTriangle, Compass, Database, HardDriveDownload, MapPin, ShieldAlert } from "lucide-react"

const SECTIONS = [
  {
    icon: ShieldAlert,
    title: "KALDERA bukan kanal peringatan resmi",
    body: "Status, rekomendasi, dan warna VONA berasal dari MAGMA Indonesia/PVMBG. KALDERA menampilkan data itu tanpa mengubah level. Untuk keputusan berangkat, ikuti arahan PVMBG, pengelola jalur, dan otoritas setempat.",
  },
  {
    icon: Database,
    title: "Status resmi dan analisis dipisah",
    body: "Panel status resmi memuat level MAGMA, tanggal berlaku, VAR, VEN, VONA, dan rekomendasi apa adanya. Analisis KALDERA (cuaca, paparan KRB, profil jalur) selalu diberi label sumber dan tidak digabung menjadi skor.",
  },
  {
    icon: AlertTriangle,
    title: "Data kedaluwarsa ditandai",
    body: "Setiap data punya waktu ambil dan ambang kesegaran. Jika snapshot melewati ambang, KALDERA menampilkan banner dan tidak menyebutnya data terkini. Muat ulang atau periksa sumber sebelum memakai data lama.",
  },
  {
    icon: MapPin,
    title: "Posisi bukan pelacakan real-time",
    body: "Posisi terakhir berasal dari check-in atau SOS yang dikirim perangkat. Waktu penerimaan selalu ditampilkan. KALDERA tidak melacak latar belakang dan tidak menjamin pengiriman saat sinyal hilang.",
  },
  {
    icon: HardDriveDownload,
    title: "Offline punya batas",
    body: "Paket menyimpan status terakhir, geometri jalur, dan snapshot cuaca. Tile topografi belum tentu tersedia; pemeriksaan kesiapan menampilkan item yang gagal secara jujur. Peta sketsa bukan pengganti peta topografi resmi.",
  },
  {
    icon: Compass,
    title: "Bukan izin berangkat",
    body: "Checklist, estimasi waktu, dan perbandingan jalur adalah alat bantu. Tidak ada label “aman”, “siap berangkat”, atau jaminan kondisi. Cuaca dapat berubah lebih cepat daripada pembaruan cache.",
  },
]

export function HelpPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-3 pb-10 pt-4 sm:px-4">
      <header className="border-b border-border pb-4">
        <p className="font-mono text-[0.625rem] tracking-[0.16em] text-muted-foreground">BANTUAN DAN BATASAN</p>
        <h1 className="mt-1 text-2xl font-semibold">Cara membaca data KALDERA</h1>
        <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
          KALDERA merangkum status gunung, jalur, cuaca, dan rencana pendakian. Semua data kebencanaan berasal dari sumber
          yang disebut di setiap panel. Aplikasi ini tidak menggantikan pengumuman resmi.
        </p>
      </header>

      <div className="mt-4 space-y-3">
        {SECTIONS.map((section) => {
          const Icon = section.icon
          return (
            <section key={section.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-lg border border-border bg-card p-4">
              <span className="mt-0.5 flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground" aria-hidden="true">
                <Icon className="size-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">{section.title}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{section.body}</p>
              </div>
            </section>
          )
        })}
      </div>

      <section className="mt-4 rounded-lg border border-border bg-card p-4" aria-labelledby="terms-title">
        <h2 id="terms-title" className="text-sm font-semibold">Istilah yang dipakai</h2>
        <dl className="mt-2 space-y-2 text-sm">
          <div>
            <dt className="font-medium">Level resmi</dt>
            <dd className="text-muted-foreground">Level I–IV dari MAGMA/PVMBG, ditampilkan apa adanya.</dd>
          </div>
          <div>
            <dt className="font-medium">Analisis KALDERA</dt>
            <dd className="text-muted-foreground">Klasifikasi cuaca, paparan KRB, profil jalur, dan indikator hipotermia. Bukan penilaian resmi.</dd>
          </div>
          <div>
            <dt className="font-medium">Snapshot</dt>
            <dd className="text-muted-foreground">Salinan data pada waktu tertentu; umurnya selalu ditampilkan.</dd>
          </div>
          <div>
            <dt className="font-medium">Posisi terakhir diketahui</dt>
            <dd className="text-muted-foreground">Koordinat dari peristiwa terakhir yang diterima server, bukan posisi langsung.</dd>
          </div>
        </dl>
      </section>

      <section className="mt-4 rounded-lg border border-border bg-card p-4" aria-labelledby="links-title">
        <h2 id="links-title" className="text-sm font-semibold">Sumber dan tindakan</h2>
        <ul className="mt-2 space-y-1.5 text-sm">
          <li>
            <a href="https://vsi.esdm.go.id/data" target="_blank" rel="noreferrer" className="text-primary-ink underline decoration-dotted underline-offset-2">
              MAGMA Indonesia (PVMBG)
            </a>{" "}
            — status resmi dan laporan.
          </li>
          <li>
            <a href="https://www.bmkg.go.id/" target="_blank" rel="noreferrer" className="text-primary-ink underline decoration-dotted underline-offset-2">
              BMKG
            </a>{" "}
            — prakiraan cuaca, atribusi “Sumber: BMKG”.
          </li>
          <li>
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="text-primary-ink underline decoration-dotted underline-offset-2">
              Open-Meteo
            </a>{" "}
            — “Weather data by Open-Meteo.com”, CC-BY 4.0.
          </li>
          <li>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="text-primary-ink underline decoration-dotted underline-offset-2">
              OpenStreetMap
            </a>{" "}
            — data peta, © kontributor OSM.
          </li>
        </ul>
        <p className="mt-2 text-[0.6875rem] text-muted-foreground">
          Butuh menguji data? Buka <Link to="/sumber" className="underline decoration-dotted underline-offset-2">halaman sumber</Link> untuk membandingkan nilai mentah dengan representasi KALDERA.
        </p>
      </section>

      <p className="mt-4 text-[0.6875rem] leading-relaxed text-muted-foreground">
        Aplikasi ini tidak memuat logo PVMBG, Badan Geologi, atau ESDM dan tidak menyiratkan afiliasi resmi. Jika menemukan
        perbedaan data, nilai sumber MAGMA yang berlaku.
      </p>
    </div>
  )
}
