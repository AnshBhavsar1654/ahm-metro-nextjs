"use client"

import { useEffect, useId, useState, type KeyboardEvent } from "react"
import { LocateFixed, MapPin, TrainFront, X } from "lucide-react"
import { useI18n } from "@/i18n"
import { API_URL } from "@/lib/api"
import type { JourneyPoint, PlaceSuggestion } from "@/lib/journey"
import { stationStatus } from "@/lib/network"
import { searchJourneyPlaces } from "@/lib/place-search"
import { normalizeMapsLink } from "@/lib/maps-link"
import { usePersonalization } from "@/lib/personalization"

export type JourneyInputValue = { text: string; point?: JourneyPoint }

export function stationInput(name: string): JourneyInputValue {
  return name ? { text: name, point: { kind: "station", name } } : { text: "" }
}

type MapsPlace = { point: JourneyPoint; name?: string }
const pendingMapsLinks = new Map<string, Promise<MapsPlace>>()

function resolveMapsLink(url: string): Promise<MapsPlace> {
  const pending = pendingMapsLinks.get(url)
  if (pending) return pending
  const request = fetch(`${API_URL}/api/location/resolve-google-maps`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  })
    .then(async (response): Promise<MapsPlace> => {
      if (!response.ok) throw new Error("door.invalidLink")
      const { latitude, longitude, resolved_url } = await response.json()
      let name: string | undefined
      try {
        const slug = new URL(resolved_url).pathname.match(/^\/maps\/place\/([^/]+)/)?.[1]
        if (slug) name = decodeURIComponent(slug.replaceAll("+", " ")).trim()
      } catch {
        // A label is optional for dropped pins and links with invalid URL escapes.
      }
      return { point: { kind: "location", latitude, longitude }, name }
    })
    .finally(() => pendingMapsLinks.delete(url))
  pendingMapsLinks.set(url, request)
  return request
}

export async function resolveJourneyInput(
  value: JourneyInputValue,
  mapsPlaceLabel: string,
): Promise<JourneyInputValue & { point: JourneyPoint }> {
  if (value.point) return { text: value.text, point: value.point }
  const link = normalizeMapsLink(value.text)
  if (!link) throw new Error("door.chooseResult")
  const { point, name } = await resolveMapsLink(link)
  return { text: name || mapsPlaceLabel, point }
}

type Choice = { label: string; detail: string; point: JourneyPoint }

