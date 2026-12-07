import { totalTrainTime, type DoorJourney, type JourneyPoint, type WalkLeg } from "@/lib/journey"
import { journeyWalkCandidates, journeyWalkPath, type StationWithCoords } from "./locations"
import { findRoutes, getFare, isOperational, NETWORK, resolveStation } from "./network"
import { istNow } from "./timetable"
import { timeMetroRoute } from "./station-journey"

export { planStationJourney, timeMetroRoute } from "./station-journey"

type Candidate = { station: StationWithCoords; walk: WalkLeg | null }
type RankedJourney = Omit<DoorJourney, "reason">

async function candidates(point: JourneyPoint, towardsLocation: boolean): Promise<Candidate[]> {
  if (point.kind === "location") {
    return (await journeyWalkCandidates(point.latitude, point.longitude, towardsLocation)).map(({ station, ...walk }) => ({
      station,
      walk,
    }))
  }
  const name = resolveStation(point.name)
  if (!name || !isOperational(name)) return []
  const [latitude, longitude] = NETWORK.coords.get(name)!
  return [{ station: { name, latitude, longitude }, walk: null }]
}

const walking = (journey: RankedJourney) => (journey.access?.minutes ?? 0) + (journey.egress?.minutes ?? 0)

export function rankDoorJourneys(journeys: RankedJourney[]): DoorJourney[] {
  const ordered = [...journeys].sort((a, b) => a.total - b.total || a.changes - b.changes || walking(a) - walking(b))
  const best = ordered[0]
  if (!best) return []
  const options: DoorJourney[] = [{ ...best, reason: "fastest" }]
  const lessWalking = ordered.find((option) => walking(best) - walking(option) >= 2)
  if (lessWalking) options.push({ ...lessWalking, reason: "lessWalking" })
  const fewerChanges = ordered.find((option) => option !== lessWalking && option.changes < best.changes)
  if (fewerChanges) options.push({ ...fewerChanges, reason: "fewerChanges" })
  return options
}

export async function planDoorJourney(from: JourneyPoint, to: JourneyPoint, now = new Date()) {
  const [origins, destinations] = await Promise.all([candidates(from, false), candidates(to, true)])
  if (!origins.length || !destinations.length) return { options: [], status: "noStations" as const }
  const time = istNow(now)
  const start = time.hour * 60 + time.minute
  const day = new Date(now.getTime() + 330 * 60_000).getUTCDay()
  const choices: RankedJourney[] = []
  const estimates: RankedJourney[] = []
  const stations = new Map([...origins, ...destinations].map(({ station }) => [station.name, station]))

  for (const origin of origins) {
    for (const destination of destinations) {
      const boarding = origin.station.name
      const alighting = destination.station.name
      if (boarding === alighting) continue
      for (const route of findRoutes(boarding, alighting, 2)) {
        if (route.route.some((station) => !isOperational(station))) continue
        const departure = timeMetroRoute(route, start + (origin.walk?.minutes ?? 0), day)
        const trains = departure ?? timeMetroRoute(route, null, day)
        if (!trains?.length) continue
        const metroMinutes = totalTrainTime(trains)
        const option = {
          boarding,
          alighting,
          trains,
          access: origin.walk,
          egress: destination.walk,
          fare: getFare(boarding, alighting),
          changes: trains.length - 1,
          total: metroMinutes + (origin.walk?.minutes ?? 0) + (destination.walk?.minutes ?? 0),
          route: route.route,
          legs: route.legs,
          geometry: route.geometry,
          distance: route.distance,
        }
        if (departure) choices.push(option)
        else estimates.push({ ...option, availability: "noDeparture" })
      }
    }
  }

  // Only offer planning estimates when none of the trips can be boarded now.
  const options = rankDoorJourneys(choices.length ? choices : estimates)
  const paths = new Map<string, Promise<[number, number][] | null>>()
  async function withPath(walk: WalkLeg | null, point: JourneyPoint, name: string, reverse: boolean): Promise<WalkLeg | null> {
    if (!walk || point.kind === "station") return walk
    const station = stations.get(name)!
    if (!walk.estimated) {
      const key = `${reverse}:${name}`
      if (!paths.has(key)) paths.set(key, journeyWalkPath(point.latitude, point.longitude, station, reverse))
      const path = await paths.get(key)
      if (path && path.length > 1) return { ...walk, path }
    }
    const location: [number, number] = [point.latitude, point.longitude]
    const platform: [number, number] = [station.latitude, station.longitude]
    return { ...walk, connection: reverse ? [platform, location] : [location, platform] }
  }
  return {
    status: options.length ? ("ok" as const) : ("noService" as const),
    options: await Promise.all(
      options.map(async (option) => {
        const [access, egress] = await Promise.all([
          withPath(option.access, from, option.boarding, false),
          withPath(option.egress, to, option.alighting, true),
        ])
        return { ...option, access, egress }
      }),
    ),
  }
}
