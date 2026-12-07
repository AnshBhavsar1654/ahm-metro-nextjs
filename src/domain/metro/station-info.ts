import { getAllStations, getFare, isOperational, resolveStation, stationStatus, UNDER_CONSTRUCTION } from "./network"
import { departures, istNow, type StationTime } from "./timetable"
import type { StationDepartures } from "@/lib/types"

type FareError = { error: string }

/** POST /api/fare */
export function farePayload(source: string, destination: string): FareError | { fare: number | null } {
  const [src, dst] = [resolveStation(source), resolveStation(destination)]
  if (!src || !dst) return { error: "Unknown source or destination station" }
  for (const name of [src, dst]) {
    if (stationStatus(name) === UNDER_CONSTRUCTION) return { error: `${name} station is under construction and not open yet` }
  }
  return { fare: getFare(src, dst) } // null when a station is work in progress
}

/** GET /api/fares/from: fare from one station to every other station, for the station panel's fare table. */
export function faresFrom(station: string): FareError | { station: string; fare: number | null }[] {
  const source = resolveStation(station)
  if (!source) return { error: "Unknown station" }
  if (!isOperational(source)) return []
  return getAllStations()
    .filter((s) => s !== source)
    .map((s) => ({ station: s, fare: getFare(source, s) }))
}

/** GET /api/departures: next timetabled trains. `directions` is empty for stations the timetable doesn't cover. */
export function stationDepartures(station: string, now: StationTime = istNow()): StationDepartures | FareError {
  const name = resolveStation(station)
  if (!name) return { error: "Unknown station" }
  if (!isOperational(name)) {
    return { station: name, status: stationStatus(name), directions: [], source: null }
  }
  return departures(name, now) ?? { station: name, status: "operational", directions: [], source: null }
}
