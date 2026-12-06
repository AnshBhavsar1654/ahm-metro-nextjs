// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest"
import { planDoorJourney, timeMetroRoute } from "@/domain/metro/door-journey"
import * as locations from "@/domain/metro/locations"
import { findRoutes } from "@/domain/metro/network"

const station = (name: string) => ({ kind: "station" as const, name })

afterEach(() => vi.restoreAllMocks())

describe("door-to-door metro journeys", () => {
  it("chooses a farther boarding station when it removes a train change", async () => {
    const coordinates = locations.getStationsWithCoordinates()
    const candidate = (name: string, minutes: number) => ({
      station: coordinates.find((record) => record.name === name)!,
      minutes,
      km: minutes / 15,
      estimated: true,
    })
    vi.spyOn(locations, "journeyWalkCandidates").mockResolvedValue([candidate("Shahpur", 1), candidate("Old High Court", 3)])
    const from = { kind: "location" as const, latitude: 23.03, longitude: 72.57 }
    const { options } = await planDoorJourney(from, station("AEC"), new Date("2026-12-07T03:30:00Z"))
    expect(options[0]).toMatchObject({ boarding: "Old High Court", changes: 0, reason: "fastest" })
    expect(options[1]).toMatchObject({ boarding: "Shahpur", changes: 1, reason: "lessWalking" })
  })

  it("skips a scheduled train when the rider cannot reach the platform in time", () => {
    const [route] = findRoutes("APMC", "Mahatma Mandir", 1)
    const early = timeMetroRoute(route!, 6 * 60 + 15, 1)
    const late = timeMetroRoute(route!, 6 * 60 + 19, 1)
    expect(early).toHaveLength(1)
    expect(early?.[0]).toMatchObject({ scheduled: true, boardsAt: 6 * 60 + 20 })
    expect(late?.[0]?.boardsAt).toBe(6 * 60 + 58)
  })

  it("returns no service after the final departure", async () => {
    const trip = await planDoorJourney(station("GNLU"), station("Gift City"), new Date("2026-12-06T16:30:00Z"))
    expect(trip).toEqual({ status: "noService", options: [] })
  })
})
