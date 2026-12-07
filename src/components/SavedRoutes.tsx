"use client"

import { useState } from "react"
import { ArrowRightLeft, Pencil, Trash2 } from "lucide-react"
import { useI18n } from "@/i18n"
import { canUseSavedStation, removeRoute, renameRoute, ROUTE_NAME_MAX, type SavedRoute } from "@/lib/personalization"
import type { Journey } from "@/lib/recent"

const actionClass =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-900 hover:bg-surface-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"

function SavedRouteRow({ route, run, disabled }: { route: SavedRoute; run: (journey: Journey) => void; disabled: boolean }) {
  const { t, station } = useI18n()
  const [name, setName] = useState<string | null>(null)
  const endpoints = `${station(route.from)} → ${station(route.to)}`
  const label = route.name || endpoints
  const unavailable = !canUseSavedStation(route.from) || !canUseSavedStation(route.to)

  return (
    <li className="border-t border-line-200 py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <div className="min-w-0">
          <button
            type="button"
            className={`${actionClass} justify-start break-words px-0 text-left`}
            disabled={disabled || unavailable}
            onClick={() => run(route)}
          >
            {label}
          </button>
          {route.name && <p className="break-words text-xs text-ink-600">{endpoints}</p>}
          {unavailable && <p className="text-xs text-ink-600">{t("personal.savedRouteUnavailable")}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            className={actionClass}
            disabled={disabled || unavailable}
            onClick={() => run({ from: route.to, to: route.from })}
            aria-label={t("personal.reverseNamed", { route: label })}
          >
            <ArrowRightLeft size={16} aria-hidden="true" /> {t("personal.reverse")}
          </button>
          <button
            type="button"
            className={actionClass}
            aria-expanded={name !== null}
            aria-label={t("personal.renameNamed", { route: label })}
            onClick={() => setName(name === null ? route.name : null)}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={actionClass}
            aria-label={t("personal.removeNamed", { route: label })}
            onClick={() => removeRoute(route)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      {name !== null && (
        <form
          className="mt-2 flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            renameRoute(route, name)
            setName(null)
          }}
        >
          <label className="min-w-0 flex-1 text-sm font-medium text-ink-900">
            {t("personal.routeName")}
            <input
              type="text"
              value={name}
              maxLength={ROUTE_NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              className="mt-1 block min-h-10 w-full rounded-md border border-line-200 bg-surface-0 px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            />
          </label>
          <button type="submit" className={`${actionClass} border border-line-200`}>
            {t("personal.saveName")}
          </button>
          <button type="button" className={actionClass} onClick={() => setName(null)}>
            {t("personal.cancel")}
          </button>
        </form>
      )}
    </li>
  )
}

export default function SavedRoutes({
  routes,
  run,
  disabled,
}: {
  routes: SavedRoute[]
  run: (journey: Journey) => void
  disabled: boolean
}) {
  const { t } = useI18n()
  if (!routes.length) return null

  return (
    <section className="mb-5" aria-label={t("personal.savedRoutes")}>
      <h2 className="mb-2 text-sm font-semibold text-ink-900">{t("personal.savedRoutes")}</h2>
      <ul className="max-h-72 overflow-y-auto px-1">
        {routes.map((route) => (
          <SavedRouteRow key={JSON.stringify([route.from, route.to])} route={route} run={run} disabled={disabled} />
        ))}
      </ul>
    </section>
  )
}
