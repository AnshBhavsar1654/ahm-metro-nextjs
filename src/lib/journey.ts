import type { JourneyTrains, Leg } from "./types"

export type JourneyPoint = { kind: "station"; name: string } | { kind: "location"; latitude: number; longitude: number }

export type PlaceSuggestion = { name: string; address: string; latitude: number; longitude: number }

export type WalkLeg = {
  minutes: number
  km: number
  estimated: boolean
  path?: [number, number][]
  /** Straight-line map connector when detailed pedestrian geometry is unavailable. */
  connection?: [[number, number], [number, number]]
}

export type TrainLeg = {
  from: string
  to: string
  lines: string[]
  towards: string
  wait: number
  ride: number
  stops: number
  change: number
  boardsAt: number | null
  arrivesAt: number | null
  approximate: boolean
  scheduled: boolean
}

export function totalTrainTime(trains: TrainLeg[]) {
  return trains.reduce((total, leg) => total + leg.change + leg.wait + leg.ride, 0)
}

export type DoorJourney = {
  boarding: string
  alighting: string
  access: WalkLeg | null
  egress: WalkLeg | null
  trains: TrainLeg[]
  changes: number
  total: number
  fare: number | null
  route: string[]
  legs: Leg[]
  geometry: [number, number][]
  reason: "fastest" | "lessWalking" | "fewerChanges" | "alternative"
  availability?: "noDeparture" | "future"
  unavailableStops?: string[]
  distance?: number
  nextTrains?: JourneyTrains | null
}
