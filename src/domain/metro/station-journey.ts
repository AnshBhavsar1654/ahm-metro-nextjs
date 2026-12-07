import { totalTrainTime, type DoorJourney, type TrainLeg } from "@/lib/journey"
import { calculateRouteDetails, getFare, journeyNotOpen, NETWORK, type Route } from "./network"
import { istNow, journeyMinutes, journeyTrains, LINE_MINUTES, scheduledRide, stayOnTrain, TRANSFER_MINUTES } from "./timetable"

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

export function timeMetroRoute(route: Route, arrivalAtStation: number | null, day: number): TrainLeg[] | null {
  const stays = stayOnTrain(route.legs)
  const trains: TrainLeg[] = []
  let readyAt = arrivalAtStation ?? 0
  let groupStart = 0
  for (const [index, leg] of route.legs.entries()) {
    if (stays[index]) continue
    const group = route.legs.slice(groupStart, index + 1)
    const initial = group[0]!
    const line = NETWORK.lines.find(({ name }) => name === initial.line)!
    const forward = line.stations.indexOf(initial.from) < line.stations.indexOf(initial.to)
    const towards = forward ? line.stations.at(-1)! : line.stations[0]!
    const scheduled = group.some(({ line }) => line === "Yellow Line" || line === "Violet Line")
    const estimateOnly = arrivalAtStation === null
    const change = trains.length ? (estimateOnly ? TRANSFER_MINUTES : 3) : 0
    const ride = journeyMinutes(group)
    const ready = readyAt + change + (trains.length ? 0 : 2)
    const service = estimateOnly
      ? { departure: readyAt + change, arrival: readyAt + change + ride, approximate: true, destination: towards }
      : scheduled
        ? scheduledRide(initial.from, leg.to, ready)
        : frequentTrain(initial.line, initial.from, towards, ready, day, ride)
    if (!service) return null
    trains.push({
      from: initial.from,
      to: leg.to,
      lines: group.map(({ line }) => line),
      towards: service.destination,
      change,
      wait: service.departure - readyAt - change,
      ride: service.arrival - service.departure,
      stops: group.reduce((total, leg) => total + leg.stops, 0),
      boardsAt: estimateOnly ? null : service.departure,
      arrivesAt: estimateOnly ? null : service.arrival,
      scheduled: scheduled && !estimateOnly,
      approximate: service.approximate,
    })
    readyAt = service.arrival
    groupStart = index + 1
  }
  return trains
}

export function planStationJourney(from: string, to: string, now = new Date()): { options: DoorJourney[]; error?: string } {
  const result = calculateRouteDetails(from, to)
  if (result.error) return { options: [], error: result.error }

  const time = istNow(now)
  const start = time.hour * 60 + time.minute
  const day = new Date(now.getTime() + 330 * 60_000).getUTCDay()
  const options = [result, ...(result.alternatives ?? [])].map((route): DoorJourney => {
    const unavailableStops = Object.keys(journeyNotOpen(route))
    const departures = unavailableStops.length ? null : timeMetroRoute(route, start, day)
    const trains = departures ?? timeMetroRoute(route, null, day)!
    const boarding = route.route[0]!
    const alighting = route.route.at(-1)!
    const stays = stayOnTrain(route.legs)
    return {
      boarding,
      alighting,
      trains,
      unavailableStops,
      access: null,
      egress: null,
      changes: trains.length - 1,
      total: totalTrainTime(trains),
      fare: getFare(boarding, alighting),
      route: route.route,
      geometry: route.geometry,
      distance: route.distance,
      legs: route.legs.map((leg, index) => ({ ...leg, stay_on_train: stays[index] ?? false })),
      nextTrains: unavailableStops.length ? null : journeyTrains(route.legs, time),
      availability: unavailableStops.length ? "future" : departures ? undefined : "noDeparture",
      reason: "alternative",
    }
  })
  options.sort(
    (a, b) => Number(Boolean(a.availability)) - Number(Boolean(b.availability)) || a.total - b.total || a.changes - b.changes,
  )
  options[0]!.reason = "fastest"
  return { options }
}
