import { NextResponse } from "next/server"
import { z } from "zod"
import { planDoorJourney, planStationJourney } from "@/domain/metro/door-journey"
import { clientIp, crossSite, errorResponse, jsonBody, ValidationError, validationResponse } from "@/server/http"
import { store } from "@/server/store"

const point = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("station"), name: z.string().trim().min(1).max(100) }),
  z.object({ kind: z.literal("location"), latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }),
])
const requestSchema = z.object({ from: point, to: point })

export async function POST(request: Request) {
  if (crossSite(request)) return errorResponse("Forbidden", 403)
  try {
    const parsed = requestSchema.safeParse(await jsonBody(request))
    if (!parsed.success) return errorResponse("Invalid journey endpoints")
    const { from, to } = parsed.data
    if (from.kind === "station" && to.kind === "station") {
      const journey = planStationJourney(from.name, to.name)
      if (journey.error) return errorResponse(journey.error)
      return NextResponse.json({ ...journey, status: "ok" }, { headers: { "Cache-Control": "no-store" } })
    }
    if (!(await store().hit(`journey:${clientIp(request)}`, 60, 10))) return errorResponse("Too many searches", 429)
    return NextResponse.json(await planDoorJourney(from, to), { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    if (error instanceof ValidationError) return validationResponse(error)
    return errorResponse("Journey search unavailable", 503)
  }
}
