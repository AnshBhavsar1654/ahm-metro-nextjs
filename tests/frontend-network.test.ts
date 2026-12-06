// @vitest-environment node
/** src/lib/network.ts keeps its own copy of line order and station status for the diagram; it must match the network data. */
import { expect, test } from "vitest"
import { calculateRouteDetails, NETWORK, stationStatus as serverStatus } from "@/domain/metro/network"
import { LINE_STATIONS, routeStopLines, STATION_STATUS } from "@/lib/network"

test("the diagram's lines and statuses match the network", () => {
  expect(LINE_STATIONS).toEqual(Object.fromEntries(NETWORK.lines.map((line) => [line.id, line.stations])))
  const named = (value: string) => Object.keys(STATION_STATUS).filter((s) => STATION_STATUS[s] === value)
  const underConstruction = [...NETWORK.coords.keys()].filter((s) => serverStatus(s) === "under construction")
  expect(named("construction").sort()).toEqual(underConstruction.sort())
  const wip = [...NETWORK.coords.keys()].filter((s) => serverStatus(s) === "work in progress")
  expect(named("wip").sort()).toEqual(wip.sort())
})

test("stop colors use the line ridden through Old High Court", () => {
  const red = calculateRouteDetails("Dholakuva Circle", "Shreyas")
  const redStops = routeStopLines(red.route, red.legs)
  for (const stop of ["Old High Court", "Gandhigram", "Paldi"]) expect(redStops.get(stop)).toBe("Red Line")
  const blue = calculateRouteDetails("Thaltej Gam", "Vastral Gam")
  expect(routeStopLines(blue.route, blue.legs).get("Old High Court")).toBe("Blue Line")
})
