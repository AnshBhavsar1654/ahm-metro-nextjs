"use client"

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, ArrowRightLeft, Pencil, Star } from "lucide-react"
import { useI18n } from "@/i18n"
import { ALL_STATIONS, isOperational } from "@/lib/network"
import { setCommuteStation, usePersonalization } from "@/lib/personalization"
import { JourneyLocationInput, stationInput } from "./JourneyLocationInput"

const actionClass =
  "inline-flex min-h-10 items-center gap-2 rounded-md px-2 text-sm font-semibold text-accent hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"

function CommuteStation({ slot, saved }: { slot: "home" | "work"; saved: string | null }) {
  const { t } = useI18n()
  const label = t(`personal.${slot}Station`)
  const [draft, setDraft] = useState<{ saved: string | null; value: ReturnType<typeof stationInput> }>()
  const value = draft?.saved === saved ? draft.value : stationInput(saved ?? "")

  return (
    <div>
      <JourneyLocationInput
        label={label}
        value={value}
        stations={ALL_STATIONS}
        stationOnly
        onChange={(next) => {
          setDraft({ saved, value: next })
          if (next.point?.kind === "station") setCommuteStation(slot, next.point.name)
        }}
      />
      {saved && (
        <button type="button" className={actionClass} onClick={() => setCommuteStation(slot, null)}>
          {t(`personal.remove${slot === "home" ? "Home" : "Work"}`)}
        </button>
      )}
    </div>
  )
}

export default function YourCommute() {
  const { t, station, locale } = useI18n()
  const { data, ready } = usePersonalization()
  const [editing, setEditing] = useState(false)
  if (!ready) return null

  const { home, work, commuteEstimate: estimate, favourites } = data
  const hasCommute = home !== null && work !== null && home !== work && isOperational(home) && isOperational(work)
  const hasClosedStation = (home !== null && !isOperational(home)) || (work !== null && !isOperational(work))
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })

  return (
    <section
      aria-label={t("personal.commute")}
      className="mt-3 rounded-lg border border-line-200 bg-surface-1 p-4 text-left text-ink-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="font-sans text-base font-semibold">{t("personal.commute")}</h2>
        <button type="button" className={actionClass} aria-expanded={editing} onClick={() => setEditing(!editing)}>
          <Pencil size={14} aria-hidden="true" />
          {t(editing ? "personal.done" : home || work ? "personal.editCommute" : "personal.setupCommute")}
        </button>
      </div>

      {editing && (
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <CommuteStation slot="home" saved={home} />
          <CommuteStation slot="work" saved={work} />
        </div>
      )}
      {hasClosedStation && <p className="mt-2 text-sm text-ink-600">{t("personal.commuteUnavailable")}</p>}
      {home && work && home === work && <p className="mt-2 text-sm text-ink-600">{t("routes.different")}</p>}
      {!editing && !hasCommute && (home || work) && (
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-2 text-sm">
          {home && (
            <div>
              <dt className="text-ink-600">{t("personal.homeStation")}</dt>
              <dd>{station(home)}</dd>
            </div>
          )}
          {work && (
            <div>
              <dt className="text-ink-600">{t("personal.workStation")}</dt>
              <dd>{station(work)}</dd>
            </div>
          )}
        </dl>
      )}

      {hasCommute && (
        <div className="mt-2 space-y-2">
          <p className="text-sm text-ink-600">
            {station(home)} → {station(work)}
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link className={actionClass} href={`/routes?${new URLSearchParams({ from: home, to: work })}`}>
              {t("personal.homeToWork")} <ArrowRight size={16} aria-hidden="true" />
            </Link>
            <Link className={actionClass} href={`/routes?${new URLSearchParams({ from: work, to: home })}`}>
              <ArrowRightLeft size={16} aria-hidden="true" /> {t("personal.workToHome")}
            </Link>
          </div>
          {estimate && (
            <div className="border-t border-line-200 pt-2">
              <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <div>
                  <dt className="text-ink-600">{t("personal.estimatedJourney")}</dt>
                  <dd className="font-semibold tabular-nums">{t("door.minutes", { n: number.format(estimate.minutes) })}</dd>
                </div>
                <div>
                  <dt className="text-ink-600">{t("door.metroFare")}</dt>
                  <dd className="font-semibold tabular-nums">
                    {estimate.fare === null ? t("personal.fareUnavailable") : `₹${number.format(estimate.fare)}`}
                  </dd>
                </div>
              </dl>
              {estimate.rideOnly && <p className="mt-2 text-xs text-ink-600">{t("door.rideEstimate")}</p>}
              <p className="mt-2 text-xs text-ink-600">
                {t("personal.lastChecked", {
                  time: new Intl.DateTimeFormat(locale, {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Asia/Kolkata",
                  }).format(estimate.checkedAt),
                })}
              </p>
            </div>
          )}
        </div>
      )}

      {favourites.length > 0 && (
        <div className="mt-3 border-t border-line-200 pt-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Star size={15} aria-hidden="true" /> {t("personal.favourites")}
          </h3>
          <ul className="mt-1 flex flex-wrap gap-x-2">
            {favourites.map((name) => (
              <li key={name}>
                <Link className={actionClass} href={`/stations?${new URLSearchParams({ station: name })}`}>
                  {station(name)}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
