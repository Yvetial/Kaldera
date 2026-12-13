import { useMemo, useRef, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import {
  AlertTriangle,
  BookOpenCheck,
  ChevronDown,
  Download,
  HeartPulse,
  Search,
  ShieldCheck,
  Siren,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  BASARNAS_NUMBER,
  EMERGENCY_CONTACTS,
  HYPOTHERMIA_STEPS,
  HYPOTHERMIA_WARNING,
  PRIMARY_EMERGENCY_NUMBER,
} from "@/lib/emergency"
import { listSavedPlans } from "@/lib/plan-store"

type FaqTag = "hipotermia" | "offline" | "magma" | "rencana"

type FaqItem = {
  id: string
  question: string
  answer: string
  tags: FaqTag[]
  /** Langkah berikutnya yang memang ada di aplikasi. */
  cta?: { label: string; to: string }
}

const CHIPS: { tag: FaqTag; label: string }[] = [
  { tag: "hipotermia", label: "Hipotermia" },
  { tag: "offline", label: "Offline" },
  { tag: "magma", label: "MAGMA" },
  { tag: "rencana", label: "Rencana" },
]

/**
 * Pertanyaan umum memuat ulang isi kartu-kartu halaman bantuan sebelumnya tanpa
 * mengubah batasannya: KALDERA bukan kanal resmi, status resmi dipisah dari
 * analisis, dan tidak ada label "aman".
 */
const FAQ: FaqItem[] = [
  {
    id: "alur",
    question: "Bagaimana alur memakai KALDERA dari sebelum berangkat sampai turun?",
    answer:
      "1) Di beranda, pilih gunung di peta atau cari namanya. 2) Baca status resmi di halaman gunung: level, masa berlaku, dan rekomendasi. 3) Periksa jalur, cuaca puncak, dan paparan KRB. 4) Unduh paket offline sebelum sinyal hilang. 5) Susun rencana: gunung, jalur, jadwal, toleransi check-in, kontak tepercaya, dan checklist. 6) Saat mulai mendaki, buka Mode Pendakian dari halaman rencana. 7) Setelah turun, tutup rencana.",
    tags: ["rencana", "offline"],
    cta: { label: "Mulai dari peta gunung", to: "/" },
  },
  {
    id: "resmi",
    question: "Apakah KALDERA kanal peringatan resmi?",
    answer:
      "Bukan. Level, rekomendasi, dan kode VONA berasal dari MAGMA Indonesia (PVMBG) dan ditampilkan tanpa diubah. Untuk keputusan berangkat, ikuti arahan PVMBG, pengelola jalur, dan otoritas setempat.",
    tags: ["magma"],
  },
  {
    id: "pemisahan",
    question: "Di mana saya melihat status resmi dan di mana analisis KALDERA?",
    answer:
      "Panel Status resmi MAGMA memuat level, masa berlaku, rekomendasi, dan laporan VAR, VEN, serta VONA. Analisis KALDERA ada di panel terpisah: cuaca puncak, paparan KRB, profil jalur, dan perkiraan risiko hipotermia. Keduanya tidak digabung menjadi satu skor.",
    tags: ["magma"],
    cta: { label: "Bandingkan di halaman sumber", to: "/sumber" },
  },
  {
    id: "sumber",
    question: "Dari mana data KALDERA berasal?",
    answer:
      "Status gunung dan kegempaan dari MAGMA Indonesia (PVMBG), prakiraan cuaca dari BMKG dan Open-Meteo (CC-BY 4.0), peta dari OpenStreetMap, dan relief 3D dari DEMNAS. Setiap panel menyebut sumber dan waktu datanya.",
    tags: ["magma", "offline"],
  },
  {
    id: "kedaluwarsa",
    question: "Kapan data dianggap kedaluwarsa?",
    answer:
      "Setiap data punya waktu ambil dan batas kesegaran. Bila data lewat batas, muncul spanduk “Data ini bukan data terkini” dengan tombol Muat ulang. Di paket offline, tombol Cek kesiapan menandai status resmi yang sudah lebih dari 48 jam agar bisa diunduh ulang sebelum berangkat.",
    tags: ["magma", "offline"],
    cta: { label: "Buka paket offline", to: "/paket-offline" },
  },
  {
    id: "posisi",
    question: "Bagaimana peringatan posisi bekerja dan apa batasnya?",
    answer:
      "Tekan ikon lonceng dan izinkan lokasi. KALDERA memeriksa tiap 5 menit: gempa magnitudo 4,5 atau lebih dalam 100 km pada 24 jam terakhir, perubahan status gunung, gunung level III–IV dalam 10 km, dan gunung level II dalam 5 km. Pemberitahuan tersimpan di ikon lonceng. Bila notifikasi latar belakang dinyalakan, titik lokasi Anda (dibulatkan ±1 km) dikirim ke server agar peringatan tetap datang saat aplikasi tertutup. Peristiwa yang sama tidak diulang dalam 12 jam. Ini ambang dari KALDERA, bukan radius aman resmi.",
    tags: ["magma", "rencana"],
  },
  {
    id: "offline",
    question: "Apa isi paket offline dan apa yang diperiksa tombol Cek kesiapan?",
    answer:
      "Paket berisi status resmi terakhir, daftar jalur beserta garis jalurnya, data cuaca ±24 jam, dan peta area jalur agar bisa dibuka tanpa sinyal. Tombol Cek kesiapan memeriksa tujuh hal: isi paket, versi paket, usia data status resmi (maksimal 48 jam), peta area jalur, izin penyimpanan, izin lokasi, dan data cuaca. Bila peta tidak lengkap, jalur ditampilkan sebagai sketsa.",
    tags: ["offline"],
    cta: { label: "Buka paket offline", to: "/paket-offline" },
  },
  {
    id: "checkin",
    question: "Bagaimana check-in bekerja dan apa yang terjadi bila saya terlambat?",
    answer:
      "Check-in menyimpan waktu dan titik lokasi terakhir Anda. Batas rencana adalah target turun ditambah toleransi yang Anda pilih (30–180 menit). Bila batas lewat tanpa check-in, server menandai rencana terlambat dan mengirim email ke kontak tepercaya, asalkan Anda mengisi email kontak. Tanpa email, tidak ada pemberitahuan otomatis, jadi gunakan telepon ke nomor darurat.",
    tags: ["rencana"],
    cta: { label: "Buka rencana saya", to: "/rencana" },
  },
  {
    id: "sos",
    question: "Bagaimana tombol SOS bekerja?",
    answer:
      "SOS mengirim titik lokasi dan waktu terakhir Anda ke server, lalu server mencoba meneruskannya lewat email ke kontak tepercaya. “Terkirim” berarti data sudah masuk server. “Diteruskan” berarti email ke kontak sudah dikirim. Nomor telepon kontak tidak dipakai untuk pengiriman otomatis. Untuk keadaan darurat, telepon 112 atau Basarnas 115.",
    tags: ["rencana"],
    cta: { label: "Buka rencana saya", to: "/rencana" },
  },
  {
    id: "pelacakan",
    question: "Apakah posisi saya dilacak terus-menerus?",
    answer:
      "Tidak. Jejak direkam hanya selama layar Mode Pendakian terbuka, dan celah GPS tidak disambung lurus. Di luar itu KALDERA menyimpan posisi dari check-in atau SOS, plus satu titik kasar (dibulatkan ±1 km) bila peringatan posisi dinyalakan. Titik itu dihapus saat peringatan posisi dimatikan.",
    tags: ["rencana"],
  },
  {
    id: "hipotermia",
    question: "Apa tanda hipotermia dan apa yang harus segera saya lakukan?",
    answer:
      "Tanda awal: menggigil keras, tangan kaku, bicara pelo, dan gerakan melambat. Bila korban berhenti menggigil, sulit dibangunkan, atau bingung, itu keadaan darurat. Pindahkan ke tempat terlindung angin, ganti pakaian basah, tambah lapisan kering termasuk penutup kepala, beri minuman hangat manis hanya bila sadar penuh dan bisa menelan, lalu turun ke pos terdekat sambil menghubungi bantuan. Perkiraan risiko hipotermia di KALDERA dihitung dari model cuaca, bukan diagnosis medis.",
    tags: ["hipotermia"],
  },
  {
    id: "berangkat",
    question: "Apakah checklist dan estimasi waktu berarti saya siap berangkat?",
    answer:
      "Tidak. Checklist dan estimasi waktu hanya alat bantu, tanpa jaminan kondisi. Cuaca bisa berubah lebih cepat daripada pembaruan data, dan estimasi memakai jalur tersimpan.",
    tags: ["rencana", "offline"],
    cta: { label: "Buat rencana", to: "/rencana" },
  },
]

const SOURCES = [
  { label: "MAGMA Indonesia (PVMBG)", href: "https://vsi.esdm.go.id/data", hint: "status resmi dan laporan" },
  { label: "BMKG", href: "https://www.bmkg.go.id/", hint: "prakiraan cuaca" },
  { label: "Open-Meteo", href: "https://open-meteo.com/", hint: "data cuaca CC-BY 4.0" },
  { label: "OpenStreetMap", href: "https://www.openstreetmap.org/copyright", hint: "data peta" },
] as const

const TERMS = [
  { term: "Level resmi", body: "Level I–IV dari MAGMA/PVMBG, tanpa diubah." },
  {
    term: "Analisis KALDERA",
    body: "Perkiraan cuaca, paparan KRB, profil jalur, dan risiko hipotermia. Bukan penilaian resmi.",
  },
  {
    term: "Posisi terakhir diketahui",
    body: "Titik lokasi dari peristiwa terakhir yang diterima server, bukan posisi langsung.",
  },
] as const

function matches(item: FaqItem, query: string, tag: FaqTag | null) {
  if (tag && !item.tags.includes(tag)) return false
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  // Tag ikut dicari supaya "offline" juga menemukan item yang bertopik offline.
  return `${item.question} ${item.answer} ${item.tags.join(" ")}`.toLowerCase().includes(needle)
}

export function HelpPage() {
  const [searchParams] = useSearchParams()
  const [query, setQuery] = useState("")
  const [tag, setTag] = useState<FaqTag | null>(null)
  const [openId, setOpenId] = useState<string | null>("alur")
  const faqRef = useRef<HTMLElement>(null)

  const items = useMemo(() => FAQ.filter((item) => matches(item, query, tag)), [query, tag])
  const savedPlan = useMemo(() => listSavedPlans()[0] ?? null, [])
  const paramMountain = searchParams.get("gunung")

  const focusFaq = (id: string) => {
    setTag("hipotermia")
    setOpenId(id)
    faqRef.current?.scrollIntoView({ block: "start", behavior: "smooth" })
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-10 pt-4 sm:px-4">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="font-mono text-[0.625rem] font-bold uppercase tracking-[0.16em] text-primary-ink">
            Panduan keselamatan
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold sm:text-3xl">Bantuan &amp; keselamatan</h1>
          <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-muted-foreground">
            Cara membaca status resmi, menyiapkan mode offline, dan mengenali hipotermia.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button asChild variant="outline" className="min-h-11 rounded-xl px-3.5">
            <a href="#faq">Daftar panduan</a>
          </Button>
          <Button asChild className="min-h-11 rounded-xl px-3.5 font-bold">
            <a href={`tel:${PRIMARY_EMERGENCY_NUMBER}`}>
              <Siren className="size-4" aria-hidden="true" />
              Hubungi darurat
            </a>
          </Button>
        </div>
      </header>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <label className="relative flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-input bg-card px-3 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">Cari bantuan</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari bantuan: hipotermia, offline, status resmi…"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter topik bantuan">
          {CHIPS.map((chip) => {
            const active = tag === chip.tag
            return (
              <button
                key={chip.tag}
                type="button"
                aria-pressed={active}
                onClick={() => setTag(active ? null : chip.tag)}
                className={cn(
                  "min-h-11 shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors",
                  active
                    ? "border-primary/50 bg-primary/12 font-semibold text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {chip.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-[18px] lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-[18px]">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <article className="flex flex-col rounded-2xl border border-border bg-card p-4">
              <span className="flex size-9 items-center justify-center rounded-full bg-status-2/15 text-status-2" aria-hidden="true">
                <HeartPulse className="size-4.5" />
              </span>
              <h2 className="mt-2.5 text-sm font-semibold">Kenali hipotermia</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Tanda awal dan langkah menghangatkan korban.</p>
              <button
                type="button"
                onClick={() => focusFaq("hipotermia")}
                className="mt-3 inline-flex min-h-9 items-center text-xs font-medium text-primary-ink hover:underline"
              >
                Baca langkahnya →
              </button>
            </article>
            <article className="flex flex-col rounded-2xl border border-border bg-card p-4">
              <span className="flex size-9 items-center justify-center rounded-full bg-primary/12 text-primary" aria-hidden="true">
                <Download className="size-4.5" />
              </span>
              <h2 className="mt-2.5 text-sm font-semibold">Siapkan mode offline</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Unduh paket sebelum sinyal hilang.</p>
              <Link
                to="/paket-offline"
                className="mt-3 inline-flex min-h-9 items-center text-xs font-medium text-primary-ink hover:underline"
              >
                Buka paket offline →
              </Link>
            </article>
            <article className="flex flex-col rounded-2xl border border-border bg-card p-4">
              <span className="flex size-9 items-center justify-center rounded-full bg-status-1/15 text-status-1" aria-hidden="true">
                <ShieldCheck className="size-4.5" />
              </span>
              <h2 className="mt-2.5 text-sm font-semibold">Baca status resmi</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Bandingkan data MAGMA dengan analisis KALDERA.</p>
              <Link to="/sumber" className="mt-3 inline-flex min-h-9 items-center text-xs font-medium text-primary-ink hover:underline">
                Lihat data sumber →
              </Link>
            </article>
          </div>

          <section ref={faqRef} id="faq" className="scroll-mt-4 rounded-2xl border border-border bg-card" aria-labelledby="faq-title">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <h2 id="faq-title" className="font-mono text-[0.625rem] font-bold uppercase tracking-[0.16em] text-muted-foreground">
                Pertanyaan umum
              </h2>
              <button
                type="button"
                onClick={() => {
                  setQuery("")
                  setTag(null)
                  setOpenId(null)
                }}
                className="inline-flex min-h-9 items-center text-[0.6875rem] font-medium text-muted-foreground hover:text-foreground"
              >
                Lihat semua →
              </button>
            </div>

            <p aria-live="polite" className="px-4 pb-2 text-[0.625rem] text-muted-foreground">
              {items.length} dari {FAQ.length} panduan
              {tag ? ` · topik ${CHIPS.find((chip) => chip.tag === tag)?.label.toLowerCase()}` : ""}
            </p>

            {items.length === 0 ? (
              <div className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground">
                Tidak ada panduan yang cocok. Coba kata kunci lain atau tekan “Lihat semua”.
              </div>
            ) : (
              <ul className="border-t border-border">
                {items.map((item) => {
                  const open = openId === item.id
                  return (
                    <li key={item.id} className="border-b border-border last:border-b-0">
                      <h3>
                        <button
                          type="button"
                          aria-expanded={open}
                          aria-controls={`faq-panel-${item.id}`}
                          onClick={() => setOpenId(open ? null : item.id)}
                          className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-accent/40"
                        >
                          <span className="text-sm font-semibold">{item.question}</span>
                          <ChevronDown
                            className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
                            aria-hidden="true"
                          />
                        </button>
                      </h3>
                      {open ? (
                        <div id={`faq-panel-${item.id}`} className="px-4 pb-4 text-sm leading-relaxed text-muted-foreground">
                          <p>{item.answer}</p>
                          {item.id === "sumber" ? (
                            <ul className="mt-2 space-y-1 text-xs">
                              {SOURCES.map((source) => (
                                <li key={source.href}>
                                  <a
                                    href={source.href}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-primary-ink underline decoration-dotted underline-offset-2"
                                  >
                                    {source.label}
                                  </a>{" "}
                                  {" "}· {source.hint}.
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {item.cta ? (
                            <Link
                              to={item.cta.to}
                              className="mt-2 inline-flex min-h-9 items-center text-xs font-medium text-primary-ink hover:underline"
                            >
                              {item.cta.label} →
                            </Link>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}

            <p className="border-t border-border px-4 py-3 text-[0.625rem] leading-relaxed text-muted-foreground">
              Untuk keadaan darurat, hubungi nomor resmi di samping.
            </p>
          </section>
        </div>

        <aside className="min-w-0 space-y-4">
          <section
            className="rounded-2xl border border-status-2/35 bg-status-2/[0.07] p-4"
            aria-labelledby="kontak-title"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-status-2" aria-hidden="true" />
              <h2 id="kontak-title" className="text-sm font-semibold">
                Kontak darurat
              </h2>
            </div>
            <ul className="mt-2 divide-y divide-status-2/15">
              {EMERGENCY_CONTACTS.map((contact) => (
                <li key={contact.id} className="flex items-baseline justify-between gap-3 py-1.5">
                  <span className="min-w-0">
                    <span className="block text-xs font-medium">{contact.label}</span>
                    <span className="block text-[0.625rem] text-muted-foreground">{contact.hint}</span>
                  </span>
                  <a
                    href={`tel:${contact.number}`}
                    className="shrink-0 font-mono text-sm font-bold tabular text-primary-ink hover:underline"
                  >
                    {contact.number}
                  </a>
                </li>
              ))}
              <li className="py-1.5">
                <span className="block text-xs font-medium">Pos pendakian</span>
                <span className="block text-[0.625rem] leading-relaxed text-muted-foreground">
                  {savedPlan ? (
                    <>
                      {savedPlan.mountain}: hubungi pengelola jalur lewat{" "}
                      <Link to="/rencana" className="underline decoration-dotted underline-offset-2">
                        rencana Anda
                      </Link>
                      .
                    </>
                  ) : paramMountain ? (
                    <>
                      Gunung {paramMountain}: hubungi pengelola jalur setempat.
                    </>
                  ) : (
                    <>Pilih gunung di beranda untuk melihat pengelola jalurnya.</>
                  )}
                </span>
              </li>
            </ul>
            <p className="mt-2 text-[0.625rem] leading-relaxed text-muted-foreground">
              Nomor publik pemerintah. Saat sinyal data buruk, telepon tetap jalur utama.
            </p>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="hipotermia-title">
            <h2 id="hipotermia-title" className="text-sm font-semibold">
              Panduan cepat hipotermia
            </h2>
            <ol className="mt-2 space-y-2">
              {HYPOTHERMIA_STEPS.map((step, index) => (
                <li key={step} className="flex gap-2 text-xs leading-relaxed">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-[0.625rem] font-bold text-primary-ink"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0">{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 rounded-lg border border-status-2/40 bg-status-2/10 px-2.5 py-2 text-[0.625rem] leading-relaxed">
              {HYPOTHERMIA_WARNING}
            </p>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="istilah-title">
            <h2 id="istilah-title" className="text-sm font-semibold">
              Istilah yang dipakai
            </h2>
            <dl className="mt-2 space-y-2">
              {TERMS.map((entry) => (
                <div key={entry.term}>
                  <dt className="text-xs font-semibold">{entry.term}</dt>
                  <dd className="text-[0.6875rem] leading-relaxed text-muted-foreground">{entry.body}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="rounded-2xl border border-border bg-card p-4" aria-labelledby="build-title">
            <h2 id="build-title" className="flex items-center gap-1.5 text-xs font-semibold">
              <BookOpenCheck className="size-3.5 text-muted-foreground" aria-hidden="true" />
              Tentang data ini
            </h2>
            <p className="mt-1.5 text-[0.625rem] leading-relaxed text-muted-foreground">
              Analisis cuaca, KRB, dan risiko hipotermia dihitung sendiri oleh KALDERA, bukan status resmi PVMBG.
            </p>
            <p className="mt-1 text-[0.625rem] text-muted-foreground">
              Basarnas {BASARNAS_NUMBER} · darurat {PRIMARY_EMERGENCY_NUMBER}
            </p>
          </section>
        </aside>
      </div>
    </div>
  )
}