export function JourneyLocationInput({
  label,
  value,
  onChange,
  stations,
  disabled,
  allowFutureStations = false,
  includeClosedStations = false,
  stationOnly = false,
  showShortcuts = !stationOnly,
}: {
  label: string
  value: JourneyInputValue
  onChange: (value: JourneyInputValue) => void
  stations: string[]
  disabled?: boolean
  allowFutureStations?: boolean
  includeClosedStations?: boolean
  stationOnly?: boolean
  showShortcuts?: boolean
}) {
  const id = useId()
  const { t, lang, station } = useI18n()
  const { data } = usePersonalization()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState(false)
  const [failedLink, setFailedLink] = useState<string | null>(null)
  const [pasteCount, setPasteCount] = useState(0)
  const [search, setSearch] = useState<{ query: string; places: PlaceSuggestion[]; failed: boolean } | null>(null)
  const query = value.text.trim()
  const link = value.point || stationOnly ? null : normalizeMapsLink(query)
  const show = open && !value.point && !link
  const shouldSearch = !stationOnly && show && query.length >= 3
  const placeResults = search?.query === query ? search : null
  const activeId = show && active >= 0 ? `${id}-choice-${active}` : undefined
  const mapsPlaceLabel = t("near.mapsPlace")

  useEffect(() => {
    if (!link || disabled) return
    let cancelled = false
    const timer = setTimeout(() => {
      resolveMapsLink(link)
        .then(({ name, point }) => {
          if (!cancelled) onChange({ text: name || mapsPlaceLabel, point })
        })
        .catch(() => {
          if (!cancelled) setFailedLink(link)
        })
    }, 300)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [link, disabled, mapsPlaceLabel, onChange, pasteCount])

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" })
  }, [activeId])

  useEffect(() => {
    if (!shouldSearch) return
    const controller = new AbortController()
    const timeout = setTimeout(async () => {
      try {
        const places = await searchJourneyPlaces(query, lang, controller.signal)
        if (!controller.signal.aborted) setSearch({ query, places, failed: false })
      } catch {
        if (!controller.signal.aborted) setSearch({ query, places: [], failed: true })
      }
    }, 425)
    return () => {
      clearTimeout(timeout)
      controller.abort()
    }
  }, [shouldSearch, query, lang])

  const shortcuts = new Map<string, string>()
  if (showShortcuts) {
    if (data.home) shortcuts.set(data.home, t("personal.home"))
    if (data.work) shortcuts.set(data.work, t("personal.work"))
    for (const name of data.favourites) {
      if (!shortcuts.has(name)) shortcuts.set(name, t("personal.favourite"))
    }
  }
  const stationChoices = [...new Set([...Array.from(shortcuts.keys()).filter((name) => stations.includes(name)), ...stations])]
    .filter((name) => {
      const status = stationStatus(name)
      return (
        (includeClosedStations || status === "operational" || (allowFutureStations && status === "wip")) &&
        (!query ||
          [name, station(name), shortcuts.get(name) ?? ""].some((text) =>
            text.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
          ))
      )
    })
    .slice(0, query ? 4 : 6)
    .map((name): Choice => ({
      label: station(name),
      detail:
        stationStatus(name) === "operational"
          ? (shortcuts.get(name) ?? t("door.metroStation"))
          : t(`status.${stationStatus(name)}`),
      point: { kind: "station", name },
    }))
  const choices: Choice[] = [
    ...stationChoices,
    ...(placeResults?.places ?? []).map((place): Choice => ({
      label: place.name,
      detail: place.address,
      point: { kind: "location", latitude: place.latitude, longitude: place.longitude },
    })),
  ]

  function choose(choice: Choice) {
    onChange({ text: choice.label, point: choice.point })
    setOpen(false)
    setActive(-1)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false)
      return
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && choices.length) {
      event.preventDefault()
      setOpen(true)
      setActive((index) =>
        event.key === "ArrowDown" ? (index + 1) % choices.length : index <= 0 ? choices.length - 1 : index - 1,
      )
    } else if (event.key === "Enter" && show) {
      const choice =
        choices[active] ??
        stationChoices.find(
          ({ label, point }) =>
            label.toLocaleLowerCase() === query.toLocaleLowerCase() ||
            (point.kind === "station" &&
              [point.name, shortcuts.get(point.name)].some((name) => name?.toLocaleLowerCase() === query.toLocaleLowerCase())),
        )
      if (!choice) return
      event.preventDefault()
      choose(choice)
    }
  }

  function useLocation() {
    setOpen(false)
    setLocationError(false)
    if (!navigator.geolocation) {
      setLocationError(true)
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onChange({
          text: "Current location",
          point: { kind: "location", latitude: coords.latitude, longitude: coords.longitude },
        })
        setLocating(false)
      },
      () => {
        setLocationError(true)
        setLocating(false)
      },
      { timeout: 9000, maximumAge: 30000 },
    )
  }

  return (
    <div className="relative min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <label htmlFor={id} className="text-sm font-semibold text-ink-900">
          {label}
        </label>
        {!stationOnly && (
          <button
            type="button"
            onClick={useLocation}
            disabled={disabled || locating}
            className="inline-flex min-h-8 items-center gap-1.5 rounded px-1 text-xs font-semibold text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
          >
            <LocateFixed size={14} aria-hidden="true" /> {t(locating ? "door.locating" : "door.useLocation")}
          </button>
        )}
      </div>
      <div className="flex min-h-12 items-center gap-2 rounded-md border border-outline bg-surface-0 px-3 focus-within:border-accent focus-within:ring-1 focus-within:ring-accent">
        {value.point?.kind === "station" ? (
          <TrainFront size={17} className="shrink-0 text-accent" aria-hidden="true" />
        ) : (
          <MapPin size={17} className="shrink-0 text-ink-600" aria-hidden="true" />
        )}
        <input
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={show && choices.length > 0}
          aria-controls={show && choices.length ? `${id}-results` : undefined}
          aria-activedescendant={show && choices[active] ? `${id}-choice-${active}` : undefined}
          autoComplete="off"
          disabled={disabled || locating}
          value={
            value.point?.kind === "station"
              ? station(value.point.name)
              : value.point && value.text === "Current location"
                ? t("door.currentLocation")
                : value.text
          }
          placeholder={t(stationOnly ? "personal.stationPlaceholder" : "door.placeholder")}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            if (stationOnly) return
            const pastedLink = normalizeMapsLink(event.clipboardData.getData("text/plain"))
            if (!pastedLink) return
            event.preventDefault()
            setFailedLink(null)
            setPasteCount((count) => count + 1)
            onChange({ text: pastedLink })
            setOpen(false)
            setLocationError(false)
          }}
          onChange={(event) => {
            setFailedLink(null)
            onChange({ text: event.target.value })
            setActive(-1)
            setOpen(true)
            setLocationError(false)
          }}
          className="w-full min-w-0 bg-transparent py-2.5 text-base text-ink-900 outline-none placeholder:text-ink-600"
        />
        {value.text && (
          <button
            type="button"
            aria-label={t("door.clear", { field: label })}
            disabled={disabled || locating}
            onClick={() => {
              onChange({ text: "" })
              document.getElementById(id)?.focus()
            }}
            className="-mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-ink-600 hover:text-ink-900 focus-visible:outline focus-visible:outline-accent"
          >
            <X size={16} />
          </button>
        )}
      </div>
      {link && !disabled && (
        <p
          role={failedLink === link ? "alert" : "status"}
          className={`mt-1.5 text-xs ${failedLink === link ? "text-alert-600" : "text-ink-600"}`}
        >
          {t(failedLink === link ? "door.invalidLink" : "door.resolvingLink")}
        </p>
      )}
      {locationError && (
        <p role="alert" className="mt-1.5 text-xs text-alert-600">
          {t("door.locationError")}
        </p>
      )}
      {stationOnly && show && query && !choices.length && (
        <p role="status" className="mt-1.5 text-xs text-ink-600">
          {t("personal.noStations")}
        </p>
      )}
      {show && (choices.length > 0 || shouldSearch) && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 rounded-md border border-line-200 bg-surface-1 shadow-lg">
          {!!choices.length && (
            <ul role="listbox" id={`${id}-results`} aria-label={t("door.suggestions")} className="max-h-64 overflow-auto py-1">
              {choices.map((choice, index) => (
                <li
                  key={
                    choice.point.kind === "station"
                      ? choice.point.name
                      : `${choice.point.latitude},${choice.point.longitude},${index}`
                  }
                  id={`${id}-choice-${index}`}
                  role="option"
                  aria-selected={active === index}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(choice)}
                  className={`flex cursor-pointer items-start gap-2 px-3 py-2 text-sm hover:bg-surface-0 ${active === index ? "bg-surface-0" : ""}`}
                >
                  {choice.point.kind === "station" ? (
                    <TrainFront size={16} className="mt-0.5 shrink-0" />
                  ) : (
                    <MapPin size={16} className="mt-0.5 shrink-0" />
                  )}
                  <span className="min-w-0">
                    <span className="block font-medium">{choice.label}</span>
                    {choice.detail && <span className="block text-xs text-ink-600">{choice.detail}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {shouldSearch && (
            <p role="status" className="px-3 py-2 text-xs text-ink-600">
              {!placeResults
                ? t("door.searching")
                : placeResults.failed
                  ? t("door.searchError")
                  : placeResults.places.length
                    ? t("door.placeAttribution")
                    : t("door.noPlaces")}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
