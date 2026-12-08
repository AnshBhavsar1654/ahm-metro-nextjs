"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  TicketCheck,
  CreditCard,
  Users,
  Smartphone,
  Map,
  MapPin,
  CalendarClock,
  Route,
  ArrowRight,
  Sun,
  Cloud,
  CloudRain,
  CloudLightning,
  Snowflake,
  CloudFog,
  ExternalLink,
  History,
  ChevronRight,
  TrainFront,
  GitBranch,
  Ruler,
} from "lucide-react"
import { passJourney } from "@/lib/journey-handoff"
import { JourneyLocationInput, type JourneyInputValue } from "./JourneyLocationInput"
import { LINES } from "@/lib/lines"
import { ALL_STATIONS, LINE_FREQUENCY, LINE_STATIONS, isOperational, serviceStatus, stationStatus } from "@/lib/network"
import { loadRecent, type Journey } from "@/lib/recent"
import LineBadge from "./LineBadge"
import YourCommute from "./YourCommute"
import OfflineDownload from "./OfflineDownload"
import { useI18n } from "@/i18n"
import type { Icon } from "@/lib/types"

const WEATHER_ICONS: Record<string, Icon> = {
  Clear: Sun,
  Clouds: Cloud,
  Rain: CloudRain,
  Drizzle: CloudRain,
  Thunderstorm: CloudLightning,
  Snow: Snowflake,
  Mist: CloudFog,
  Haze: CloudFog,
  Smoke: CloudFog,
  Dust: CloudFog,
  Fog: CloudFog,
}

const QUICK_LINKS = [
  { to: "/routes", icon: Route, title: "nav.routes", subtitle: "home.quick.routes" },
  { to: "/stations", icon: Map, title: "nav.stations", subtitle: "home.quick.stations" },
  { to: "/nearest-stations", icon: MapPin, title: "nav.nearest", subtitle: "home.quick.nearest" },
  { to: "/schedule", icon: CalendarClock, title: "nav.schedule", subtitle: "home.quick.schedule" },
]

const INTERCHANGES = ALL_STATIONS.filter((s) => LINES.filter((l) => LINE_STATIONS[l.id].includes(s)).length > 1)
const OPEN_STATIONS = ALL_STATIONS.filter(isOperational).length
const RUNNING_LINES = LINES.filter((l) => !l.wip).length

// Station and line counts come from the network data, so they stay right when the network grows.
const NETWORK_FACTS = [
  {
    icon: TrainFront,
    value: String(ALL_STATIONS.length),
    label: "home.fact.stations",
    note: "home.fact.operational",
    vars: { n: OPEN_STATIONS },
  },
  {
    icon: GitBranch,
    value: String(LINES.length),
    label: "home.fact.lines",
    note: "home.fact.linesNote",
    vars: { n: RUNNING_LINES, m: LINES.length - RUNNING_LINES },
  },
  { icon: Ruler, value: "76.64", unit: "unit.km", label: "home.fact.network", note: "home.fact.networkNote" },
  { icon: Users, value: "150K+", label: "home.fact.riders", note: "home.fact.ridersNote" },
]

const TICKET_METHODS = [
  { icon: TicketCheck, title: "home.tickets.tvm", text: "home.tickets.tvmText" },
  { icon: CreditCard, title: "home.tickets.ncmc", text: "home.tickets.ncmcText" },
  { icon: Users, title: "home.tickets.kiosk", text: "home.tickets.kioskText" },
]

// Cover photo follows the time of day.
// The hour in Ahmedabad, so the server (on UTC) and the browser pick the same photo.
const istHour = (): number => new Date(Date.now() + 330 * 60_000).getUTCHours()

const coverFor = (hour: number) =>
  hour >= 5 && hour < 17 ? "/afternoon.png" : hour >= 17 && hour < 20 ? "/evening.png" : "/cover.png"

