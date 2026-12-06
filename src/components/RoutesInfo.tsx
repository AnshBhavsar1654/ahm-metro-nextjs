"use client"

import { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { MapContainer, Marker, Polyline, Tooltip, useMap } from "react-leaflet"
import L from "leaflet"
import "leaflet/dist/leaflet.css"
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png"
import markerIcon from "leaflet/dist/images/marker-icon.png"
import markerShadow from "leaflet/dist/images/marker-shadow.png"
import { useSearchParams } from "@/lib/router"
import { Route, TrainFront, Banknote, Map, ArrowRightLeft, Clock, Share2, Check, History } from "lucide-react"
import PageHeader from "./PageHeader"
import BaseTiles from "./BaseTiles"
import RouteTrain from "./RouteTrain"
import DoorJourneySummary from "./DoorJourneySummary"
import { JourneyLocationInput, resolveJourneyInput, stationInput } from "./JourneyLocationInput"
import { RouteDetailsSkeleton } from "./Skeleton"
import { API_URL } from "@/lib/api"
import { LINES, lineColor, type Line } from "@/lib/lines"
import { ALL_STATIONS, LINE_FREQUENCY, LINE_STATIONS, stationStatus } from "@/lib/network"
import { JourneyLegs, NextTrainsCard, OtherRoutes } from "./JourneySummary"
import { loadRecent, saveRecent } from "@/lib/recent"
import { useI18n } from "@/i18n"
import { useTheme, mapPalette } from "@/lib/theme"
import type { Alternative, JourneyTrains, Leg, LineTrack } from "@/lib/types"
import type { DoorJourney } from "@/lib/journey"
import { clearJourney, peekJourney } from "@/lib/journey-handoff"

const lineByName: Record<string, Line> = Object.fromEntries(LINES.map((l) => [l.name, l]))
const metroLines: Record<string, string[]> = Object.fromEntries(LINES.map((l) => [l.name, LINE_STATIONS[l.id]]))

// Leaflet guesses its marker images' URLs from its CSS; point it at the bundled files instead.
delete (L.Icon.Default.prototype as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({ iconRetinaUrl: markerIcon2x.src, iconUrl: markerIcon.src, shadowUrl: markerShadow.src })

type LatLng = [number, number]

type Journey = {
  route: string[]
  interchanges: string[]
  instructions: string[]
  fare: number | null
  distance: number
  legs: Leg[]
  minutes: number | null
  through: boolean
  nextTrains: JourneyTrains | null
  notOpen: Record<string, string>
  geometry: LatLng[]
  alternatives: Alternative[]
}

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
  const [copied, setCopied] = useState(false)
  const { theme } = useTheme()
  const { t, station: localName, line: lineName } = useI18n()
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
  const [routeDetails, setRouteDetails] = useState<Journey | null>(null)
  const [options, setOptions] = useState<DoorJourney[]>([])
  const [optionIndex, setOptionIndex] = useState(0)
  const doorTrip = options[optionIndex]
  const displayedRoute = doorTrip?.route ?? routeDetails?.route
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const submitting = useRef(false)
  const resultRef = useRef<HTMLDivElement>(null)
  const clearResults = () => {
    setOptions([])
    setRouteDetails(null)
    setError("")
  }

  const getStationColor = (stationName: string) => {
    for (const [lineName, stationList] of Object.entries(metroLines)) {
      if (stationList.includes(stationName)) {
        return lineColor(lineByName[lineName]!, theme)
      }
    }
    return palette.neutral
  }

  useEffect(() => {
    const getJson = async (path: string) => {
      const res = await fetch(`${API_URL}${path}`)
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
      .catch((err) => console.error("Failed to load station coordinates:", err))

    // If the track geometry can't be loaded, lines are drawn as straight segments between stations.
    getJson("/api/lines")
      .then((data) => setLineTracks(Array.isArray(data) ? data : []))
      .catch(() => setLineTracks([]))
  }, [])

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

  const runRecent = (from: string, to: string) => {
    setFrom(stationInput(from))
    setTo(stationInput(to))
    setPendingRun({ from, to })
  }

  const swapStations = () => {
    setFrom(to)
    setTo(from)
    clearResults()
  }

  // What to do at a station on the route: which line to take at the start, and what happens at a line change.
  const stationNote = (index: number) => {
    const legs = routeDetails?.legs || []
    if (index === 0 && legs[0]) return t("routes.start", { line: lineName(legs[0].line) })
    const name = routeDetails?.route?.[index]
    const k = legs.findIndex((leg, i) => i < legs.length - 1 && leg.to === name)
    if (k < 0) return ""
    const next = legs[k + 1]!
    return legs[k]!.stay_on_train
      ? t("journey.stay", { station: localName(name!), line: lineName(next.line) })
      : t("routes.changeFrom", { from: lineName(legs[k]!.line), to: lineName(next.line) })
  }

  const handleProceed = useCallback(async () => {
    if (submitting.current) return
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
    setRouteDetails(null)
    setOptions([])
    setOptionIndex(0)

    const post = async (path: string, payload: unknown) => {
      const res = await fetch(`${API_URL}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || "error.generic")
      return body
    }

    try {
      if (!selectedSource || !selectedDest) {
        const points = await Promise.all([resolveJourneyInput(from), resolveJourneyInput(to)])
        const result = (await post("/api/journey", { from: points[0], to: points[1] })) as {
          options: DoorJourney[]
          status: string
        }
        if (!result.options.length) {
          setError(result.status === "noStations" ? "door.noStations" : "door.noService")
          return
        }
        setOptions(result.options)
        setParams({}, { replace: true })
        return
      }
      const endpoints = { source: selectedSource, destination: selectedDest }
      const [routeData, fareData] = await Promise.all([post("/api/route", endpoints), post("/api/fare", endpoints)])
      setRouteDetails({
        route: routeData.route || [],
        interchanges: routeData.interchanges || [],
        instructions: routeData.instructions || [],
        fare: fareData.fare ?? null,
        distance: routeData.distance || 0,
        legs: routeData.legs || [],
        minutes: routeData.duration_minutes ?? null,
        through: Boolean(routeData.through_service),
        nextTrains: routeData.next_trains || null,
        notOpen: routeData.not_operational || {},
        geometry: routeData.geometry || [],
        alternatives: routeData.alternatives || [],
      })
      setRecent(saveRecent(selectedSource, selectedDest))
      setParams({ from: selectedSource, to: selectedDest }, { replace: true })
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
  }, [from, to, selectedSource, selectedDest, setParams])

  // Arriving from the home planner, a shared link or a recent journey: run the search straight away.
  const autoRan = useRef(false)
  const [pendingRun, setPendingRun] = useState<{ from: string; to: string } | null>(null)
  useEffect(() => {
    if (pendingRun && selectedSource === pendingRun.from && selectedDest === pendingRun.to) {
      setPendingRun(null)
      handleProceed()
    }
  }, [pendingRun, selectedSource, selectedDest, handleProceed])
  useEffect(() => {
    if (!autoRan.current && prefill?.from.text && prefill?.to.text) {
      autoRan.current = true
      handleProceed()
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
    if (doorTrip) return doorTrip.geometry
    if (routeDetails && routeDetails.geometry.length > 1) return routeDetails.geometry
    if (!routeDetails || !routeDetails.route || Object.keys(stationCoords).length === 0) return []
    return routeDetails.route.map((station) => stationCoords[station]).filter((coord): coord is LatLng => coord !== undefined)
  }, [doorTrip, routeDetails, stationCoords])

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
    return L.latLngBounds([...routePolyline, ...(doorTrip?.access?.path ?? []), ...(doorTrip?.egress?.path ?? [])])
  }, [doorTrip, routePolyline])

  return (
    <div className="bg-surface-0 min-h-screen pb-10">
      <PageHeader title={t("routes.title")} subtitle={t("door.subtitle")} />

      <div className="mx-auto max-w-7xl px-5 mt-6">
        {/* Form Card */}
        <div className="rounded-lg bg-surface-1 border border-line-200 p-6">
          {recent.length > 0 && (
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-600">
                <History size={14} strokeWidth={1.75} /> {t("common.recent")}
              </span>
              {recent.map((j) => (
                <button
                  key={`${j.from}>${j.to}`}
                  type="button"
                  disabled={loading}
                  onClick={() => runRecent(j.from, j.to)}
                  className="rounded-full border border-line-200 bg-surface-0 px-3 py-1 text-xs font-medium text-ink-900 transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
                >
                  {localName(j.from)} → {localName(j.to)}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void handleProceed()
            }}
          >
            <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
              <JourneyLocationInput
                label={t("common.from")}
                value={from}
                onChange={(value) => {
                  setFrom(value)
                  clearResults()
                }}
                stations={ALL_STATIONS}
                disabled={loading}
                allowFutureStations
              />
              <button
                type="button"
                onClick={swapStations}
                disabled={loading}
                aria-label={t("routes.swap")}
                className="justify-self-end inline-flex h-11 w-11 items-center justify-center rounded-md border border-line-200 bg-surface-0 text-ink-900 hover:bg-line-100 focus-visible:outline focus-visible:outline-accent sm:mb-0.5"
              >
                <ArrowRightLeft strokeWidth={1.5} size={18} aria-hidden="true" />
              </button>
              <JourneyLocationInput
                label={t("common.to")}
                value={to}
                onChange={(value) => {
                  setTo(value)
                  clearResults()
                }}
                stations={ALL_STATIONS}
                disabled={loading}
                allowFutureStations
              />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-ink-600">{t("door.inputHint")}</p>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-navy-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-navy-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 sm:w-auto"
              >
                <Route size={16} aria-hidden="true" /> {t(loading ? "door.planning" : "door.find")}
              </button>
            </div>
          </form>

          {error && (
            <div role="alert" className="mt-5 rounded-md border-l-4 border-alert-600 bg-surface-0 px-4 py-3 text-sm text-ink-900">
              {showError(error)}
            </div>
          )}
        </div>

        {loading && (
          <div className="mt-6">
            <RouteDetailsSkeleton />
          </div>
        )}

        {displayedRoute && !loading && (
          <div ref={resultRef} tabIndex={-1} className="mt-6 space-y-6 outline-none">
            {doorTrip && <DoorJourneySummary options={options} active={optionIndex} select={setOptionIndex} />}
            {routeDetails && (
              <>
                {/* Route Summary Cards */}
                <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      label: t("routes.fare"),
                      icon: Banknote,
                      value: routeDetails.fare != null ? `₹${routeDetails.fare}` : "—",
                      note: Object.values(routeDetails.notOpen).includes("work in progress")
                        ? t("routes.fareWip")
                        : t("routes.fareNote"),
                    },
                    {
                      label: t("routes.time"),
                      icon: Clock,
                      value: routeDetails.minutes != null ? `≈ ${routeDetails.minutes} ${t("unit.min")}` : "—",
                      note: t("routes.timeNote"),
                    },
                    {
                      label: t("routes.stations"),
                      icon: TrainFront,
                      value: routeDetails.route.length,
                      note:
                        typeof routeDetails.distance === "number"
                          ? `${routeDetails.distance.toFixed(1)} ${t("unit.km")}`
                          : routeDetails.distance,
                    },
                    {
                      label: t("routes.changes"),
                      icon: ArrowRightLeft,
                      value: routeDetails.legs.filter((l, i) => i < routeDetails.legs.length - 1 && !l.stay_on_train).length,
                      note: (() => {
                        const changeTrains = routeDetails.legs
                          .filter((l, i) => i < routeDetails.legs.length - 1 && !l.stay_on_train)
                          .map((l) => l.to)
                        if (changeTrains.length)
                          return t("routes.changeTrains", { stations: changeTrains.map(localName).join(", ") })
                        return routeDetails.legs.length > 1 ? t("routes.through") : t("routes.sameLine")
                      })(),
                    },
                  ].map(({ label, icon: Icon, value, note }) => (
                    <div key={label} className="rounded-lg border border-line-200 bg-surface-1 p-4 sm:p-5">
                      <div className="flex items-center justify-between">
                        <div className="font-sans text-xs font-medium text-ink-600">{label}</div>
                        <Icon className="text-ink-600" strokeWidth={1.5} size={18} />
                      </div>
                      <div className="mt-1 font-mono text-2xl text-accent tabular-nums">{value}</div>
                      <div className="mt-1 text-xs text-ink-600">{note}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-lg border border-line-200 bg-surface-1">
                    <div className="flex items-center justify-between gap-2 border-b border-line-200 bg-surface-0 px-4 py-3">
                      <h3 className="flex items-center gap-2 font-sans text-sm font-semibold text-ink-900">
                        <Route size={16} /> {t("routes.how")}
                      </h3>
                      <button
                        type="button"
                        onClick={share}
                        className="inline-flex items-center gap-1.5 rounded-md border border-line-200 bg-surface-1 px-2.5 py-1 text-xs font-semibold text-ink-900 transition hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        {copied ? <Check size={14} className="text-go-600" /> : <Share2 size={14} strokeWidth={1.75} />}
                        {copied ? t("routes.copied") : t("routes.share")}
                      </button>
                    </div>
                    <div className="p-4">
                      <JourneyLegs legs={routeDetails.legs} />
                      {routeDetails.alternatives.length > 0 && <OtherRoutes routes={routeDetails.alternatives} />}
                    </div>
                  </div>
                  {Object.values(routeDetails.notOpen).includes("work in progress") ? (
                    <div className="rounded-lg border border-line-200 border-l-4 border-l-alert-600 bg-surface-1 p-5 text-sm text-ink-900">
                      <div className="mb-2 flex items-center gap-2 font-semibold">
                        <Clock size={16} /> {t("status.wip")}
                      </div>
                      {t("routes.wipText", {
                        stations: Object.entries(routeDetails.notOpen)
                          .filter(([, status]) => status === "work in progress")
                          .map(([name]) => localName(name))
                          .join(", "),
                      })}
                    </div>
                  ) : routeDetails.nextTrains ? (
                    <NextTrainsCard data={routeDetails.nextTrains} />
                  ) : (
                    <div className="rounded-lg border border-line-200 bg-surface-1 p-5 text-sm text-ink-600">
                      <div className="mb-2 flex items-center gap-2 font-semibold text-ink-900">
                        <Clock size={16} /> {t("routes.freqTitle")}
                      </div>
                      <ul className="space-y-1.5">
                        {[...new Set(routeDetails.legs.map((leg) => leg.line))].map((name) => (
                          <li key={name}>
                            <span className="font-medium text-ink-900">{lineName(name)}. </span>
                            {t(LINE_FREQUENCY[lineByName[name]!.id])}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Map and Route Display */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Map */}
              <div className="rounded-lg border border-line-200 bg-surface-1 overflow-hidden flex flex-col h-[500px]">
                <div className="border-b border-line-200 px-4 py-3 bg-surface-0 flex items-center gap-2">
                  <Map size={16} className="text-ink-900" />
                  <h3 className="font-sans font-semibold text-sm text-ink-900">{t("routes.map")}</h3>
                </div>
                <div className="flex-1 w-full relative">
                  {Object.keys(stationCoords).length > 0 && (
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

                      {[doorTrip?.access?.path, doorTrip?.egress?.path].map(
                        (path, index) =>
                          path && (
                            <Polyline
                              key={index}
                              positions={path}
                              pathOptions={{ color: palette.ink, weight: 3, dashArray: "5 7" }}
                            />
                          ),
                      )}

                      {/* All stations */}
                      {Object.entries(stationCoords).map(([name, coords]) => {
                        const isInRoute = displayedRoute.includes(name)
                        const isSource = name === displayedRoute[0]
                        const isDest = name === displayedRoute.at(-1)
                        const isInterchange = doorTrip
                          ? doorTrip.trains.slice(1).some((leg) => leg.from === name)
                          : routeDetails?.interchanges.includes(name)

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
                          <Marker key={name} position={coords} icon={createRingIcon(stationBorderColor, palette.fill, [8, 8], 2)}>
                            <Tooltip className="station-tooltip" direction="top" offset={[0, -8]} opacity={0.9}>
                              <span className="font-sans text-xs">{localName(name)}</span>
                            </Tooltip>
                          </Marker>
                        )
                      })}
                    </MapContainer>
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
                    const isInterchange = doorTrip
                      ? doorTrip.trains.slice(1).some((leg) => leg.from === station)
                      : routeDetails?.interchanges.includes(station)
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
