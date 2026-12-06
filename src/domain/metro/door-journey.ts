import type { DoorJourney, JourneyPoint, TrainLeg, WalkLeg } from "@/lib/journey"
import { journeyWalkCandidates, journeyWalkPath, type StationWithCoords } from "./locations"
import { findRoutes, getFare, isOperational, NETWORK, resolveStation, type Route } from "./network"
import { istNow, journeyMinutes, LINE_MINUTES, scheduledRide, stayOnTrain } from "./timetable"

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

function frequentTrain(line: string, station: string, towards: string, ready: number, day: number, ride: number) {
  const times = LINE_MINUTES.get(line)!
  const [start, end] = [...times.keys()].filter((_, index) => index === 0 || index === times.size - 1)
  const first = towards === end ? start! : end!
  const offset = Math.abs(times.get(station)! - times.get(first)!)
  const red = line === "Red Line"
  const fromApmc = first === "APMC"
  const firstDeparture = red && !fromApmc ? 376 : 380
  const lastDeparture = red && fromApmc ? 1390 : 1380
  if (ready > lastDeparture + offset) return null
  const peak = (ready >= 480 && ready < 660) || (ready >= 1020 && ready < 1200)
  const headway =
    ready >= 1320 || (!red && ready < 420) ? 20 : red ? 12 : day === 0 ? 12 : day === 6 ? (peak ? 10 : 12) : peak ? 7 : 10
  const departure = Math.min(lastDeparture + offset, Math.max(firstDeparture + offset, ready + headway / 2))
  return { departure, arrival: departure + ride, approximate: true, destination: towards }
}

export function timeMetroRoute(route: Route, arrivalAtStation: number, day: number): TrainLeg[] | null {
  const stays = stayOnTrain(route.legs)
  const trains: TrainLeg[] = []
  let readyAt = arrivalAtStation
  let groupStart = 0
  for (const [index, leg] of route.legs.entries()) {
    if (stays[index]) continue
    const group = route.legs.slice(groupStart, index + 1)
    const initial = group[0]!
    const line = NETWORK.lines.find(({ name }) => name === initial.line)!
    const forward = line.stations.indexOf(initial.from) < line.stations.indexOf(initial.to)
    const towards = forward ? line.stations.at(-1)! : line.stations[0]!
    const scheduled = group.some(({ line }) => line === "Yellow Line" || line === "Violet Line")
    const change = trains.length ? 3 : 0
    const ready = readyAt + change + (trains.length ? 0 : 2)
    const service = scheduled
      ? scheduledRide(initial.from, leg.to, ready)
      : frequentTrain(initial.line, initial.from, towards, ready, day, journeyMinutes(group))
    if (!service) return null
    trains.push({
      from: initial.from,
      to: leg.to,
      lines: group.map(({ line }) => line),
      towards: service.destination,
      change,
      wait: service.departure - readyAt - change,
      ride: service.arrival - service.departure,
      boardsAt: scheduled ? service.departure : null,
      scheduled,
      approximate: service.approximate,
    })
    readyAt = service.arrival
    groupStart = index + 1
  }
  return trains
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
  const stations = new Map([...origins, ...destinations].map(({ station }) => [station.name, station]))

  for (const origin of origins) {
    for (const destination of destinations) {
      const boarding = origin.station.name
      const alighting = destination.station.name
      if (boarding === alighting) continue
      for (const route of findRoutes(boarding, alighting, 2)) {
        if (route.route.some((station) => !isOperational(station))) continue
        const trains = timeMetroRoute(route, start + (origin.walk?.minutes ?? 0), day)
        if (!trains?.length) continue
        const metroMinutes = trains.reduce((total, leg) => total + leg.change + leg.wait + leg.ride, 0)
        choices.push({
          boarding,
          alighting,
          trains,
          access: origin.walk,
          egress: destination.walk,
          fare: getFare(boarding, alighting),
          changes: trains.length - 1,
          total: metroMinutes + (origin.walk?.minutes ?? 0) + (destination.walk?.minutes ?? 0),
          route: route.route,
          geometry: route.geometry,
        })
      }
    }
  }

  const options = rankDoorJourneys(choices)
  const paths = new Map<string, Promise<[number, number][] | null>>()
  async function withPath(walk: WalkLeg | null, point: JourneyPoint, name: string, reverse: boolean) {
    if (!walk || walk.estimated || point.kind === "station") return walk
    const key = `${reverse}:${name}`
    if (!paths.has(key)) paths.set(key, journeyWalkPath(point.latitude, point.longitude, stations.get(name)!, reverse))
    const path = await paths.get(key)
    return path ? { ...walk, path } : walk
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
