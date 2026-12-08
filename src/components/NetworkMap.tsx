"use client"

import { useState } from "react"
import { Minus, Plus, Maximize2 } from "lucide-react"
import { LINES, lineColor, type LineId } from "@/lib/lines"
import { useTheme } from "@/lib/theme"
import { useI18n } from "@/i18n"
import {
  DIAGRAM_VIEWBOX,
  LINE_STATIONS,
  STATION_LINES,
  STATION_POSITIONS,
  isInterchange,
  linePoints,
  stationStatus,
  lineById,
} from "@/lib/network"

const ZOOMS = [1, 1.35, 1.8, 2.4]
const MIN_WIDTH = 720 // below this the labels get too small to read, so the diagram scrolls instead

const zoomButton =
  "flex h-9 w-9 items-center justify-center text-ink-900 transition hover:bg-line-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent disabled:opacity-40"

/**
 * Schematic network diagram (a simplified layout, not a geographic map).
 * Click or press Enter on a station to select it. `highlight` dims every line but one;
 * `route` (a list of stations) dims everything off the route.
 */
type Props = {
  selected: string | null
  onSelect?: (station: string | null) => void
  highlight?: LineId | null
  route?: string[] | null
}

const ZOOMS_AT = (zoom: number): number => ZOOMS[zoom]!

const NetworkMap = ({ selected, onSelect, highlight = null, route = null }: Props) => {
  const { theme } = useTheme()
  const { t, station: localName, line: lineName } = useI18n()
  const [zoom, setZoom] = useState<number | null>(0)
  const scale = ZOOMS_AT(zoom ?? 0)
  const { x, y, width, height } = DIAGRAM_VIEWBOX
  const onRoute = route ? new Set(route) : null

  const dimLine = (id: LineId) => (highlight && id !== highlight) || (onRoute && !LINE_STATIONS[id].some((s) => onRoute.has(s)))
  const dimStation = (name: string) => (highlight && !STATION_LINES[name]!.includes(highlight)) || (onRoute && !onRoute.has(name))

  const activate = (name: string) => onSelect?.(name === selected ? null : name)

  return (
    <div className="relative">
      <div className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-md border border-line-200 bg-surface-1 shadow-lg">
        <button
          type="button"
          className={zoomButton}
          onClick={() => setZoom((z) => Math.min((z ?? -1) + 1, ZOOMS.length - 1))}
          disabled={zoom === ZOOMS.length - 1}
          aria-label={t("diagram.zoomIn")}
        >
          <Plus strokeWidth={1.75} size={18} />
        </button>
        <button
          type="button"
          className={`${zoomButton} border-y border-line-200`}
          onClick={() => setZoom((z) => (z === null || z === 0 ? null : z - 1))}
          disabled={zoom === null}
          aria-label={t("diagram.zoomOut")}
        >
          <Minus strokeWidth={1.75} size={18} />
        </button>
        <button
          type="button"
          className={zoomButton}
          onClick={() => setZoom(null)}
          disabled={zoom === null}
          aria-label={t("diagram.fit")}
        >
          <Maximize2 strokeWidth={1.75} size={16} />
        </button>
      </div>

      <div className="max-h-[78vh] overflow-auto">
        <svg
          viewBox={`${x} ${y} ${width} ${height}`}
          style={zoom === null ? { width: "100%", maxHeight: "78vh" } : { width: `${scale * 100}%`, minWidth: MIN_WIDTH * scale }}
          className="block select-none"
          role="group"
          aria-label={t("diagram.aria")}
        >
          {LINES.map((line) => {
            const points = linePoints(line.id)
              .map((point) => point.join(","))
              .join(" ")
            const dash = line.wip ? "14 10" : undefined
            const outline = theme !== "dark" && (line.id === "yellow" || line.id === "lightblue")
            return (
              <g
                key={line.id}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={dash}
                opacity={dimLine(line.id) ? 0.15 : 1}
                className="transition-opacity"
              >
                {outline && <polyline points={points} stroke="rgb(var(--outline))" strokeWidth={11} />}
                <polyline points={points} stroke={lineColor(line, theme)} strokeWidth={9} />
              </g>
            )
          })}

          {Object.entries(STATION_POSITIONS).map(([name, { x: sx, y: sy, label }]) => {
            const lines = STATION_LINES[name]!
            const interchange = isInterchange(name)
            const isSelected = name === selected
            const status = stationStatus(name)
            const notOpen = status !== "operational"
            const color = lineColor(lineById[lines[0]!]!, theme)
            const lx = sx + label.dx
            const ly = sy + label.dy
            return (
              <g
                key={name}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${localName(name)}, ${lines.map((id) => lineName(lineById[id]!.name)).join(", ")}${notOpen ? `, ${t(`status.${status}`)}` : ""}`}
                onClick={() => activate(name)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    activate(name)
                  }
                }}
                className="cursor-pointer outline-none focus-visible:opacity-100 [&:focus-visible>.focus-ring]:opacity-100"
                opacity={dimStation(name) ? 0.3 : 1}
              >
                <circle cx={sx} cy={sy} r={16} fill="transparent" />
                <circle
                  className="focus-ring opacity-0"
                  cx={sx}
                  cy={sy}
                  r={15}
                  fill="none"
                  stroke="rgb(var(--accent))"
                  strokeWidth={2}
                  strokeDasharray="3 3"
                />
                {isSelected && (
                  <circle cx={sx} cy={sy} r={15} fill="rgb(var(--accent) / 0.18)" stroke="rgb(var(--accent))" strokeWidth={2.5} />
                )}
                {interchange ? (
                  <circle cx={sx} cy={sy} r={9} fill="rgb(var(--surface-1))" stroke="rgb(var(--ink-900))" strokeWidth={3.5} />
                ) : (
                  <circle
                    cx={sx}
                    cy={sy}
                    r={6}
                    fill="rgb(var(--surface-1))"
                    stroke={notOpen ? "rgb(var(--ink-600))" : color}
                    strokeWidth={3.5}
                    strokeDasharray={notOpen ? "3 2.4" : undefined}
                  />
                )}
                <text
                  x={lx}
                  y={ly}
                  textAnchor={label.anchor}
                  transform={label.rotate ? `rotate(${label.rotate} ${lx} ${ly})` : undefined}
                  fontSize={13}
                  fontWeight={isSelected || interchange ? 700 : 500}
                  fill="rgb(var(--ink-900))"
                  className="font-sans"
                >
                  {localName(name)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}

export default NetworkMap