// Ticks on its own so the rest of the page doesn't re-render every second.
const Clock = () => {
  const { locale } = useI18n()
  // The viewer's own clock: unknown to the server, so it starts ticking once the page runs in the browser.
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  if (!now) return null
  const timeZone = "Asia/Kolkata"
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 text-sm text-white/90">
      <span>{now.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short", timeZone })}</span>
      <time dateTime={now.toISOString()} className="font-mono font-medium tabular-nums text-white">
        {now.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", timeZone })}
      </time>
    </div>
  )
}

// Open or closed right now, from the published operating hours (no live data).
const ServiceStatus = () => {
  const { t } = useI18n()
  const [running, setRunning] = useState(() => serviceStatus().running)
  useEffect(() => {
    const timer = setInterval(() => setRunning(serviceStatus().running), 60000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div>
      <div className="inline-flex items-center gap-2 rounded-md border border-white/20 bg-navy-900 px-2.5 py-1.5 text-sm font-semibold text-white">
        <span className={`h-2 w-2 shrink-0 rounded-full ${running ? "bg-[#81DBAA]" : "bg-[#FCBB79]"}`} aria-hidden="true" />
        {running ? t("home.running") : t("home.closed")}
      </div>
    </div>
  )
}

const Weather = () => {
  const { t } = useI18n()
  const [weather, setWeather] = useState<{ temp: number; condition: string } | null>(null)

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_WEATHER_API_KEY
    if (!key) return undefined
    const city = process.env.NEXT_PUBLIC_WEATHER_CITY || "Ahmedabad,IN"
    const controller = new AbortController()

    const load = async () => {
      try {
        const res = await fetch(
          `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${key}&units=metric`,
          { signal: controller.signal },
        )
        if (!res.ok) return
        const data = await res.json()
        setWeather({ temp: Math.round(data.main.temp), condition: data.weather[0].main })
      } catch {
        /* weather is optional; show nothing if it fails */
      }
    }

    load()
    const timer = setInterval(load, 600000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [])

  if (!weather) return null
  const Icon = WEATHER_ICONS[weather.condition] || Cloud
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-sm text-white/90">
      <Icon strokeWidth={1.75} size={16} aria-hidden="true" />
      <span className="font-mono font-medium tabular-nums text-white">{weather.temp}°C</span>
      <span>
        {t("home.weatherPlace", {
          condition:
            t(`weather.${weather.condition}`) === `weather.${weather.condition}`
              ? weather.condition.toLowerCase()
              : t(`weather.${weather.condition}`),
        })}
      </span>
    </div>
  )
}

// The primary task, right on the hero: pick two stations and jump to the planner with the result.
const JourneyPlanner = () => {
  const { t } = useI18n()
  const router = useRouter()
  const [from, setFrom] = useState<JourneyInputValue>({ text: "" })
  const [to, setTo] = useState<JourneyInputValue>({ text: "" })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (from.point?.kind === "station" && to.point?.kind === "station") {
          router.push(`/routes?${new URLSearchParams({ from: from.point.name, to: to.point.name })}`)
        } else {
          passJourney(from, to)
          router.push("/routes")
        }
      }}
      className="rounded-xl border border-line-200 bg-surface-1 p-4 text-ink-900 sm:p-5"
      aria-label={t("home.planAria")}
    >
      <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold">
        <Route size={20} className="shrink-0 text-accent" aria-hidden="true" /> {t("home.where")}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="journey-origin min-w-0">
          <JourneyLocationInput
            label={t("common.from")}
            value={from}
            onChange={setFrom}
            stations={ALL_STATIONS}
            allowFutureStations
          />
        </div>
        <div className="journey-destination min-w-0">
          <JourneyLocationInput label={t("common.to")} value={to} onChange={setTo} stations={ALL_STATIONS} allowFutureStations />
        </div>
      </div>
      <div className="mt-4 sm:flex sm:items-center sm:justify-between sm:gap-4">
        <p className="hidden max-w-60 text-xs leading-relaxed text-ink-600 sm:block">{t("door.inputHint")}</p>
        <button type="submit" className="journey-action w-full sm:w-auto">
          {t("door.find")} <ArrowRight strokeWidth={1.75} size={16} aria-hidden="true" />
        </button>
      </div>
    </form>
  )
}

