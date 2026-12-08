"use client"

import { lineById } from "@/lib/network"
import { useI18n } from "@/i18n"

// Line badge: a square in the line's official colour with the line's initial.
// Colour is never the only cue: the initial is always there, and `showName` adds the full name.
// The white initial clears AA on violet. Use near-black on brighter official swatches.
const badgeInk = (id: string) => (id === "violet" ? "#FFFFFF" : "#080D10")

const SIZES: Record<"sm" | "md" | "lg", string> = {
  sm: "h-4 w-4 text-[10px] rounded-[3px]",
  md: "h-5 w-5 text-[11px] rounded",
  lg: "h-7 w-7 text-sm rounded-md",
}

const LineBadge = ({
  line: id,
  size = "md",
  showName = false,
  className = "",
}: {
  line: string
  size?: "sm" | "md" | "lg"
  showName?: boolean
  className?: string
}) => {
  const { line: lineName } = useI18n()
  const line = lineById[id]
  if (!line) return null
  const name = lineName(line.name)
  const badge = (
    <span
      className={`inline-flex shrink-0 items-center justify-center font-sans font-bold leading-none ${SIZES[size]}`}
      style={{ backgroundColor: line.swatch, color: badgeInk(line.id) }}
      aria-hidden={showName ? "true" : undefined}
      role={showName ? undefined : "img"}
      aria-label={showName ? undefined : name}
      title={name}
    >
      {line.name[0]}
    </span>
  )
  if (!showName) return <span className={className}>{badge}</span>
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      {badge}
      <span className="text-sm font-medium">{name}</span>
    </span>
  )
}

export default LineBadge
