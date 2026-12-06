export type JourneyPoint = { kind: "station"; name: string } | { kind: "location"; latitude: number; longitude: number }

export type PlaceSuggestion = { name: string; address: string; latitude: number; longitude: number }

export type WalkLeg = {
  minutes: number
  km: number
  estimated: boolean
  path?: [number, number][]
}

export type TrainLeg = {
  from: string
  to: string
  lines: string[]
  towards: string
  wait: number
  ride: number
  change: number
  boardsAt: number | null
  approximate: boolean
  scheduled: boolean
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
  geometry: [number, number][]
  reason: "fastest" | "lessWalking" | "fewerChanges"
}
