import { API_URL } from "./api"
import type { PlaceSuggestion } from "./journey"

export async function searchJourneyPlaces(query: string, lang: string, signal: AbortSignal): Promise<PlaceSuggestion[]> {
  const response = await fetch(`${API_URL}/api/places/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, lang }),
    signal,
  })
  if (!response.ok) throw new Error("Place search unavailable")
  return response.json()
}