const RecentJourneys = () => {
  const { t, station } = useI18n()
  // Kept in this browser only, so read after the server-rendered page has loaded.
  const [recent, setRecent] = useState<Journey[]>([])
  useEffect(() => setRecent(loadRecent()), [])
  if (!recent.length) return null
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
      <span className="inline-flex items-center gap-1.5 rounded-md bg-navy-900 px-2 py-1 text-white">
        <History size={14} strokeWidth={1.75} /> {t("common.recent")}
      </span>
      {recent.slice(0, 3).map((j) => (
        <Link
          key={`${j.from}>${j.to}`}
          href={`/routes?${new URLSearchParams({ from: j.from, to: j.to })}`}
          className="inline-flex min-h-9 items-center rounded-md border border-line-200 bg-surface-1 px-3 py-1 font-medium text-ink-900 transition-colors hover:border-accent hover:text-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {station(j.from)} → {station(j.to)}
        </Link>
      ))}
    </div>
  )
}

const Home = () => {
  const { t, station, line: lineName } = useI18n()
  const [cover, setCover] = useState(() => coverFor(istHour()))

  useEffect(() => {
    const timer = setInterval(() => setCover(coverFor(istHour())), 60000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="flex min-h-full w-full flex-col bg-surface-0">
      <div className="isolate grid grid-cols-[minmax(1.25rem,1fr)_minmax(0,76rem)_minmax(1.25rem,1fr)] sm:grid-cols-[minmax(2rem,1fr)_minmax(0,76rem)_minmax(2rem,1fr)] lg:grid-cols-[minmax(2rem,1fr)_minmax(0,41rem)_minmax(0,35rem)_minmax(2rem,1fr)]">
        <div className="relative col-span-full row-start-1 row-end-2 bg-navy-900">
          <Image className="object-cover object-[60%_center]" src={cover} alt="" fill priority sizes="100vw" />
          <div className="journey-hero-shade absolute inset-0" aria-hidden="true" />
        </div>

        <section className="relative col-start-2 row-start-1 min-w-0 pb-6 pt-9 text-white sm:pt-12 lg:min-h-[30rem] lg:self-center lg:pb-12 lg:pr-12">
          <h1 className="max-w-xl text-4xl font-semibold tracking-[-0.035em] sm:text-5xl xl:text-6xl">{t("app.name")}</h1>
          <p className="mt-3 max-w-lg text-base leading-relaxed text-white/90">{t("door.subtitle")}</p>
          <div className="mb-5 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 sm:mb-6">
            <ServiceStatus />
            <Clock />
            <Weather />
          </div>
          <JourneyPlanner />
          <RecentJourneys />
        </section>

        <div className="relative z-10 col-start-2 row-start-2 min-w-0 pb-3 lg:col-start-3 lg:row-start-1 lg:self-end lg:pb-12 lg:pt-6">
          <YourCommute />
          <OfflineDownload />
          <Link
            href="/stations"
            className="mt-3 flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-line-200 bg-surface-1 px-3 py-2.5 text-ink-900 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:focus-visible:outline-white"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              {t("home.network.open")} <ArrowRight size={16} aria-hidden="true" />
            </span>
            <span className="flex gap-1.5" aria-hidden="true">
              {LINES.map((line) => (
                <LineBadge key={line.id} line={line.id} size="sm" />
              ))}
            </span>
          </Link>
        </div>

        <div className="col-span-full row-start-3 border-y border-line-200 bg-surface-1 lg:row-start-2 lg:border-t-0">
          <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-x-4 px-5 py-1.5 sm:gap-x-6 sm:px-8 lg:grid-cols-4">
            {QUICK_LINKS.map(({ to, icon: Icon, title, subtitle }) => (
              <li key={to} className="min-w-0">
                <Link
                  href={to}
                  className="flex min-h-14 items-center gap-2.5 rounded px-1 py-2 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Icon className="shrink-0 text-accent" strokeWidth={1.75} size={19} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{t(title)}</span>
                    <span className="block text-xs text-ink-600">{t(subtitle)}</span>
                  </span>
                  <ChevronRight size={14} className="hidden shrink-0 text-ink-600 sm:block" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <section className="px-5 pt-7 sm:px-8" aria-label={t("home.glance")}>
        <div className="mx-auto max-w-[76rem] border-y border-line-200">
          <ul className="grid grid-cols-2 gap-x-4 gap-y-5 py-5 lg:grid-cols-4 lg:divide-x lg:divide-line-200">
            {NETWORK_FACTS.map(({ icon: Icon, value, unit, label, note, vars }) => (
              <li key={label} className="flex min-w-0 items-start gap-2.5 lg:px-4 lg:first:pl-0">
                <Icon className="mt-0.5 shrink-0 text-ink-600" strokeWidth={1.75} size={18} aria-hidden="true" />
                <div className="min-w-0">
                  <div className="font-mono text-xl font-semibold leading-none tabular-nums sm:text-2xl">
                    {value}
                    {unit && <span className="ml-1 text-xs font-medium text-ink-600">{t(unit)}</span>}
                  </div>
                  <div className="mt-1.5 text-sm font-semibold">{t(label)}</div>
                  {note && <div className="mt-0.5 text-xs text-ink-600">{t(note, vars)}</div>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="px-5 pt-10 sm:px-8">
        <div className="mx-auto max-w-[76rem]">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-sans text-xl font-semibold text-ink-900">{t("home.network.title")}</h2>
              <p className="mt-1 text-sm text-ink-600">
                {t("home.network.text", { interchanges: INTERCHANGES.map(station).join(", ") })}
              </p>
            </div>
            <Link href="/stations" className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
              {t("home.network.open")} <ChevronRight size={16} />
            </Link>
          </div>
          <ul className="mt-5 grid gap-px overflow-hidden rounded-xl border border-line-200 bg-line-200 sm:grid-cols-2 lg:grid-cols-3">
            {LINES.map((line) => (
              <li key={line.id}>
                <Link
                  href={`/stations?line=${line.id}`}
                  className="group flex h-full flex-col bg-surface-1 p-4 transition-colors hover:bg-chrome-700 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                >
                  <div className="flex items-center gap-3">
                    <LineBadge line={line.id} size="lg" />
                    <div>
                      <div className="font-sans text-base font-semibold text-ink-900">
                        {lineName(line.name)}
                        {line.wip && (
                          <div className="mt-1 flex">
                            <span className="inline-block whitespace-nowrap rounded-full border border-alert-600/40 bg-alert-600/10 px-2 py-0.5 text-[11px] font-semibold text-alert-600">
                              {t("status.wip")}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="text-xs text-ink-600">{t(`corridor.${line.id}`)}</div>
                    </div>
                  </div>
                  <div className="mt-3 text-sm text-ink-900">
                    {station(line.from)} <span className="text-ink-600">{t("common.toBetween")}</span> {station(line.to)}
                  </div>
                  <div className="mt-1 font-mono text-xs tabular-nums text-ink-600">
                    {t("common.stations", { n: LINE_STATIONS[line.id].length })}
                  </div>
                  <div className="mt-3 border-t border-line-100 pt-3 text-xs text-ink-600">{t(LINE_FREQUENCY[line.id])}</div>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                    {t("home.viewOnMap")} <ChevronRight size={14} className="transition group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="px-5 py-12 sm:px-8">
        <div className="mx-auto max-w-[76rem]">
          <h2 className="font-sans text-xl font-semibold text-ink-900">{t("home.tickets.title")}</h2>
          <div className="mt-5 grid gap-x-6 gap-y-4 border-t border-line-200 pt-5 sm:grid-cols-2 lg:grid-cols-4">
            {TICKET_METHODS.map(({ icon: Icon, title, text }) => (
              <div key={title} className="min-w-0 py-2">
                <Icon strokeWidth={1.5} size={32} className="text-accent" />
                <h3 className="mt-4 font-sans text-base font-semibold text-ink-900">{t(title)}</h3>
                <p className="mt-1 text-sm leading-relaxed text-ink-600">{t(text)}</p>
              </div>
            ))}

            <div className="min-w-0 py-2">
              <Smartphone strokeWidth={1.5} size={32} className="text-accent" />
              <h3 className="mt-4 font-sans text-base font-semibold text-ink-900">{t("home.tickets.app")}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-600">{t("home.tickets.appText")}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  {
                    href: "https://play.google.com/store/apps/details?id=com.gujaratmetrorail.gmrcamddigitalticketing&hl=en_IN&pli=1",
                    label: "Google Play",
                  },
                  { href: "https://apps.apple.com/in/app/ahmedabad-metro-official-app/id6670203895", label: "App Store" },
                ].map(({ href, label }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-line-200 px-3 py-1.5 text-sm font-medium text-accent transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {label} <ExternalLink size={14} strokeWidth={1.75} />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export default Home
