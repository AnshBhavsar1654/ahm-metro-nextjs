import type { JourneyInputValue } from "@/components/JourneyLocationInput"

// Short-lived navigation state. Exact endpoints stay out of URLs and browser storage.
let pending: { from: JourneyInputValue; to: JourneyInputValue; expires: number } | undefined

export function passJourney(from: JourneyInputValue, to: JourneyInputValue = { text: "" }) {
  pending = { from, to, expires: Date.now() + 30_000 }
}

export function peekJourney() {
  if (pending && pending.expires <= Date.now()) pending = undefined
  return pending
}

export function clearJourney() {
  pending = undefined
}
