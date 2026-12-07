// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest"
import { planDoorJourney, planStationJourney, timeMetroRoute } from "@/domain/metro/door-journey"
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

  it("shows a route estimate after the final scheduled departure", async () => {
    const trip = await planDoorJourney(station("GNLU"), station("Gift City"), new Date("2026-12-06T16:30:00Z"))
    expect(trip).toMatchObject({
      status: "ok",
      options: [{ availability: "noDeparture", trains: [{ wait: 0, boardsAt: null, arrivesAt: null }] }],
    })
  })

  it("keeps both walks and the fare when a late-evening place search has no available train", async () => {
    const coordinates = locations.getStationsWithCoordinates()
    const boarding = coordinates.find((record) => record.name === "Motera Stadium")!
    const alighting = coordinates.find((record) => record.name === "Doordarshan Kendra")!
    const from = { kind: "location" as const, latitude: 23.11, longitude: 72.58 }
    const to = { kind: "location" as const, latitude: 23.04, longitude: 72.52 }
    vi.spyOn(locations, "journeyWalkCandidates")
      .mockResolvedValueOnce([{ station: boarding, minutes: 45, km: 3.3, estimated: true }])
      .mockResolvedValueOnce([{ station: alighting, minutes: 10, km: 0.7, estimated: true }])
    const { options, status } = await planDoorJourney(from, to, new Date("2026-12-07T17:01:00Z"))

    expect(status).toBe("ok")
    expect(options[0]).toMatchObject({
      boarding: boarding.name,
      alighting: alighting.name,
      availability: "noDeparture",
      access: { minutes: 45, estimated: true },
      egress: { minutes: 10, estimated: true },
      fare: expect.any(Number),
    })
    expect(options[0]!.trains.every((train) => train.boardsAt === null && train.arrivesAt === null)).toBe(true)
  })

  it.each([true, false])(
    "keeps a final map connection when walking geometry is unavailable (estimate: %s)",
    async (estimated) => {
      const coordinates = locations.getStationsWithCoordinates()
      const boarding = coordinates.find((record) => record.name === "AEC")!
      const alighting = coordinates.find((record) => record.name === "Kankaria East")!
      const from = { kind: "location" as const, latitude: 23.077, longitude: 72.59 }
      const to = { kind: "location" as const, latitude: 23.01, longitude: 72.607 }
      const access = [
        [from.latitude, from.longitude],
        [boarding.latitude, boarding.longitude],
      ] as [number, number][]
      vi.spyOn(locations, "journeyWalkCandidates")
        .mockResolvedValueOnce([{ station: boarding, minutes: 6, km: 0.4, estimated: false }])
        .mockResolvedValueOnce([{ station: alighting, minutes: 8, km: 0.6, estimated }])
      vi.spyOn(locations, "journeyWalkPath").mockResolvedValueOnce(access).mockResolvedValueOnce(null)

      const { options } = await planDoorJourney(from, to, new Date("2026-12-07T03:30:00Z"))
      expect(options[0]?.access?.path).toEqual(access)
      expect(options[0]?.egress).toMatchObject({
        connection: [
          [alighting.latitude, alighting.longitude],
          [to.latitude, to.longitude],
        ],
        estimated,
      })
    },
  )

  it("provides a metro-only itinerary with a transfer for two station endpoints", () => {
    const { options } = planStationJourney("AEC", "Kankaria East", new Date("2026-12-07T03:30:00Z"))
    const trip = options[0]!
    expect(trip).toMatchObject({ access: null, egress: null, changes: 1, fare: 20 })
    expect(trip.trains).toMatchObject([
      { from: "AEC", to: "Old High Court" },
      { from: "Old High Court", to: "Kankaria East" },
    ])
    expect(trip.trains[0]!.wait).toBeGreaterThan(0)
    const [first, second] = trip.trains
    expect(first).toMatchObject({ approximate: true, boardsAt: expect.any(Number), arrivesAt: expect.any(Number) })
    expect(second).toMatchObject({ approximate: true, boardsAt: expect.any(Number), arrivesAt: expect.any(Number) })
    expect(second!.boardsAt).toBe(first!.arrivesAt! + second!.change + second!.wait)
    expect(second!.arrivesAt).toBe(second!.boardsAt! + second!.ride)
    expect(first!.stops + second!.stops).toBe(trip.route.length - 1)
  })

  it("keeps station route previews after service and on future lines", () => {
    const late = new Date("2026-12-06T16:30:00Z")
    const afterHours = planStationJourney("GNLU", "Gift City", late).options[0]
    expect(afterHours).toMatchObject({
      availability: "noDeparture",
      access: null,
      egress: null,
      trains: [{ wait: 0, boardsAt: null, arrivesAt: null }],
    })
    expect(planStationJourney("Koteshwar Road", "Airport", late).options[0]).toMatchObject({
      availability: "future",
      fare: null,
      unavailableStops: expect.arrayContaining(["Airport"]),
    })
  })
})
