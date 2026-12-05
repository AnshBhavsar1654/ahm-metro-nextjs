/** Golden test: departures for every station at the fixed capture moment. */
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { getAllStations } from "@/domain/metro/network"
import { departures, journeyTrains } from "@/domain/metro/timetable"
import { stationDepartures } from "@/server/metro-api"

const GOLDEN = path.resolve(import.meta.dirname, "fixtures", "golden")
const load = (name: string): unknown => JSON.parse(readFileSync(path.join(GOLDEN, name), "utf8"))

/** The fixed moment the fixtures were captured at. */
const NOW = { hour: 10, minute: 30 }

describe("golden parity: timetable domain", () => {
  it("departures for every station at a fixed moment", () => {
    const golden = load("departures.json") as Record<string, unknown>
    for (const station of getAllStations()) {
      expect(stationDepartures(station, NOW), station).toEqual(golden[station])
    }
  })
})

it("uses published Sabarmati Railway times for the first and last northbound through trains", () => {
  const station = "Sabarmati Railway Station"
  const morning = departures(station, { hour: 6, minute: 30 })
  expect(morning?.directions[0]?.trains.slice(0, 2)).toEqual([
    { time: "06:45", destination: "Mahatma Mandir", approx: false },
    { time: "07:11", destination: "Gift City", approx: false },
  ])
  const late = departures(station, { hour: 21, minute: 10 })
  expect(late?.directions[0]?.trains).toEqual([{ time: "21:10", destination: "Mahatma Mandir", approx: false }])
  expect(late?.publishedService?.departures).toContainEqual({ destination: "Koteshwar Road", first: null, last: "23:35" })

  const giftJourney = journeyTrains(
    [
      { line: "Red Line", from: station, to: "Koteshwar Road" },
      { line: "Yellow Line", from: "Koteshwar Road", to: "GNLU" },
      { line: "Violet Line", from: "GNLU", to: "Gift City" },
    ],
    { hour: 18, minute: 32 },
  )
  expect(giftJourney?.trains).toContainEqual({ time: "18:32", destination: "Gift City", approx: false })
})
