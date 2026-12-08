"use client"

import { useEffect, useState } from "react"
import { ArrowRight, Download } from "lucide-react"
import { useI18n } from "@/i18n"
import { useOnline } from "@/lib/online"
import { OfflinePackError, offlinePack, type DownloadProgress, type OfflineFailure, type OfflinePack } from "@/lib/offline-pack"

export default function OfflineDownload({
  inOfflineTools = false,
  className = "my-3",
}: {
  inOfflineTools?: boolean
  className?: string
}) {
  const { t, locale } = useI18n()
  const online = useOnline()
  const [supported, setSupported] = useState(false)
  const [ready, setReady] = useState(false)
  const [pack, setPack] = useState<OfflinePack | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<DownloadProgress>()
  const [failure, setFailure] = useState<OfflineFailure | null>(null)

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("caches" in window)) return
    setSupported(true)
    let cancelled = false
    offlinePack("offline-status")
      .then((value) => {
        if (!cancelled) setPack(value)
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [online])

  const download = async () => {
    setBusy(true)
    setProgress(undefined)
    setFailure(null)
    try {
      const next = await offlinePack("offline-download", setProgress)
      if (inOfflineTools && next && next.version !== pack?.version) {
        window.location.replace("/offline" + window.location.search)
      } else {
        setPack(next)
      }
    } catch (error) {
      setFailure(error instanceof OfflinePackError ? error.code : "connection")
    } finally {
      setBusy(false)
    }
  }

  if (!supported) return null
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" })
  const checked = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
  return (
    <section
      aria-label={t("offline.title")}
      className={`rounded-lg border border-line-200 bg-surface-1 p-4 text-left text-ink-900 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{t("offline.title")}</h2>
          <p className="mt-1 text-sm text-ink-600">{t("offline.description")}</p>
        </div>
        <button
          type="button"
          onClick={download}
          disabled={!ready || !online || busy}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-outline bg-surface-1 px-3 text-sm font-semibold text-accent hover:border-accent hover:bg-surface-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
        >
          <Download size={16} aria-hidden="true" />
          {t(busy ? "offline.downloading" : pack ? "offline.update" : "offline.download")}
        </button>
      </div>
      {busy && progress && (
        <progress
          value={progress.files}
          max={progress.total}
          aria-label={t("offline.downloading")}
          className="mt-3 h-2 w-full accent-accent"
        />
      )}
      {failure && (
        <p role="alert" className="mt-3 text-sm text-alert-600">
          {t(
            failure === "package"
              ? "offline.packageUnavailable"
              : failure === "storage"
                ? "offline.storageFull"
                : pack
                  ? "offline.updateFailed"
                  : "offline.downloadFailed",
          )}
        </p>
      )}
      {pack && (
        <div className="mt-3 border-t border-line-200 pt-3">
          <p role="status" className="text-sm font-semibold text-go-600">
            {t("offline.ready")}
          </p>
          <p className="mt-1 text-xs text-ink-600">
            {t("offline.freshness", {
              effective: date.format(new Date(pack.effectiveDate)),
              checked: checked.format(pack.checkedAt),
            })}
          </p>
          {inOfflineTools ? (
            <a
              href={pack.pdf + "?offline=1"}
              download="Ahmedabad-Metro-Schedule.pdf"
              className="mt-2 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-accent hover:underline"
            >
              <Download size={16} aria-hidden="true" /> {t("schedule.download")}
            </a>
          ) : (
            // Request a document so the service worker can open the standalone offline screen.
            // eslint-disable-next-line @next/next/no-html-link-for-pages
            <a
              href="/offline"
              className="mt-2 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-accent hover:underline"
            >
              {t("offline.open")} <ArrowRight size={16} aria-hidden="true" />
            </a>
          )}
        </div>
      )}
      {!online && ready && !pack && <p className="mt-2 text-sm text-ink-600">{t("offline.connectToDownload")}</p>}
    </section>
  )
}
