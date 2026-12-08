"use client"

import { Fragment, useState, useEffect, useMemo, useRef, useCallback } from "react"
import { MapContainer, Marker, Polyline, Tooltip, useMap } from "react-leaflet"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png"
import markerIcon from "leaflet/dist/images/marker-icon.png"
import markerShadow from "leaflet/dist/images/marker-shadow.png"
import { useSearchParams } from "@/lib/router"
import { Route, TrainFront, Map, ArrowRightLeft, Bookmark, Share2, Check, History, CircleAlert } from "lucide-react"
import PageHeader from "./PageHeader"
import BaseTiles from "./BaseTiles"
import RouteTrain from "./RouteTrain"
import DoorJourneySummary from "./DoorJourneySummary"
import NetworkMap from "./NetworkMap"
import SavedRoutes from "./SavedRoutes"
import { JourneyLocationInput, resolveJourneyInput, stationInput, type JourneyInputValue } from "./JourneyLocationInput"
import { RouteDetailsSkeleton } from "./Skeleton"
import { API_URL } from "@/lib/api"
import { LINES, lineColor, type Line } from "@/lib/lines"
import { ALL_STATIONS, LINE_FREQUENCY, LINE_STATIONS, isOperational, routeStopLines, stationStatus } from "@/lib/network"
import { NextTrainsCard } from "./JourneySummary"
import { loadRecent, saveRecent, type Journey } from "@/lib/recent"
import {
  canUseSavedStation,
  preferredOptionIndex,
  recordCommuteEstimate,
  sameJourney,
  saveRoute,
  setTravelPreference,
  travelPreference,
  TRAVEL_PREFERENCES,
  usePersonalization,
} from "@/lib/personalization"
import { useI18n } from "@/i18n"
import { useTheme, mapPalette } from "@/lib/theme"
import type { LineTrack } from "@/lib/types"
import type { DoorJourney } from "@/lib/journey"
import { clearJourney, peekJourney } from "@/lib/journey-handoff"
import { planStationJourney } from "@/domain/metro/station-journey"
import { useOnline } from "@/lib/online"

const lineByName: Record<string, Line> = Object.fromEntries(LINES.map((l) => [l.name, l]))
const metroLines: Record<string, string[]> = Object.fromEntries(LINES.map((l) => [l.name, LINE_STATIONS[l.id]]))
const resultActionClass =
  "inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line-200 bg-surface-1 px-2.5 text-xs font-semibold text-ink-900 transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"

// Leaflet guesses its marker images' URLs from its CSS; point it at the bundled files instead.
delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x.src, iconUrl: markerIcon.src, shadowUrl: markerShadow.src })

type LatLng = [number, number]

const createRingIcon = (borderColor: string, fill: string, size: [number, number] = [16, 16], borderWidth = 3) =>
  L.divIcon({
    className: "custom-marker",
    html: `<div style="width:${size[0]}px;height:${size[1]}px;background-color:${fill};border:${borderWidth}px solid ${borderColor};border-radius:50%;box-shadow:0 2px 4px rgba(0,0,0,0.3);"></div>`,
    iconSize: size,
    iconAnchor: [size[0] / 2, size[1] / 2],
  })

const MAP_CENTER: LatLng = [23.0225, 72.5714]

const FitNetworkBounds = ({ bounds }: { bounds: L.LatLngBounds | null }) => {
  const map = useMap()
  const didFitRef = useRef(false)

  useEffect(() => {
    if (!bounds) return
    if (didFitRef.current) return
    map.fitBounds(bounds, { padding: [24, 24] })
    didFitRef.current = true
  }, [bounds, map])

  return null
}

const FitRouteBounds = ({ bounds }: { bounds: L.LatLngBounds | null }) => {
  const map = useMap()

  useEffect(() => {
    if (!bounds) return
    map.fitBounds(bounds, { padding: [36, 36] })
  }, [bounds, map])

  return null
}

