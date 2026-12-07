"use client"

import { useMemo, useSyncExternalStore } from "react"
import { z } from "zod"
import { ALL_STATIONS, isOperational, stationStatus } from "./network"
import type { DoorJourney } from "./journey"
import type { Journey } from "./recent"

export const TRAVEL_PREFERENCES = ["fastest", "fewerChanges", "lessWalking"] as const
export const ROUTE_NAME_MAX = 60

const KEY = "metro_personalization"
const CHANGE_EVENT = "metro-personalization-change"
const stations = new Set(ALL_STATIONS)
const station = z.string().refine((name) => stations.has(name))
const preference = z.enum(TRAVEL_PREFERENCES)
export type TravelPreference = z.infer<typeof preference>

const route = z.object({ from: station, to: station, name: z.string().trim().max(ROUTE_NAME_MAX) })
export type SavedRoute = z.infer<typeof route>

const estimate = z.object({
  from: station,
  to: station,
  minutes: z.number().nonnegative(),
  fare: z.number().nonnegative().nullable(),
  checkedAt: z.number().int().positive().max(8.64e15),
  rideOnly: z.boolean(),
})

const schema = z.object({
  version: z.literal(1),
  favourites: z.array(station.catch("")).catch([]),
  routes: z.array(route.nullable().catch(null)).catch([]),
  home: station.nullable().catch(null),
  work: station.nullable().catch(null),
  preference: preference.catch("fastest"),
  commuteEstimate: estimate.nullable().catch(null),
})

type Personalization = Omit<z.infer<typeof schema>, "routes"> & {
  routes: SavedRoute[]
}

const defaults: Personalization = {
  version: 1,
  favourites: [],
  routes: [],
  home: null,
  work: null,
  preference: "fastest",
  commuteEstimate: null,
}

export const sameJourney = (a: Journey, b: Journey) => a.from === b.from && a.to === b.to

export const canUseSavedStation = (name: string) => stations.has(name) && stationStatus(name) !== "construction"

function matchesCommute(data: Pick<Personalization, "home" | "work">, trip: Journey) {
  return trip.from !== trip.to && trip.from === data.home && trip.to === data.work
}

function decode(raw: string | null | undefined): Personalization {
  if (!raw) return defaults
  try {
    const parsed = schema.safeParse(JSON.parse(raw))
    if (!parsed.success) return defaults
    const { data } = parsed
    return {
      ...data,
      favourites: [...new Set(data.favourites.filter(Boolean))],
      routes: data.routes.filter((item): item is SavedRoute => item !== null && item.from !== item.to),
      commuteEstimate: data.commuteEstimate && matchesCommute(data, data.commuteEstimate) ? data.commuteEstimate : null,
    }
  } catch {
    return defaults
  }
}

// Keep shortcuts usable during this visit when the browser blocks writes.
let sessionValue: string | undefined

function read() {
  try {
    return sessionValue ?? window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) onChange()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

export function usePersonalization() {
  const raw = useSyncExternalStore(subscribe, read, () => undefined)
  const data = useMemo(() => decode(raw), [raw])
  return { data, ready: raw !== undefined }
}

export function travelPreference() {
  return decode(read()).preference
}

function update(change: (data: Personalization) => Personalization) {
  const current = decode(read())
  const next = change(current)
  if (next === current) return
  const raw = JSON.stringify(next)
  try {
    window.localStorage.setItem(KEY, raw)
    sessionValue = undefined
  } catch {
    sessionValue = raw
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function toggleFavourite(name: string) {
  if (!stations.has(name)) return
  update((data) => ({
    ...data,
    favourites: data.favourites.includes(name) ? data.favourites.filter((item) => item !== name) : [...data.favourites, name],
  }))
}

export function setCommuteStation(slot: "home" | "work", name: string | null) {
  if (name !== null && !(stations.has(name) && isOperational(name))) return
  update((data) => {
    if (data[slot] === name) return data
    return { ...data, [slot]: name, commuteEstimate: null }
  })
}

export function setTravelPreference(value: TravelPreference) {
  update((data) => ({ ...data, preference: value }))
}

export function saveRoute(journey: Journey, name = "") {
  if (!canUseSavedStation(journey.from) || !canUseSavedStation(journey.to) || journey.from === journey.to) return
  update((data) => {
    if (data.routes.some((item) => sameJourney(item, journey))) return data
    return { ...data, routes: [{ ...journey, name: name.trim().slice(0, ROUTE_NAME_MAX) }, ...data.routes] }
  })
}

export function renameRoute(journey: Journey, name: string) {
  update((data) => ({
    ...data,
    routes: data.routes.map((item) =>
      sameJourney(item, journey) ? { ...item, name: name.trim().slice(0, ROUTE_NAME_MAX) } : item,
    ),
  }))
}

export function removeRoute(journey: Journey) {
  update((data) => ({ ...data, routes: data.routes.filter((item) => !sameJourney(item, journey)) }))
}

export function recordCommuteEstimate(journey: Journey, trip: DoorJourney, checkedAt: number) {
  if (trip.availability === "future") return
  update((data) => {
    if (!matchesCommute(data, journey)) return data
    if (data.commuteEstimate && data.commuteEstimate.checkedAt > checkedAt) return data
    return {
      ...data,
      commuteEstimate: {
        ...journey,
        minutes: trip.total,
        fare: trip.fare,
        checkedAt,
        rideOnly: trip.availability === "noDeparture",
      },
    }
  })
}

export function preferredOptionIndex(options: DoorJourney[], value: TravelPreference) {
  const fastest = options[0]
  if (!fastest || value === "fastest") return 0

  // Only rank options with the same service availability as the default result.
  const walking = (trip: DoorJourney) => (trip.access?.minutes ?? 0) + (trip.egress?.minutes ?? 0)
  const score = value === "lessWalking" ? walking : (trip: DoorJourney) => trip.changes
  return options.reduce((best, trip, index) => {
    return trip.availability === fastest.availability && score(trip) < score(options[best]!) ? index : best
  }, 0)
}
