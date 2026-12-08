"use client"

import { ArrowRight, ArrowRightLeft, CircleAlert, Clock, Footprints, TrainFront } from "lucide-react"
import type { ReactNode } from "react"
import { useI18n } from "@/i18n"
import { lineByName } from "@/lib/lines"
import { totalTrainTime, type DoorJourney, type WalkLeg } from "@/lib/journey"
import LineBadge from "./LineBadge"

const segmentIcons = { walk: Footprints, wait: Clock, change: ArrowRightLeft, rail: TrainFront }
type Segment = { kind: keyof typeof segmentIcons; minutes: number; key: string }

function timelineSegments(trip: DoorJourney): Segment[] {
  const segments: Segment[] = []
  if (trip.access) segments.push({ kind: "walk", key: "access", minutes: trip.access.minutes })
  for (const train of trip.trains) {
    const minutes = train.wait + train.change
    if (minutes > 0) segments.push({ kind: train.change ? "change" : "wait", minutes, key: `wait:${train.from}` })
    segments.push({ kind: "rail", minutes: train.ride, key: `ride:${train.from}` })
  }
  if (trip.egress) segments.push({ kind: "walk", key: "egress", minutes: trip.egress.minutes })
  return segments
}

function clock(minutes: number) {
  const time = Math.round(minutes) % 1440
  return `${String(Math.floor(time / 60)).padStart(2, "0")}:${String(time % 60).padStart(2, "0")}`
}

