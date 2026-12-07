/**
 * Response bodies for the metro endpoints. The route handlers in src/app/api wrap these in HTTP; the
 * golden tests call them directly, so the tests cover exactly the code the endpoints run. A result with
 * `error` is returned as a 400.
 */
import { calculateRouteDetails } from "@/domain/metro/network"
import { istNow, journeyMinutes, journeyTrains, stayOnTrain, throughService, type StationTime } from "@/domain/metro/timetable"

export { farePayload, faresFrom, stationDepartures } from "@/domain/metro/station-info"

export type ApiError = { error: string }

export const isError = (result: unknown): result is ApiError =>
  typeof result === "object" && result !== null && !Array.isArray(result) && "error" in result

/** POST /api/route */
export function routePayload(source: string, destination: string, now: StationTime = istNow()) {
  if (!source.trim() || !destination.trim()) return { error: "Missing source or destination" }

  const result = calculateRouteDetails(source, destination)
  if (result.error) return { error: result.error }
  const stays = [...stayOnTrain(result.legs), false]
  return {
    route: result.route,
    interchanges: result.interchanges,
    distance: result.distance,
    instructions: result.instructions,
    geometry: result.geometry, // along the track, for drawing the journey
    legs: result.legs.map((leg, i) => ({ ...leg, stay_on_train: stays[i] })),
    duration_minutes: journeyMinutes(result.legs),
    through_service: throughService(result.legs),
    next_trains: journeyTrains(result.legs, now),
    // Stations on the route that aren't open yet, with their status (the planner flags them; no fare then).
    not_operational: result.not_operational,
    // Other reasonable routes when the network offers more than one (quickest first). Same fare: GMRC
    // charges by origin and destination.
    alternatives: (result.alternatives ?? []).map((alt) => ({
      route: alt.route,
      legs: alt.legs,
      interchanges: alt.interchanges,
      distance: alt.distance,
      duration_minutes: journeyMinutes(alt.legs),
    })),
  }
}
