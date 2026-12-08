"use client"

import { useState } from "react"
import Link from "next/link"
import {
  Users,
  Accessibility,
  TriangleAlert,
  TrendingUp,
  SignpostBig,
  CreditCard,
  TicketCheck,
  Droplets,
  HeartPulse,
  Armchair,
  ArrowUpDown,
  MonitorPlay,
  Toilet,
  Tv,
  Megaphone,
  DoorOpen,
  Route,
  HandHelping,
  Info,
  LifeBuoy,
  Flame,
  FireExtinguisher,
  Map,
  Phone,
  Bell,
  Siren,
} from "lucide-react"
import type { Icon } from "@/lib/types"
import PageHeader from "./PageHeader"
import { useI18n } from "@/i18n"

const categories = [
  { id: "passengers", icon: Users },
  { id: "differently-abled", icon: Accessibility },
  { id: "emergency", icon: TriangleAlert },
]

type Facility = { key: string; icon: Icon; described?: boolean }

type FacilityGroup = { title: string; facilities: Facility[] }

const facilityGroups: Record<string, FacilityGroup[]> = {
  passengers: [
    {
      title: "stationMovement",
      facilities: [
        { key: "escalators", icon: TrendingUp },
        { key: "signage", icon: SignpostBig },
        { key: "lifts", icon: ArrowUpDown },
        { key: "seating", icon: Armchair },
      ],
    },
    {
      title: "ticketsInformation",
      facilities: [
        { key: "smartCard", icon: CreditCard },
        { key: "tvm", icon: TicketCheck },
        { key: "displays", icon: MonitorPlay },
        { key: "pa", icon: Megaphone },
        { key: "tv", icon: Tv },
      ],
    },
    {
      title: "stationAmenities",
      facilities: [
        { key: "water", icon: Droplets },
        { key: "washrooms", icon: Toilet },
        { key: "firstAid", icon: HeartPulse },
      ],
    },
  ],
  "differently-abled": [
    {
      title: "platformAccess",
      facilities: [
        { key: "wideGates", icon: DoorOpen },
        { key: "ramps", icon: TrendingUp },
        { key: "tactile", icon: Route },
        { key: "braille", icon: ArrowUpDown },
      ],
    },
    {
      title: "boardingAssistance",
      facilities: [
        { key: "wheelchairs", icon: Accessibility },
        { key: "wheelchairSpace", icon: Accessibility },
        { key: "assistance", icon: HandHelping },
      ],
    },
    {
      title: "stationAccessibility",
      facilities: [
        { key: "accessibleWashrooms", icon: Toilet },
        { key: "lowCounters", icon: Info },
      ],
    },
  ],
  emergency: [
    {
      title: "emergencyHelp",
      facilities: [
        { key: "alarm", described: true, icon: Phone },
        { key: "exitSignage", described: true, icon: SignpostBig },
        { key: "evacuationMaps", described: true, icon: Map },
        { key: "stretchers", described: true, icon: HeartPulse },
      ],
    },
    {
      title: "platformSafety",
      facilities: [
        { key: "stopPlunger", described: true, icon: LifeBuoy },
        { key: "tripSystem", described: true, icon: TriangleAlert },
        { key: "callPoint", described: true, icon: Bell },
      ],
    },
    {
      title: "fireEvacuation",
      facilities: [
        { key: "fireAlarm", described: true, icon: Flame },
        { key: "extinguishers", described: true, icon: FireExtinguisher },
        { key: "hose", described: true, icon: Flame },
        { key: "detrainment", described: true, icon: Route },
        { key: "smoke", described: true, icon: Siren },
      ],
    },
  ],
}

const Facilities = () => {
  const { t } = useI18n()
  const [selected, setSelected] = useState("passengers")

  return (
    <div className="min-h-screen bg-surface-0 pb-10">
      <PageHeader title={t("fac.title")} subtitle={t("fac.subtitle")} />

      <div className="mx-auto mt-6 max-w-7xl px-5">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("fac.tabs")}>
          {categories.map(({ id, icon: Icon }) => {
            const isActive = selected === id
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setSelected(id)}
                className={
                  "flex min-h-11 items-center gap-2 rounded-md border px-3 py-2 text-left text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent " +
                  (isActive
                    ? "border-accent bg-navy-100 text-ink-900"
                    : "border-line-200 bg-surface-1 text-ink-900 hover:border-accent")
                }
              >
                <Icon strokeWidth={1.75} size={17} aria-hidden="true" />
                {t(`fac.cat.${id}`)}
              </button>
            )
          })}
        </div>

        <div className="mt-4 grid divide-y divide-line-200 rounded-lg border border-line-200 bg-surface-1 md:grid-cols-3 md:divide-x md:divide-y-0">
          {facilityGroups[selected]!.map(({ title, facilities }) => (
            <section key={title} className="min-w-0 p-4 sm:p-5">
              <h2 className="text-lg font-semibold text-ink-900">{t(`fac.group.${title}`)}</h2>
              <ul className="mt-2 divide-y divide-line-200">
                {facilities.map(({ key, described, icon: Icon }) => (
                  <li key={key} className="flex items-start gap-2.5 py-2.5">
                    <Icon strokeWidth={1.75} size={17} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium leading-snug text-ink-900">{t(`fac.${key}`)}</h3>
                      {described && <p className="mt-1 text-sm leading-relaxed text-ink-600">{t(`fac.${key}Text`)}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-200 bg-surface-1 px-4 py-3">
          <p className="text-sm text-ink-600">{t("info.subtitle")}</p>
          <Link
            href="/stations-info"
            className="inline-flex min-h-9 items-center font-semibold text-accent underline underline-offset-2"
          >
            {t("info.title")}
          </Link>
        </div>
      </div>
    </div>
  )
}

export default Facilities