export default function DoorJourneySummary({
  options,
  active,
  select,
  children,
}: {
  options: DoorJourney[]
  active: number
  select: (index: number) => void
  children?: ReactNode
}) {
  const { t, station, line, locale } = useI18n()
  const trip = options[active]!
  const hasWalk = Boolean(trip.access || trip.egress)
  const segments = timelineSegments(trip)
  const minutes = (value: number) => t("door.minutes", { n: Math.round(value) })
  const stops = (count: number) => t(count === 1 ? "common.stop" : "common.stops", { n: count })
  const optionLabel = (option: DoorJourney, index: number) =>
    option.reason === "alternative"
      ? t("door.alternative", { n: index })
      : t(option.availability ? "door.routeEstimate" : `door.${option.reason}`)
  const compactMinutes = new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "minute",
    unitDisplay: "narrow",
    maximumFractionDigits: 0,
  })
  const changes =
    trip.changes === 0 ? t("door.direct") : t(trip.changes === 1 ? "door.oneChange" : "door.changes", { n: trip.changes })
  const transferStations = trip.trains.slice(1).map((train) => station(train.from))

  function stationTime(value: number | null, approximate: boolean, label: string) {
    if (value === null) return null
    const time = clock(value)
    return (
      <span className="inline-flex shrink-0 items-baseline gap-2">
        <span className="text-xs font-normal text-ink-600">{t(label)}</span>
        <time dateTime={time} className="font-mono tabular-nums text-ink-900">
          {approximate && "≈ "}
          {time}
        </time>
      </span>
    )
  }

  function walk(leg: WalkLeg, heading: string) {
    return (
      <li className="flex items-start gap-3 px-4 py-3 sm:px-5">
        <Footprints size={19} className="mt-0.5 shrink-0 text-ink-600" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="font-medium text-ink-900">{heading}</div>
          <div className="text-xs text-ink-600">
            {t("door.distance", { n: leg.km.toFixed(1) })}
            {leg.estimated && ` · ${t("door.straightEstimate")}`}
          </div>
        </div>
      </li>
    )
  }

  return (
    <section
      aria-labelledby="door-result"
      className="scroll-mt-20 overflow-hidden rounded-xl border border-line-200 bg-surface-1"
    >
      <header className="border-b border-line-200 px-4 py-5 text-ink-900 sm:px-6">
        <h2 id="door-result" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xl font-semibold sm:text-2xl">
          <span>{station(trip.boarding)}</span>
          <ArrowRight size={17} aria-hidden="true" />
          <span>{station(trip.alighting)}</span>
        </h2>
        <div className="mt-4 flex flex-wrap items-end gap-x-7 gap-y-3">
          <div>
            <p className="text-3xl font-semibold leading-none tracking-tight tabular-nums sm:text-4xl">≈ {minutes(trip.total)}</p>
            <p className="mt-1.5 text-sm text-ink-600">{t(hasWalk ? "door.totalTime" : "door.metroTime")}</p>
          </div>
          {trip.fare !== null && (
            <div className="border-l border-line-200 pl-5">
              <div className="text-2xl font-semibold leading-none tabular-nums">₹{trip.fare}</div>
              <div className="mt-1.5 text-sm text-ink-600">{t("door.metroFare")}</div>
            </div>
          )}
        </div>
      </header>

      <div className="border-b border-line-200 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-ink-600">
          <span className="font-semibold text-ink-900">
            {optionLabel(trip, active)} · {changes}
          </span>
          {hasWalk && (
            <span>
              {t("door.metroTime")} · {minutes(totalTrainTime(trip.trains))}
            </span>
          )}
          <span>{stops(trip.route.length - 1)}</span>
          {trip.distance !== undefined && <span>{t("door.railDistance", { distance: trip.distance.toFixed(1) })}</span>}
          {transferStations.length > 0 && <span>{t("routes.changeTrains", { stations: transferStations.join(", ") })}</span>}
        </div>

        {segments.length > 1 && (
          <ol aria-label={t("door.timeline")} className="mt-3 flex max-w-3xl flex-wrap gap-1.5">
            {segments.map(({ kind, minutes: duration, key }) => {
              const Icon = segmentIcons[kind]
              const label =
                kind === "walk"
                  ? `${t("door.segment.walk")}, ${minutes(duration)}`
                  : t(`door.segment.${kind}`, { time: minutes(duration) })
              return (
                <li
                  key={key}
                  title={label}
                  className={`flex min-h-12 min-w-max basis-10 flex-col items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium tabular-nums ${kind === "rail" ? "bg-navy-900 text-white" : "bg-navy-100 text-ink-900"}`}
                  style={{ flexGrow: duration }}
                >
                  <Icon size={16} strokeWidth={1.8} aria-hidden="true" />
                  <span aria-hidden="true">{compactMinutes.format(duration)}</span>
                  <span className="sr-only">{label}</span>
                </li>
              )
            })}
          </ol>
        )}
      </div>
      {options.length > 1 && (
        <div className="border-b border-line-200 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("door.options")}>
            {options.map((option, index) => (
              <button
                key={option.route.join("|")}
                type="button"
                aria-pressed={active === index}
                onClick={() => select(index)}
                className={`rounded-md border px-3 py-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${active === index ? "border-accent text-accent" : "border-line-200 hover:border-accent"}`}
              >
                {optionLabel(option, index)} · {minutes(totalTrainTime(option.trains))}
              </button>
            ))}
          </div>
          {trip.reason === "fewerChanges" && <p className="mt-2 text-xs text-ink-600">{t("door.changeSavings")}</p>}
        </div>
      )}
      {trip.availability && (
        <p className="flex items-start gap-2 border-b border-alert-base/40 bg-alert-base/10 px-4 py-3 text-sm text-alert-600 sm:px-5">
          <CircleAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          {trip.availability === "future"
            ? t("routes.wipText", { stations: trip.unavailableStops?.map(station).join(", ") })
            : t("door.noDeparture")}
        </p>
      )}
      <ol className="divide-y divide-line-200 text-sm">
        {trip.access && walk(trip.access, t("door.walkTo", { station: station(trip.boarding) }))}
        {trip.trains.map((train, index) => (
          <li key={`${train.from}:${train.to}`} className="px-4 py-3 sm:px-5">
            <div className="flex items-start gap-3">
              <TrainFront size={19} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-semibold text-ink-900">
                  <span>{t(index ? "door.changeAt" : "door.boardAt", { station: station(train.from) })}</span>
                  {stationTime(train.boardsAt, train.approximate, "door.departs")}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-600">
                  <span className="inline-flex flex-wrap items-center gap-1" aria-hidden="true">
                    {train.lines.map((name) => (
                      <LineBadge key={name} line={lineByName[name]?.id ?? ""} size="sm" />
                    ))}
                  </span>
                  <span>
                    {train.lines.map(line).join(" / ")} · {t("panel.towards", { place: station(train.towards) })}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-ink-900">
                  <span>{t("door.getOff", { station: station(train.to) })}</span>
                  {stationTime(train.arrivesAt, train.approximate, "door.arrives")}
                </div>
                <div className="mt-0.5 text-xs text-ink-600">
                  {stops(train.stops)} · {minutes(train.ride)}
                </div>
                {(train.wait > 0 || train.change > 0) && (
                  <div className="mt-1 flex items-center gap-1.5 text-xs text-ink-600">
                    {train.change ? <ArrowRightLeft size={13} aria-hidden="true" /> : <Clock size={13} aria-hidden="true" />}
                    {t(train.change ? "door.changeWait" : "door.boardWait", { n: Math.round(train.wait + train.change) })}
                  </div>
                )}
              </div>
            </div>
          </li>
        ))}
        {trip.egress && walk(trip.egress, t("door.walkDestination"))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-200 px-4 py-3 text-xs text-ink-600 sm:px-5">
        <div>
          <p>{t(trip.availability ? "door.rideEstimate" : "door.metroEstimate")}</p>
        </div>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </section>
  )
}
