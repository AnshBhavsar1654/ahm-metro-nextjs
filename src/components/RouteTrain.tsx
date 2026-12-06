"use client"

import { useEffect } from "react"
import L from "leaflet"
import { useMap } from "react-leaflet"

type RouteSegment = { from: L.LatLng; to: L.LatLng; length: number; start: number; angle: number }

export default function RouteTrain({ path }: { path: [number, number][] }) {
  const map = useMap()

  useEffect(() => {
    // Use Leaflet's projection so the train faces the same way as the visible track.
    const angleBetween = (from: L.LatLng, to: L.LatLng) => {
      const direction = map.project(to, 0).subtract(map.project(from, 0))
      return (Math.atan2(direction.y, direction.x) * 180) / Math.PI
    }
    const points = path.map(([lat, lng]) => L.latLng(lat, lng))
    let distance = 0
    const segments: RouteSegment[] = []
    for (let index = 1; index < points.length; index++) {
      const from = points[index - 1]!
      const to = points[index]!
      const length = from.distanceTo(to)
      if (length === 0) continue

      segments.push({ from, to, length, start: distance, angle: angleBetween(from, to) })
      distance += length
    }
    if (!segments.length) return

    // The last few metres can connect the end of the track to the station pin.
    // Face along the approach track instead of turning toward that short connector.
    const approachStart = Math.max(0, distance - 100)
    const approach = segments.findLast((segment) => segment.start <= approachStart)!
    const approachFraction = (approachStart - approach.start) / approach.length
    const approachPoint = L.latLng(
      approach.from.lat + (approach.to.lat - approach.from.lat) * approachFraction,
      approach.from.lng + (approach.to.lng - approach.from.lng) * approachFraction,
    )
    const arrivalAngle = angleBetween(approachPoint, segments.at(-1)!.to)

    const train = document.createElement("div")
    train.className = "route-train"
    train.setAttribute("aria-hidden", "true")
    train.innerHTML = '<span class="route-train-car"></span><span class="route-train-car route-train-cab"></span>'

    const marker = L.marker(segments[0]!.from, {
      icon: L.divIcon({ className: "route-train-marker", html: train, iconSize: [42, 16], iconAnchor: [21, 8] }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 1000,
    }).addTo(map)
    marker.getElement()?.setAttribute("aria-hidden", "true")

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    const duration = Math.min(14000, Math.max(6500, distance / 2))
    const start = performance.now()
    let frame = 0
    let segmentIndex = 0
    let heading = segments[0]!.angle

    function move(progress: number) {
      const travelled = progress * distance
      while (segmentIndex < segments.length - 1 && travelled >= segments[segmentIndex]!.start + segments[segmentIndex]!.length) {
        segmentIndex++
      }
      const { from, to, start: segmentStart, length, angle } = segments[segmentIndex]!
      const fraction = (travelled - segmentStart) / length
      marker.setLatLng([from.lat + (to.lat - from.lat) * fraction, from.lng + (to.lng - from.lng) * fraction])

      // Keep the turn short when the angle wraps across ±180°.
      const targetAngle = travelled >= approachStart ? arrivalAngle : angle
      heading += ((((targetAngle - heading + 180) % 360) + 360) % 360) - 180
      train.style.rotate = `${heading}deg`
    }

    function step(now: number) {
      const progress = Math.min(1, (now - start) / duration)
      move(progress)
      if (progress < 1) frame = requestAnimationFrame(step)
    }

    function finishIfReduced() {
      if (!motion.matches) return
      cancelAnimationFrame(frame)
      move(1)
    }

    move(0)
    if (motion.matches) finishIfReduced()
    else frame = requestAnimationFrame(step)
    motion.addEventListener("change", finishIfReduced)

    return () => {
      cancelAnimationFrame(frame)
      motion.removeEventListener("change", finishIfReduced)
      marker.remove()
    }
  }, [map, path])

  return null
}
