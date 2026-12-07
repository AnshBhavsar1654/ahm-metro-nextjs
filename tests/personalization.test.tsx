import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, expect, test, vi } from "vitest"
import SavedRoutes from "@/components/SavedRoutes"
import YourCommute from "@/components/YourCommute"
import { planStationJourney } from "@/domain/metro/door-journey"
import {
  preferredOptionIndex,
  recordCommuteEstimate,
  saveRoute,
  setTravelPreference,
  toggleFavourite,
  travelPreference,
  usePersonalization,
} from "@/lib/personalization"
import { loadRecent, saveRecent } from "@/lib/recent"

const commute = { from: "Thaltej", to: "Old High Court" }
const duringService = new Date("2026-12-07T03:30:00Z")
const trip = planStationJourney(commute.from, commute.to, duringService).options[0]!

beforeEach(() => localStorage.clear())

function chooseStation(label: string, name: string) {
  const field = screen.getByRole("combobox", { name: label })
  fireEvent.focus(field)
  fireEvent.change(field, { target: { value: name } })
  fireEvent.keyDown(field, { key: "Enter" })
}

test("sets Home and Work by keyboard and restores the commute and favourites when reopened", () => {
  const view = render(<YourCommute />)
  fireEvent.click(screen.getByRole("button", { name: "Set up Home and Work" }))
  chooseStation("Home station", commute.from)
  chooseStation("Work station", commute.to)

  expect(screen.getByRole("link", { name: "Home → Work" })).toHaveAttribute("href", "/routes?from=Thaltej&to=Old+High+Court")
  expect(screen.getByRole("link", { name: "Work → Home" })).toHaveAttribute("href", "/routes?from=Old+High+Court&to=Thaltej")
  expect(screen.queryByText("Estimated journey")).toBeNull()

  act(() => {
    recordCommuteEstimate(commute, trip, duringService.getTime())
    toggleFavourite(commute.from)
  })
  view.unmount()
  render(<YourCommute />)

  expect(screen.getByText("Estimated journey")).toBeInTheDocument()
  expect(screen.getByText(`₹${trip.fare}`)).toBeInTheDocument()
  expect(screen.getByText(/Last checked/)).toBeInTheDocument()
  expect(screen.getByRole("link", { name: commute.from })).toHaveAttribute("href", "/stations?station=Thaltej")

  fireEvent.click(screen.getByRole("button", { name: "Edit Home and Work" }))
  fireEvent.click(screen.getByRole("button", { name: "Remove Work station" }))
  expect(screen.queryByText("Estimated journey")).toBeNull()
  expect(screen.queryByRole("link", { name: "Home → Work" })).toBeNull()
})

test("keeps recent journeys while reopening, renaming, reversing and removing a saved route", () => {
  saveRecent(commute.from, commute.to)
  saveRoute(commute)
  saveRoute(commute)
  const run = vi.fn()
  function List() {
    const { data } = usePersonalization()
    return <SavedRoutes routes={data.routes} run={run} disabled={false} />
  }
  render(<List />)

  fireEvent.click(screen.getByRole("button", { name: "Rename Thaltej → Old High Court" }))
  fireEvent.change(screen.getByRole("textbox", { name: "Route name (optional)" }), { target: { value: "Weekday commute" } })
  fireEvent.click(screen.getByRole("button", { name: "Save name" }))
  fireEvent.click(screen.getByRole("button", { name: "Weekday commute" }))
  fireEvent.click(screen.getByRole("button", { name: "Reverse Weekday commute" }))

  expect(run.mock.calls[0]?.[0]).toMatchObject(commute)
  expect(run.mock.calls[1]?.[0]).toEqual({ from: commute.to, to: commute.from })
  fireEvent.click(screen.getByRole("button", { name: "Remove Weekday commute" }))
  expect(screen.queryByRole("heading", { name: "Saved routes" })).toBeNull()
  expect(loadRecent()).toEqual([commute])
})

test("persists the default preference and chooses only an available improvement", () => {
  setTravelPreference("fewerChanges")
  expect(travelPreference()).toBe("fewerChanges")

  const fastest = { ...trip, changes: 2 }
  const unavailable = { ...trip, changes: 0, availability: "future" as const }
  const alternative = { ...trip, changes: 1 }
  expect(preferredOptionIndex([fastest, unavailable, alternative], travelPreference())).toBe(2)
  expect(preferredOptionIndex([fastest, unavailable], travelPreference())).toBe(0)
  expect(preferredOptionIndex([fastest, alternative], "lessWalking")).toBe(0)
})

test("handles corrupt storage and keeps changes usable when storage writes fail", () => {
  localStorage.setItem("metro_personalization", "invalid JSON")
  expect(travelPreference()).toBe("fastest")
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("Storage unavailable")
  })
  try {
    setTravelPreference("lessWalking")
    expect(travelPreference()).toBe("lessWalking")
  } finally {
    write.mockRestore()
    setTravelPreference("fastest")
  }
})
