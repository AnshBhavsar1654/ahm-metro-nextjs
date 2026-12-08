"use client"

import { CalendarClock, Download } from "lucide-react"
import PageHeader from "./PageHeader"
import { useI18n } from "@/i18n"
import { pdf as schedulePdf } from "@/lib/timetable-release.json"
import OfflineDownload from "./OfflineDownload"

const Schedule = () => {
  const { t } = useI18n()
  return (
    <div className="min-h-screen bg-surface-0 pb-10">
      <PageHeader title={t("schedule.title")} subtitle={t("schedule.subtitle")} />

      <div className="mx-auto mt-6 max-w-7xl space-y-4 px-5">
        <div className="grid items-start gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className="rounded-lg border border-line-200 bg-surface-1 p-4" aria-labelledby="schedule-download">
            <h2 id="schedule-download" className="text-lg font-semibold">
              {t("schedule.aria")}
            </h2>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-600">
              <CalendarClock strokeWidth={1.75} size={16} aria-hidden="true" />
              {t("schedule.effective")} <span className="font-mono text-ink-900">{t("schedule.date")}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={schedulePdf} download="Ahmedabad-Metro-Schedule.pdf" className="journey-action">
                <Download strokeWidth={1.75} size={16} aria-hidden="true" /> {t("schedule.download")}
              </a>
              <a
                href="#timetable-viewer"
                className="inline-flex min-h-11 items-center rounded-md border border-outline px-4 text-sm font-semibold text-accent hover:bg-surface-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
              >
                {t("schedule.view")}
              </a>
            </div>
          </section>
          <OfflineDownload className="" />
        </div>
        <section
          id="timetable-viewer"
          className="scroll-mt-20 overflow-hidden rounded-lg border border-line-200 bg-surface-1"
          aria-labelledby="schedule-preview"
        >
          <div className="border-b border-line-200 px-4 py-3">
            <h2 id="schedule-preview" className="text-base font-semibold">
              {t("schedule.view")}
            </h2>
            <p className="mt-1 text-sm text-ink-600">{t("schedule.note")}</p>
          </div>

          <object
            data={schedulePdf}
            type="application/pdf"
            aria-label={t("schedule.aria")}
            className="block h-[70vh] min-h-[420px] w-full"
          >
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-ink-600">
              {t("schedule.fallback")}
            </div>
          </object>
        </section>
      </div>
    </div>
  )
}

export default Schedule
