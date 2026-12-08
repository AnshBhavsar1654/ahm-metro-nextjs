import { useEffect, useRef, useState } from "react"
import { ArrowRightLeft, Bookmark, TrainFront } from "lucide-react"
import { useI18n } from "@/i18n"
import { planStationJourney } from "@/domain/metro/station-journey"
import { ALL_STATIONS, isOperational } from "@/lib/network"
import { loadRecent, saveRecent, type Journey } from "@/lib/recent"
import { preferredOptionIndex, recordCommuteEstimate, sameJourney, saveRoute, usePersonalization } from "@/lib/personalization"
import { useOnline } from "@/lib/online"
import DoorJourneySummary from "@/components/DoorJourneySummary"
import { JourneyLocationInput, stationInput, type JourneyInputValue } from "@/components/JourneyLocationInput"
import NetworkMap from "@/components/NetworkMap"
import OfflineDownload from "@/components/OfflineDownload"
import SavedRoutes from "@/components/SavedRoutes"
import StationPanel from "@/components/StationPanel"

const stationNames = new Set(ALL_STATIONS)
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-line-200 bg-surface-0 px-3 text-sm font-semibold hover:border-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"

function readSelection() {
  const params = new URLSearchParams(window.location.search)
  const known = (name: string | null) => (name && stationNames.has(name) ? name : "")
  return { from: known(params.get("from")), to: known(params.get("to")), station: known(params.get("station")) }
}

