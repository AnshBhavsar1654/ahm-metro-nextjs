"use client"

export type OfflinePack = {
  version: string
  checkedAt: number
  pdf: string
  effectiveDate: string
}

export type DownloadProgress = { files: number; total: number }
export type OfflineFailure = "package" | "storage" | "connection"
type Reply = { status?: OfflinePack | null; failed?: boolean; code?: OfflineFailure; progress?: DownloadProgress }

export class OfflinePackError extends Error {
  constructor(readonly code: OfflineFailure) {
    super(code)
  }
}

export async function offlinePack(
  action: "offline-status" | "offline-download",
  onProgress?: (progress: DownloadProgress) => void,
) {
  const serviceWorker = navigator.serviceWorker
  const registered = await serviceWorker.getRegistration("/")
  if (!registered && action === "offline-status") return null
  const registration = registered ?? (await serviceWorker.register("/sw.js", { updateViaCache: "none" }))
  const active = registration.active ?? (await serviceWorker.ready).active
  if (!active) throw new Error("Offline worker did not activate")

  return new Promise<OfflinePack | null>((resolve, reject) => {
    const { port1, port2 } = new MessageChannel()
    const close = () => {
      clearTimeout(timer)
      port1.close()
    }
    const timeout = () => {
      close()
      reject(new Error("Offline worker did not reply"))
    }
    let timer = setTimeout(timeout, 25_000)
    port1.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.progress) {
        clearTimeout(timer)
        timer = setTimeout(timeout, 25_000)
        onProgress?.(data.progress)
      } else {
        close()
        if (data.failed) reject(new OfflinePackError(data.code ?? "connection"))
        else resolve(data.status ?? null)
      }
    }
    try {
      active.postMessage(action, [port2])
    } catch (error) {
      close()
      reject(error)
    }
  })
}
