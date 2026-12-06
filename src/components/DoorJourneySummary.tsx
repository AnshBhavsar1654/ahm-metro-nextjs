"use client"

import { ArrowRightLeft, Clock, Footprints, TrainFront } from "lucide-react"
import { useI18n } from "@/i18n"
import type { DoorJourney, WalkLeg } from "@/lib/journey"

function clock(minutes: number) {
  const time = Math.round(minutes) % 1440
  return `${String(Math.floor(time / 60)).padStart(2, "0")}:${String(time % 60).padStart(2, "0")}`
}

export default function DoorJourneySummary({
  options,
  active,
  select,
}: {
  options: DoorJourney[]
  active: number
  select: (index: number) => void
}) {
  const { t, station, line } = useI18n()
  const trip = options[active]!
  const fastest = options[0]!
  const walkTime = (option: DoorJourney) => (option.access?.minutes ?? 0) + (option.egress?.minutes ?? 0)
  const minutes = (value: number) => t("door.minutes", { n: Math.round(value) })
  const changes =
    trip.changes === 0 ? t("door.direct") : t(trip.changes === 1 ? "door.oneChange" : "door.changes", { n: trip.changes })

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
        <span className="shrink-0 font-mono text-sm tabular-nums">{minutes(leg.minutes)}</span>
      </li>
    )
  }

  return (
    <section aria-labelledby="door-result" className="overflow-hidden rounded-lg border border-line-200 bg-surface-1">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-line-200 bg-surface-0 px-4 py-4 sm:px-5">
        <div>
          <h2 id="door-result" className="text-sm font-semibold">
            {t(`door.${trip.reason}`)}
          </h2>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-accent">≈ {minutes(trip.total)}</span>
            <span className="text-xs text-ink-600">{changes}</span>
          </p>
        </div>
        {trip.fare !== null && (
          <div className="text-right">
            <div className="font-mono text-xl tabular-nums">₹{trip.fare}</div>
            <div className="text-xs text-ink-600">{t("door.metroFare")}</div>
          </div>
        )}
      </header>
      {options.length > 1 && (
        <div className="border-b border-line-200 px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("door.options")}>
            {options.map((option, index) => (
              <button
                key={option.reason}
                type="button"
                aria-pressed={active === index}
                onClick={() => select(index)}
                className={`rounded-md border px-3 py-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${active === index ? "border-accent text-accent" : "border-line-200 hover:border-accent"}`}
              >
                {t(`door.${option.reason}`)} · {minutes(option.total)}
              </button>
            ))}
          </div>
          {trip.reason === "lessWalking" && (
            <p className="mt-2 text-xs text-ink-600">
              {t("door.walkSavings", { n: Math.round(walkTime(fastest) - walkTime(trip)) })}
            </p>
          )}
          {trip.reason === "fewerChanges" && <p className="mt-2 text-xs text-ink-600">{t("door.changeSavings")}</p>}
        </div>
      )}
      <ol className="divide-y divide-line-200 text-sm">
        {trip.access && walk(trip.access, t("door.walkTo", { station: station(trip.boarding) }))}
        {trip.trains.map((train, index) => (
          <li key={`${train.from}:${train.to}`} className="px-4 py-3 sm:px-5">
            <div className="flex items-start gap-3">
              <TrainFront size={19} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-ink-900">
                  {t(index ? "door.changeAt" : "door.boardAt", { station: station(train.from) })}
                </div>
                <div className="mt-0.5 text-xs text-ink-600">
                  {train.lines.map(line).join(" / ")} · {t("panel.towards", { place: station(train.towards) })}
                  {train.boardsAt !== null && ` · ${train.approximate ? "≈ " : ""}${clock(train.boardsAt)}`}
                </div>
                <div className="mt-1 text-sm text-ink-900">{t("door.getOff", { station: station(train.to) })}</div>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-ink-600">
                  {train.change ? <ArrowRightLeft size={13} aria-hidden="true" /> : <Clock size={13} aria-hidden="true" />}
                  {t(train.change ? "door.changeWait" : "door.boardWait", { n: Math.round(train.wait + train.change) })}
                </div>
              </div>
              <span className="shrink-0 font-mono tabular-nums">{minutes(train.ride)}</span>
            </div>
          </li>
        ))}
        {trip.egress && walk(trip.egress, t("door.walkDestination"))}
      </ol>
      <div className="border-t border-line-200 px-4 py-3 text-xs text-ink-600 sm:px-5">{t("door.estimateNote")}</div>
    </section>
  )
}