export default function OfflineMetro() {
  const { t, station } = useI18n()
  const { data } = usePersonalization()
  const online = useOnline()
  const [initial] = useState(readSelection)
  const [from, setFrom] = useState(() => stationInput(initial.from))
  const [to, setTo] = useState(() => stationInput(initial.to))
  const [selected, setSelected] = useState<string | null>(initial.station || null)
  const [stationQuery, setStationQuery] = useState(() => stationInput(initial.station))
  const [recent, setRecent] = useState(loadRecent)
  const [result, setResult] = useState(() => (initial.from && initial.to ? planStationJourney(initial.from, initial.to) : null))
  const [option, setOption] = useState<number | null>(null)
  const [needsStations, setNeedsStations] = useState(false)
  const resultRef = useRef<HTMLDivElement>(null)
  const options = result?.options
  const active = option ?? preferredOptionIndex(options ?? [], data.preference)
  const trip = options?.[active]
  const saved = trip && data.routes.some((route) => sameJourney(route, { from: trip.boarding, to: trip.alighting }))
  const home = data.home
  const work = data.work
  const hasCommute = home && work && home !== work && isOperational(home) && isOperational(work)

  useEffect(() => {
    if (result) resultRef.current?.focus()
  }, [result])
  useEffect(() => {
    if (window.location.pathname === "/schedule") document.getElementById("offline-timetable")?.scrollIntoView()
  }, [])

  function clearResult() {
    setResult(null)
    setOption(null)
    setNeedsStations(false)
  }

  function run(journey: Journey) {
    setFrom(stationInput(journey.from))
    setTo(stationInput(journey.to))
    setOption(null)
    setNeedsStations(false)
    const planned = planStationJourney(journey.from, journey.to)
    setResult(planned)
    const estimate = planned.options[preferredOptionIndex(planned.options, data.preference)]
    if (estimate) {
      const endpoints = { from: estimate.boarding, to: estimate.alighting }
      recordCommuteEstimate(endpoints, estimate, Date.now())
      setRecent(saveRecent(endpoints.from, endpoints.to))
      history.replaceState(null, "", `/offline?${new URLSearchParams(endpoints)}`)
    }
  }

  function selectStation(name: string | null) {
    setSelected(name)
    setStationQuery(stationInput(name ?? ""))
  }

  function updateEndpoint(point: JourneyInputValue, setter: (value: JourneyInputValue) => void) {
    setter(point)
    clearResult()
  }

  return (
    <main className="mx-auto max-w-5xl px-4 pb-12 pt-6 text-ink-900 sm:px-6">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="flex items-center gap-2 text-sm font-medium text-ink-600">
            <TrainFront size={17} aria-hidden="true" /> {t("app.name")}
          </span>
          <h1 className="mt-1 text-3xl font-semibold">{t("offline.tools")}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {online && (
            // This standalone screen has no Next.js router.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a href="/" className={buttonClass}>
              {t("nav.home")}
            </a>
          )}
        </div>
      </header>
      <p className="mb-4 text-sm text-ink-600">{t("offline.scope")}</p>

      <div id="offline-timetable" className="mb-4 scroll-mt-6">
        <OfflineDownload inOfflineTools className="" />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <section className="rounded-lg border border-line-200 bg-surface-1 p-4 sm:p-5" aria-labelledby="offline-plan">
            <h2 id="offline-plan" className="mb-4 text-lg font-semibold">
              {t("routes.title")}
            </h2>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                if (from.point?.kind !== "station" || to.point?.kind !== "station") {
                  setNeedsStations(true)
                  return
                }
                run({ from: from.point.name, to: to.point.name })
              }}
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <JourneyLocationInput
                  label={t("common.from")}
                  value={from}
                  onChange={(value) => updateEndpoint(value, setFrom)}
                  stations={ALL_STATIONS}
                  stationOnly
                  showShortcuts
                  allowFutureStations
                />
                <button
                  type="button"
                  aria-label={t("routes.swap")}
                  className={`${buttonClass} col-start-2 row-span-2 row-start-1 self-center border-outline sm:row-span-1 sm:self-end`}
                  onClick={() => {
                    setFrom(to)
                    setTo(from)
                    clearResult()
                  }}
                >
                  <ArrowRightLeft size={16} aria-hidden="true" />
                </button>
                <JourneyLocationInput
                  label={t("common.to")}
                  value={to}
                  onChange={(value) => updateEndpoint(value, setTo)}
                  stations={ALL_STATIONS}
                  stationOnly
                  showShortcuts
                  allowFutureStations
                />
              </div>
              <button type="submit" className="journey-action mt-4">
                {t("door.find")}
              </button>
            </form>
            {needsStations && (
              <p role="alert" className="mt-3 text-sm text-alert-600">
                {t("offline.chooseStations")}
              </p>
            )}
          </section>

          {result && (
            <div ref={resultRef} tabIndex={-1} className="mt-4">
              {trip && options ? (
                <DoorJourneySummary options={options} active={active} select={setOption}>
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={saved}
                    onClick={() => saveRoute({ from: trip.boarding, to: trip.alighting })}
                  >
                    <Bookmark size={15} aria-hidden="true" /> {t(saved ? "personal.saved" : "personal.saveRoute")}
                  </button>
                  <button type="button" className={buttonClass} onClick={() => run({ from: trip.alighting, to: trip.boarding })}>
                    <ArrowRightLeft size={15} aria-hidden="true" /> {t("personal.reverseJourney")}
                  </button>
                </DoorJourneySummary>
              ) : (
                <p role="alert" className="rounded-md border border-line-200 bg-surface-1 p-4 text-sm text-alert-600">
                  {t(
                    from.point?.kind === "station" && to.point?.kind === "station" && from.point.name === to.point.name
                      ? "routes.different"
                      : "offline.noRoute",
                  )}
                </p>
              )}
            </div>
          )}
        </div>
        <aside className="min-w-0 rounded-lg border border-line-200 bg-surface-1" aria-label={t("personal.journeyShortcuts")}>
          <div className="flex flex-wrap gap-2 border-b border-line-200 p-4">
            <a href="#offline-diagram" className={buttonClass}>
              {t("map.diagram")}
            </a>
            <a href="#offline-timetable" className={buttonClass}>
              {t("schedule.title")}
            </a>
          </div>
          {(data.routes.length > 0 || recent.length > 0 || hasCommute) && (
            <div className="p-4">
              <SavedRoutes routes={data.routes} run={run} disabled={false} />
              {hasCommute && (
                <div className="mb-4 flex flex-wrap gap-2">
                  <button type="button" className={buttonClass} onClick={() => run({ from: home, to: work })}>
                    {t("personal.homeToWork")}
                  </button>
                  <button type="button" className={buttonClass} onClick={() => run({ from: work, to: home })}>
                    {t("personal.workToHome")}
                  </button>
                </div>
              )}
              {recent.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line-200 pt-3">
                  <span className="text-sm text-ink-600">{t("common.recent")}</span>
                  {recent.map((journey) => (
                    <button
                      key={JSON.stringify([journey.from, journey.to])}
                      type="button"
                      className={buttonClass}
                      onClick={() => run(journey)}
                    >
                      {station(journey.from)} → {station(journey.to)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      <section
        id="offline-diagram"
        className="mt-5 scroll-mt-6 rounded-lg border border-line-200 bg-surface-1 p-4 sm:p-5"
        aria-label={t("map.diagram")}
      >
        <h2 className="mb-3 text-lg font-semibold">{t("map.diagram")}</h2>
        <div className="mb-3 max-w-sm">
          <JourneyLocationInput
            label={t("offline.findStation")}
            value={stationQuery}
            stations={ALL_STATIONS}
            stationOnly
            showShortcuts
            includeClosedStations
            onChange={(value) => {
              setStationQuery(value)
              if (value.point?.kind === "station") setSelected(value.point.name)
            }}
          />
        </div>
        <NetworkMap selected={selected} onSelect={selectStation} route={trip?.route} />
        {selected && (
          <div className="mt-4">
            <StationPanel
              key={selected}
              station={selected}
              offline
              planFrom={from.point?.kind === "station" ? from.point.name : null}
              onPlanFrom={(name) => {
                updateEndpoint(stationInput(name), setFrom)
                window.scrollTo({ top: 0 })
              }}
              onPlanTo={(name) => {
                if (from.point?.kind === "station") run({ from: from.point.name, to: name })
                else {
                  updateEndpoint(stationInput(name), setTo)
                  window.scrollTo({ top: 0 })
                }
              }}
              onClose={() => selectStation(null)}
            />
          </div>
        )}
      </section>
    </main>
  )
}
