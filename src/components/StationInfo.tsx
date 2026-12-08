"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Mountain, ArrowDownToLine, Search, DoorOpen, Accessibility, MapPin, ChevronDown } from "lucide-react"
import LineBadge from "./LineBadge"
import stationData from "@/data/stationData.json"
import PageHeader from "./PageHeader"
import { LINES, lineByCorridor, type Line } from "@/lib/lines"
import { STATION_LINES, networkName as toNetworkName, stationStatus, type GateEntry } from "@/lib/network"
import { useI18n } from "@/i18n"

// Lines still being built have no gate data yet, so they get no filter.
const filters: { key: string; line?: Line }[] = [
  { key: "all" },
  ...LINES.filter((l) => !l.wip).map((l) => ({ key: l.corridor, line: l })),
]

const SubHeading = ({ children }: { children: React.ReactNode }) => (
  <h3 className="font-sans text-sm font-semibold text-ink-900">{children}</h3>
)

const StationInfo = () => {
  const { t, station: localName, gate, facility } = useI18n()
  const [filter, setFilter] = useState("all")
  const [searchTerm, setSearchTerm] = useState("")

  const filteredStations = useMemo(() => {
    const term = searchTerm.trim().toLowerCase()
    // An interchange belongs to every line it serves, not just the one corridor its gate data is filed under.
    const servesFilter = (s: GateEntry) => {
      if (filter === "all") return true
      const name = toNetworkName(s.name)
      return name ? STATION_LINES[name]!.includes(lineByCorridor[filter]!.id) : s.corridor === filter
    }
    // Match the English name or the name in the rider's script.
    const matches = (s: GateEntry) =>
      !term ||
      s.name.toLowerCase().includes(term) ||
      String(localName(toNetworkName(s.name) || s.name))
        .toLowerCase()
        .includes(term)
    return stationData.filter((s) => servesFilter(s) && matches(s))
  }, [filter, searchTerm, localName])

  return (
    <div className="min-h-screen bg-surface-0 pb-10">
      <PageHeader title={t("info.title")} subtitle={t("info.subtitle")} />

      <div className="mx-auto mt-6 max-w-7xl px-5">
        <div className="mb-4 flex flex-col gap-3 rounded-lg border border-line-200 bg-surface-1 p-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="station-search" className="mb-1 block text-sm font-semibold">
              {t("info.search")}
            </label>
            <div className="relative">
              <Search
                strokeWidth={1.75}
                size={18}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-600"
              />
              <input
                id="station-search"
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="min-h-11 w-full rounded-md border border-outline bg-surface-0 py-2 pl-10 pr-4 text-sm text-ink-900 focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>
          </div>

          <label className="min-w-0 text-sm font-semibold sm:w-60">
            {t("info.filter")}
            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="mt-1 block min-h-11 w-full rounded-md border border-outline bg-surface-0 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            >
              {filters.map((f) => (
                <option key={f.key} value={f.key}>
                  {f.line ? t(`corridor.${f.line.id}`) : t("info.all")}
                </option>
              ))}
            </select>
          </label>
        </div>

        <p className="mb-6 font-mono text-xs text-ink-600" aria-live="polite">
          {t("info.showing", { n: filteredStations.length, total: stationData.length })}
        </p>

        {filteredStations.length === 0 && (
          <p className="rounded-lg border border-line-200 bg-surface-1 p-8 text-center text-sm text-ink-600">
            {t("info.noMatch", { term: searchTerm })}
          </p>
        )}

        {filteredStations.length > 0 && (
          <div className="divide-y divide-line-200 rounded-lg border border-line-200 bg-surface-1">
            {filteredStations.map((station, index) => {
              const line = lineByCorridor[station.corridor]
              const TypeIcon = station.type === "Underground" ? ArrowDownToLine : Mountain
              const networkName = toNetworkName(station.name)
              return (
                <details key={station.id} open={index === 0} className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-surface-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent group-open:bg-navy-100 sm:px-5 [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      {(networkName ? STATION_LINES[networkName]! : line ? [line.id] : []).map((id) => (
                        <LineBadge key={id} line={id} size="sm" />
                      ))}
                      <span className="font-semibold text-ink-900">{networkName ? localName(networkName) : station.name}</span>
                      {networkName && stationStatus(networkName) !== "operational" && (
                        <span className="mt-1 mr-2 inline-flex rounded-full border border-alert-600/40 bg-alert-600/10 px-2 py-0.5 text-[11px] font-semibold text-alert-600">
                          {t(`status.${stationStatus(networkName)}`)}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-xs text-ink-600">
                        <TypeIcon size={12} aria-hidden="true" /> {t(`station.${station.type}`)}
                      </span>
                    </span>
                    <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-ink-600 group-open:rotate-180" />
                  </summary>

                  <div className="grid gap-4 border-t border-line-200 p-4 sm:grid-cols-2 sm:px-5">
                    <div>
                      <SubHeading>{t("info.gates")}</SubHeading>
                      <ul className="mt-3 space-y-2">
                        {station.gates.map((g) => (
                          <li key={g} className="flex items-start gap-2 text-sm text-ink-900">
                            <DoorOpen size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-ink-600" />
                            {gate(g)}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <SubHeading>{t("info.facilities")}</SubHeading>
                      {station.facilities.length > 0 ? (
                        <ul className="mt-3 space-y-2">
                          {station.facilities.map((f) => (
                            <li key={f} className="flex items-start gap-2 text-sm text-ink-900">
                              <Accessibility size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-ink-600" />
                              {facility(f)}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-sm text-ink-600">{t("info.noFacilities")}</p>
                      )}
                    </div>
                    {networkName && (
                      <Link
                        href={`/stations?station=${encodeURIComponent(networkName)}`}
                        className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-accent underline-offset-2 hover:underline sm:col-span-2"
                      >
                        <MapPin size={14} strokeWidth={2} aria-hidden="true" /> {t("info.nextLink")}
                      </Link>
                    )}
                  </div>
                </details>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export default StationInfo