const RoutesInfo = () => {
  const [stationCoords, setStationCoords] = useState<Record<string, LatLng>>({})
  const [lineTracks, setLineTracks] = useState<LineTrack[]>([]) // [{ name, geometry }] along the real track
  const [params, setParams] = useSearchParams()
  // A journey can arrive from the home planner, a shared link or the metro map (?from=&to=).
  // Read once on arrival; later URL updates (after a search) must not re-trigger the auto-run.
  const [prefill] = useState(() => {
    const source = params.get("from") || ""
    const destination = params.get("to") || ""
    return source || destination ? { from: stationInput(source), to: stationInput(destination) } : peekJourney()
  })
  const [recent, setRecent] = useState(loadRecent)
  const { data: personalization, ready: personalizationReady } = usePersonalization()
  const { home, work } = personalization
  const commute = home && work && home !== work && isOperational(home) && isOperational(work) ? { from: home, to: work } : null
  const hasShortcuts = Boolean(commute || personalization.routes.length || recent.length)
  const [copied, setCopied] = useState(false)
  const { theme } = useTheme()
  const { t, station: localName, line: lineName } = useI18n()
  const mapsPlaceLabel = t("near.mapsPlace")
  // Errors are translation keys, optionally followed by a station name after a pipe.
  const showError = (e: string) => {
    const [key = "", name = ""] = String(e).split("|")
    return t(key, { station: localName(name) })
  }
  const palette = mapPalette(theme)
  const [from, setFrom] = useState(prefill?.from ?? stationInput(""))
  const [to, setTo] = useState(prefill?.to ?? stationInput(""))
  const selectedSource = from.point?.kind === "station" ? from.point.name : ""
  const selectedDest = to.point?.kind === "station" ? to.point.name : ""
  const [options, setOptions] = useState<DoorJourney[]>([])
  const [optionIndex, setOptionIndex] = useState(0)
  const doorTrip = options[optionIndex]
  const routeToSave =
    selectedSource && selectedDest && doorTrip && canUseSavedStation(doorTrip.boarding) && canUseSavedStation(doorTrip.alighting)
      ? { from: doorTrip.boarding, to: doorTrip.alighting }
      : null
  const isSaved = routeToSave !== null && personalization.routes.some((item) => sameJourney(item, routeToSave))
  const accessGeometry = doorTrip?.access?.path ?? doorTrip?.access?.connection
  const egressGeometry = doorTrip?.egress?.path ?? doorTrip?.egress?.connection
  const hasWalkingConnection = Boolean(doorTrip?.access?.connection || doorTrip?.egress?.connection)
  const displayedRoute = doorTrip?.route
  const displayedLegs = doorTrip?.legs
  const stopLines = useMemo(() => routeStopLines(displayedRoute ?? [], displayedLegs ?? []), [displayedRoute, displayedLegs])
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const online = useOnline()
  const [localResult, setLocalResult] = useState(false)
  const submitting = useRef(false)
  const resultRef = useRef<HTMLDivElement>(null)
  const clearResults = useCallback(() => {
    setOptions([])
    setError("")
    setLocalResult(false)
  }, [])
  const changeFrom = useCallback(
    (value: JourneyInputValue) => {
      setFrom(value)
      clearResults()
    },
    [clearResults],
  )
  const changeTo = useCallback(
    (value: JourneyInputValue) => {
      setTo(value)
      clearResults()
    },
    [clearResults],
  )

  const getStationColor = (stationName: string) => {
    const activeLine = lineByName[stopLines.get(stationName) ?? ""]
    if (activeLine) return lineColor(activeLine, theme)
    for (const [lineName, stationList] of Object.entries(metroLines)) {
      if (stationList.includes(stationName)) {
        return lineColor(lineByName[lineName]!, theme)
      }
    }
    return palette.neutral
  }

  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    const getJson = async (path: string) => {
      const res = await fetch(`${API_URL}${path}`, { signal: controller.signal })
      if (!res.ok) throw new Error(`Request failed (${res.status})`)
      return res.json()
    }

    getJson("/api/stations/coordinates")
      .then((data) => {
        setStationCoords(
          Object.fromEntries(
            (data as { name: string; latitude: number; longitude: number }[]).map((st) => [st.name, [st.latitude, st.longitude]]),
          ),
        )
      })
      .catch((err) => {
        if (!controller.signal.aborted) console.error("Failed to load station coordinates:", err)
      })

    // If the track geometry can't be loaded, lines are drawn as straight segments between stations.
    getJson("/api/lines")
      .then((data) => setLineTracks(Array.isArray(data) ? data : []))
      .catch(() => {
        if (!controller.signal.aborted) setLineTracks([])
      })
    return () => controller.abort()
  }, [online])

  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${localName(selectedSource)} → ${localName(selectedDest)}`,
          text: t("routes.shareText"),
          url,
        })
        return
      }
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* the rider closed the share sheet, or the clipboard is unavailable */
    }
  }

  const swapStations = () => {
    setFrom(to)
    setTo(from)
    clearResults()
  }

  // What to do at a station on the route: which line to take at the start, and what happens at a line change.
  const stationNote = (index: number) => {
    const legs = doorTrip?.legs || []
    if (index === 0 && legs[0]) return t("routes.start", { line: lineName(legs[0].line) })
    const name = displayedRoute?.[index]
    const k = legs.findIndex((leg, i) => i < legs.length - 1 && leg.to === name)
    if (k < 0) return ""
    const next = legs[k + 1]!
    return legs[k]!.stay_on_train
      ? t("journey.stay", { station: localName(name!), line: lineName(next.line) })
      : t("routes.changeFrom", { from: lineName(legs[k]!.line), to: lineName(next.line) })
  }

  const handleProceed = useCallback(
    async (from: JourneyInputValue, to: JourneyInputValue) => {
      if (submitting.current) return
      const selectedSource = from.point?.kind === "station" ? from.point.name : ""
      const selectedDest = to.point?.kind === "station" ? to.point.name : ""
      if (!from.text.trim() || !to.text.trim()) {
        setError("routes.needBoth")
        return
      }
      if (selectedSource && selectedSource === selectedDest) {
        setError("routes.different")
        return
      }
      // Under construction: trains pass without stopping, so it can't start or end a journey.
      const closed = [selectedSource, selectedDest].find((s) => stationStatus(s) === "construction")
      if (closed) {
        setError(`routes.closedEnd|${closed}`)
        return
      }

      submitting.current = true
      setLoading(true)
      setError("")
      setOptions([])
      setOptionIndex(0)
      setLocalResult(false)

      try {
        const stationTrip = Boolean(selectedSource && selectedDest)
        if (!navigator.onLine && !stationTrip) {
          setError("offline.chooseStations")
          return
        }
        const [origin, destination] = await Promise.all([
          resolveJourneyInput(from, mapsPlaceLabel),
          resolveJourneyInput(to, mapsPlaceLabel),
        ])
        setFrom(origin)
        setTo(destination)
        let result: { options: DoorJourney[]; status?: string; error?: string }
        let response: Response | undefined
        if (navigator.onLine) {
          try {
            response = await fetch(`${API_URL}/api/journey`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ from: origin.point, to: destination.point }),
              signal: stationTrip ? AbortSignal.timeout(3000) : undefined,
            })
          } catch (error) {
            if (!stationTrip) throw error
          }
        }
        const local =
          stationTrip &&
          (!response || response.status >= 500 || !response.headers.get("content-type")?.includes("application/json"))
        if (local) {
          result = planStationJourney(selectedSource, selectedDest)
        } else {
          if (!response) return
          result = await response.json()
          if (!response.ok) throw new Error(result.error || "error.generic")
        }
        if (result.error) {
          setError(local ? "offline.noRoute" : result.error)
          return
        }
        if (!result.options.length) {
          setError(result.status === "noStations" ? "door.noStations" : "door.noService")
          return
        }
        const active = preferredOptionIndex(result.options, travelPreference())
        setOptions(result.options)
        setOptionIndex(active)
        setLocalResult(local)
        if (selectedSource && selectedDest) {
          const trip = result.options[active]!
          recordCommuteEstimate({ from: trip.boarding, to: trip.alighting }, trip, Date.now())
          setRecent(saveRecent(selectedSource, selectedDest))
          const params = { from: selectedSource, to: selectedDest }
          if (local) window.history.replaceState(null, "", `/routes?${new URLSearchParams(params)}`)
          else setParams(params, { replace: true })
        } else {
          setParams({}, { replace: true })
        }
      } catch (err) {
        setError(
          err instanceof TypeError
            ? "error.unreachable"
            : (!selectedSource || !selectedDest) && !(err as Error).message.startsWith("door.")
              ? "door.searchFailed"
              : (err as Error).message,
        )
      } finally {
        submitting.current = false
        setLoading(false)
      }
    },
    [setParams, mapsPlaceLabel],
  )

  const runJourney = (origin: JourneyInputValue, destination: JourneyInputValue) => {
    setFrom(origin)
    setTo(destination)
    clearResults()
    void handleProceed(origin, destination)
  }

  const runStations = ({ from, to }: Journey) => runJourney(stationInput(from), stationInput(to))

  // Arriving from the home planner, a shared link or a recent journey: run the search straight away.
  const autoRan = useRef(false)
  useEffect(() => {
    if (!autoRan.current && prefill?.from.text && prefill?.to.text) {
      autoRan.current = true
      void handleProceed(prefill.from, prefill.to)
    }
  }, [prefill, handleProceed])
  useEffect(() => {
    clearJourney()
  }, [])
  useEffect(() => {
    if (options.length > 0 && !loading) resultRef.current?.focus()
  }, [options, loading])

  // The journey along the track (station to station if the server sent no geometry).
  const routePolyline = useMemo((): LatLng[] => {
    if (!doorTrip) return []
    if (doorTrip.geometry.length > 1) return doorTrip.geometry
    return doorTrip.route.map((station) => stationCoords[station]).filter((coord): coord is LatLng => coord !== undefined)
  }, [doorTrip, stationCoords])

  const allMetroLines = useMemo(() => {
    const tracked = lineTracks.filter((l) => lineByName[l.name] && (l.geometry?.length ?? 0) > 1)
    if (tracked.length) {
      return tracked.map((l) => ({
        name: l.name,
        coords: l.geometry,
        color: lineColor(lineByName[l.name]!, theme),
        wip: l.status === "work in progress",
      }))
    }
    if (Object.keys(stationCoords).length === 0) return []
    const lines: { name: string; coords: LatLng[]; color: string; wip?: boolean }[] = []
    Object.entries(metroLines).forEach(([lineName, stations]) => {
      const coords = stations.map((station) => stationCoords[station]).filter((coord): coord is LatLng => coord !== undefined)
      if (coords.length > 1) {
        lines.push({ name: lineName, coords, color: lineColor(lineByName[lineName]!, theme) })
      }
    })
    return lines
  }, [lineTracks, stationCoords, theme])

  const networkBounds = useMemo(() => {
    const coords = Object.values(stationCoords)
    if (!coords || coords.length === 0) return null
    return L.latLngBounds(coords.map(([lat, lng]) => L.latLng(lat, lng)))
  }, [stationCoords])

  const routeBounds = useMemo(() => {
    if (!routePolyline || routePolyline.length < 2) return null
    return L.latLngBounds([...routePolyline, ...(accessGeometry ?? []), ...(egressGeometry ?? [])])
  }, [accessGeometry, egressGeometry, routePolyline])

  return (
    <div className="bg-surface-0 min-h-screen pb-10">
      <PageHeader title={t("routes.title")} subtitle={t("door.subtitle")} />

      <div className="mx-auto mt-5 max-w-7xl px-5">
        <div className="rounded-xl border border-line-200 bg-surface-1 p-4 sm:p-5">
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void handleProceed(from, to)
            }}
          >
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
              <div className="journey-origin min-w-0 sm:col-start-1 sm:row-start-1">
                <JourneyLocationInput
                  label={t("common.from")}
                  value={from}
                  onChange={changeFrom}
                  stations={ALL_STATIONS}
                  disabled={loading}
                  allowFutureStations
                  stationOnly={!online}
                  showShortcuts
                />
              </div>
              <button
                type="button"
                onClick={swapStations}
                disabled={loading}
                aria-label={t("routes.swap")}
                className="col-start-2 row-span-2 row-start-1 inline-flex h-11 w-11 self-center items-center justify-center rounded-md border border-outline bg-surface-0 text-ink-900 hover:bg-chrome-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:row-span-1 sm:mb-0.5 sm:self-end"
              >
                <ArrowRightLeft strokeWidth={1.5} size={18} aria-hidden="true" />
              </button>
              <div className="journey-destination col-start-1 row-start-2 min-w-0 sm:col-start-3 sm:row-start-1">
                <JourneyLocationInput
                  label={t("common.to")}
                  value={to}
                  onChange={changeTo}
                  stations={ALL_STATIONS}
                  disabled={loading}
                  allowFutureStations
                  stationOnly={!online}
                  showShortcuts
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <p className="text-xs text-ink-600">{t(online ? "door.inputHint" : "offline.scope")}</p>
              <label className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink-900">
                {t("personal.travelPreference")}
                <select
                  value={personalization.preference}
                  onChange={(event) => {
                    const value = TRAVEL_PREFERENCES.find((item) => item === event.target.value)
                    if (value) setTravelPreference(value)
                  }}
                  disabled={!personalizationReady}
                  className="min-h-11 max-w-full rounded-md border border-outline bg-surface-0 px-2 text-sm text-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {TRAVEL_PREFERENCES.map((value) => (
                    <option key={value} value={value}>
                      {t(`door.${value}`)}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={loading} className="journey-action w-full sm:w-auto">
                <Route size={16} aria-hidden="true" /> {t(loading ? "door.planning" : "door.find")}
              </button>
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-md border border-alert-base bg-alert-base/10 px-3 py-2.5 text-sm text-alert-600"
            >
              <CircleAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" /> {showError(error)}
            </div>
          )}
        </div>

        {(hasShortcuts || loading || (doorTrip && displayedRoute)) && (
          <div
            className={`mt-4 grid items-start gap-4 ${hasShortcuts && (loading || doorTrip) ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}`}
          >
            {loading && <RouteDetailsSkeleton />}
            {doorTrip && displayedRoute && !loading && (
              <div ref={resultRef} tabIndex={-1} className="min-w-0 scroll-mt-20 space-y-4 focus:outline-none">
                {localResult && (
                  <p role="status" className="text-sm text-ink-600">
                    {t("offline.localResult")}
                  </p>
                )}
                <DoorJourneySummary options={options} active={optionIndex} select={setOptionIndex}>
                  {routeToSave && (
                    <button
                      type="button"
                      className={resultActionClass}
                      aria-pressed={isSaved}
                      disabled={!personalizationReady || isSaved}
                      onClick={() => saveRoute(routeToSave)}
                    >
                      <Bookmark size={14} fill={isSaved ? "currentColor" : "none"} aria-hidden="true" />
                      {t(isSaved ? "personal.saved" : "personal.saveRoute")}
                    </button>
                  )}
                  <button type="button" className={resultActionClass} onClick={() => runJourney(to, from)}>
                    <ArrowRightLeft size={14} aria-hidden="true" /> {t("personal.reverseJourney")}
                  </button>
                  {selectedSource && selectedDest && (
                    <button type="button" onClick={share} className={resultActionClass}>
                      {copied ? <Check size={14} className="text-go-600" /> : <Share2 size={14} strokeWidth={1.75} />}
                      {copied ? t("routes.copied") : t("routes.share")}
                    </button>
                  )}
                </DoorJourneySummary>
                {doorTrip.nextTrains ? (
                  <NextTrainsCard data={doorTrip.nextTrains} />
                ) : selectedSource && selectedDest && doorTrip.availability !== "future" ? (
                  <details className="rounded-lg border border-line-200 bg-surface-1 px-4 py-3 text-sm">
                    <summary className="cursor-pointer font-semibold text-ink-900">{t("routes.freqTitle")}</summary>
                    <ul className="mt-2 space-y-1.5 text-ink-600">
                      {[...new Set(doorTrip.legs.map((leg) => leg.line))].map((name) => (
                        <li key={name}>
                          <span className="font-medium text-ink-900">{lineName(name)}. </span>
                          {t(LINE_FREQUENCY[lineByName[name]!.id])}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            )}
            {hasShortcuts && (
              <aside
                aria-label={t("personal.journeyShortcuts")}
                className="min-w-0 rounded-lg border border-line-200 bg-surface-1"
              >
                <h2 className="border-b border-line-200 px-4 py-3 text-base font-semibold">{t("personal.journeyShortcuts")}</h2>
                <div className="space-y-4 p-4">
                  {commute && (
                    <div>
                      <p className="mb-2 text-sm text-ink-600">
                        {localName(commute.from)} → {localName(commute.to)}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={resultActionClass}
                          disabled={loading}
                          onClick={() => runStations(commute)}
                        >
                          {t("personal.homeToWork")}
                        </button>
                        <button
                          type="button"
                          className={resultActionClass}
                          disabled={loading}
                          onClick={() => runStations({ from: commute.to, to: commute.from })}
                        >
                          {t("personal.workToHome")}
                        </button>
                      </div>
                    </div>
                  )}
                  <SavedRoutes routes={personalization.routes} run={runStations} disabled={loading} />
                  {recent.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-600">
                        <History size={14} strokeWidth={1.75} /> {t("common.recent")}
                      </span>
                      {recent.map((j) => (
                        <button
                          key={`${j.from}>${j.to}`}
                          type="button"
                          disabled={loading}
                          onClick={() => runStations(j)}
                          className="min-h-9 rounded-md border border-line-200 bg-surface-0 px-3 py-1 text-xs font-medium text-ink-900 transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
                        >
                          {localName(j.from)} → {localName(j.to)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            )}
          </div>
        )}

        {doorTrip && displayedRoute && !loading && (
          <div className="mt-4">
            {/* Map and Route Display */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Map */}
              <div className="rounded-lg border border-line-200 bg-surface-1 overflow-hidden flex flex-col h-[500px]">
                <div className="border-b border-line-200 px-4 py-3 bg-surface-0 flex items-center gap-2">
                  <Map size={16} className="text-ink-900" />
                  <h3 className="font-sans font-semibold text-sm text-ink-900">{t("routes.map")}</h3>
                </div>
                {hasWalkingConnection && (
                  <p className="flex items-center gap-2 border-b border-line-200 px-4 py-2 text-xs text-ink-600">
                    <span className="w-5 shrink-0 border-t-2 border-dotted border-current" aria-hidden="true" />
                    {t("door.walkConnector")}
                  </p>
                )}
                <div className="flex-1 w-full relative">
                  {!online || localResult ? (
                    <NetworkMap selected={null} route={displayedRoute} />
                  ) : (
                    Object.keys(stationCoords).length > 0 && (
                      <MapContainer
                        center={MAP_CENTER}
                        zoom={11}
                        style={{ height: "100%", width: "100%", zIndex: 0 }}
                        scrollWheelZoom={true}
                      >
                        <BaseTiles />
                        <FitNetworkBounds bounds={networkBounds} />
                        <FitRouteBounds bounds={routeBounds} />

                        {/* All metro lines (light) */}
                        {allMetroLines.map((line, idx) => (
                          <Polyline
                            key={`line-${idx}`}
                            positions={line.coords}
                            pathOptions={{
                              color: line.color,
                              weight: 3,
                              opacity: line.wip ? 0.45 : 0.3,
                              dashArray: line.wip ? "8 8" : undefined,
                            }}
                          />
                        ))}

                        {/* Selected route (highlight) */}
                        {routePolyline.length > 1 && (
                          <>
                            <Polyline
                              positions={routePolyline}
                              pathOptions={{
                                color: palette.route,
                                weight: 6,
                                opacity: 0.8,
                              }}
                            />
                            <RouteTrain path={routePolyline} />
                          </>
                        )}

                        {[
                          {
                            name: t("door.startPin"),
                            path: accessGeometry,
                            point: accessGeometry?.[0],
                            fallback: doorTrip.access?.connection,
                          },
                          {
                            name: t("routes.destination"),
                            path: egressGeometry,
                            point: egressGeometry?.at(-1),
                            fallback: doorTrip.egress?.connection,
                          },
                        ].map(
                          ({ name, path, point, fallback }) =>
                            path &&
                            point && (
                              <Fragment key={name}>
                                <Polyline
                                  positions={path}
                                  pathOptions={{ color: palette.ink, weight: 3, dashArray: fallback ? "1 7" : "5 7" }}
                                />
                                <Marker position={point} title={name} icon={createRingIcon(palette.ink, palette.route, [13, 13])}>
                                  <Tooltip className="station-tooltip">{name}</Tooltip>
                                </Marker>
                              </Fragment>
                            ),
                        )}

                        {/* All stations */}
                        {Object.entries(stationCoords).map(([name, coords]) => {
                          const isInRoute = displayedRoute.includes(name)
                          const isSource = name === displayedRoute[0]
                          const isDest = name === displayedRoute.at(-1)
                          const isInterchange = doorTrip.trains.slice(1).some((leg) => leg.from === name)

                          const stationBorderColor = getStationColor(name)
                          const showPermanentLabel = isSource || isDest || isInterchange

                          if (isSource) {
                            return (
                              <Marker key={name} position={coords} icon={createRingIcon(palette.ink, palette.fill, [14, 14])}>
                                <Tooltip className="station-tooltip" direction="top" offset={[0, -10]} opacity={1} permanent>
                                  <span className="font-sans font-semibold">{localName(name)}</span>
                                </Tooltip>
                              </Marker>
                            )
                          }
                          if (isDest) {
                            return (
                              <Marker key={name} position={coords} icon={createRingIcon(palette.route, palette.fill, [14, 14])}>
                                <Tooltip className="station-tooltip" direction="top" offset={[0, -10]} opacity={1} permanent>
                                  <span className="font-sans font-semibold">{localName(name)}</span>
                                </Tooltip>
                              </Marker>
                            )
                          }
                          if (isInRoute) {
                            return (
                              <Marker
                                key={name}
                                position={coords}
                                icon={createRingIcon(stationBorderColor, palette.fill, [10, 10], 2)}
                              >
                                {showPermanentLabel ? (
                                  <Tooltip className="station-tooltip" direction="top" offset={[0, -10]} opacity={1} permanent>
                                    <span className="font-sans">{localName(name)}</span>
                                  </Tooltip>
                                ) : (
                                  <Tooltip className="station-tooltip" direction="top" offset={[0, -10]} opacity={0.9}>
                                    <span className="font-sans">{localName(name)}</span>
                                  </Tooltip>
                                )}
                              </Marker>
                            )
                          }
                          return (
                            <Marker
                              key={name}
                              position={coords}
                              icon={createRingIcon(stationBorderColor, palette.fill, [8, 8], 2)}
                            >
                              <Tooltip className="station-tooltip" direction="top" offset={[0, -8]} opacity={0.9}>
                                <span className="font-sans text-xs">{localName(name)}</span>
                              </Tooltip>
                            </Marker>
                          )
                        })}
                      </MapContainer>
                    )
                  )}
                </div>
              </div>

              {/* Route Details */}
              <div className="rounded-lg border border-line-200 bg-surface-1 overflow-hidden flex flex-col h-[500px]">
                <div className="border-b border-line-200 px-4 py-3 bg-surface-0 flex items-center gap-2">
                  <TrainFront size={16} className="text-ink-900" />
                  <h3 className="font-sans font-semibold text-sm text-ink-900">{t("routes.allStops")}</h3>
                </div>
                <ol className="flex-1 overflow-y-auto p-5 hide-scrollbar">
                  {displayedRoute.map((station, index) => {
                    const isFirst = index === 0
                    const isLast = index === displayedRoute.length - 1
                    const isInterchange = doorTrip.trains.slice(1).some((leg) => leg.from === station)
                    const note = stationNote(index)
                    const color = getStationColor(station)
                    return (
                      <li key={station} className="relative flex gap-4 pb-5 last:pb-0">
                        {!isLast && <span className="absolute left-[7px] top-4 h-full w-0.5 bg-line-200" aria-hidden="true" />}
                        <span
                          className="relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-[3px] bg-surface-1"
                          style={{ borderColor: isFirst || isLast ? palette.route : color }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div
                            className={`font-sans text-sm text-ink-900 ${isFirst || isLast || isInterchange ? "font-semibold" : ""}`}
                          >
                            {localName(station)}
                          </div>
                          {isFirst && note && <div className="text-xs text-ink-600">{note}</div>}
                          {isLast && <div className="text-xs text-ink-600">{t("routes.destination")}</div>}
                          {isInterchange && note && <div className="text-xs font-medium text-accent">{note}</div>}
                          {stationStatus(station) !== "operational" && (
                            <div className="text-xs font-medium text-alert-600">{t(`status.${stationStatus(station)}`)}</div>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default RoutesInfo
