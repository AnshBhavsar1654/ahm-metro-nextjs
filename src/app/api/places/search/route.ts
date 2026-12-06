import { NextResponse } from "next/server"
import type { PlaceSuggestion } from "@/lib/journey"
import { clientIp, crossSite, errorResponse, jsonBody, stringField, ValidationError, validationResponse } from "@/server/http"
import { store } from "@/server/store"

type Feature = {
  geometry: { coordinates: [number, number] }
  properties: { name?: string; street?: string; housenumber?: string; district?: string; city?: string; postcode?: string }
}

export async function POST(request: Request) {
  if (crossSite(request)) return errorResponse("Forbidden", 403)
  try {
    const body = await jsonBody(request)
    const query = stringField(body, "query").trim()
    if (query.length < 3 || query.length > 120) return errorResponse("Search must be 3–120 characters")
    const kv = store()
    if (!(await kv.hit(`place-search:${clientIp(request)}`, 60, 35)) || !(await kv.hit("place-search:all", 60, 90))) {
      return errorResponse("Too many searches", 429)
    }
    const url = new URL("/api/", process.env.JOURNEY_GEOCODER_URL || "https://photon.komoot.io")
    url.search = new URLSearchParams({ q: query, bbox: "72.35,22.85,72.85,23.38", limit: "6" }).toString()
    const lang = body.lang
    const response = await fetch(url, {
      headers: { "Accept-Language": lang === "gu" || lang === "hi" ? `${lang},en;q=0.7` : "en" },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(4500)]),
      cache: "no-store",
    })
    if (!response.ok) return errorResponse("Place search unavailable", 503)
    const { features } = (await response.json()) as { features: Feature[] }
    const places = new Map<string, PlaceSuggestion>()
    for (const { geometry, properties } of features) {
      const [longitude, latitude] = geometry.coordinates
      const street = [properties.housenumber, properties.street].filter(Boolean).join(" ")
      const name = properties.name || street
      if (!name || !Number.isFinite(latitude) || !Number.isFinite(longitude)) continue
      const key = `${name.toLowerCase()}:${latitude}:${longitude}`
      if (places.has(key)) continue
      const address = [street, properties.district, properties.city, properties.postcode]
        .filter((item) => item && item !== name)
        .join(", ")
      places.set(key, { name, address, latitude, longitude })
    }
    return NextResponse.json([...places.values()], { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    if (error instanceof ValidationError) return validationResponse(error)
    return errorResponse("Place search unavailable", 503)
  }
}
