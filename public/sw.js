const METADATA = "ahmedabad-metro-offline-meta-v1"
const PACK_PATH = "/offline/pack.json"
const ENTRY_PATH = "/offline/index.html"
const POINTER = "/offline/active-pack"
const CACHE_PREFIX = "ahmedabad-metro-offline-pack-"
const APP_PATHS = new Set(["/offline", "/offline/", ENTRY_PATH])

class OfflineDownloadError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

function isTimetable(path) {
  return /^\/[\w.-]+\.pdf$/i.test(path)
}

function isAsset(path) {
  return path === ENTRY_PATH || /^\/offline\/assets\/[\w.-]+\.(js|css)$/.test(path)
}

function validatePack(pack) {
  if (
    !pack ||
    !/^[a-f0-9]{24}$/.test(pack.version) ||
    !isTimetable(pack.release?.pdf ?? "") ||
    !/^\d{4}-\d{2}-\d{2}$/.test(pack.release?.effectiveDate ?? "") ||
    !Array.isArray(pack.assets) ||
    pack.assets.length > 50 ||
    !pack.assets.every(
      ({ path, size, digest }) =>
        (isAsset(path) || path === pack.release.pdf) &&
        Number.isSafeInteger(size) &&
        size > 0 &&
        size < 5_000_000 &&
        /^[a-f0-9]{64}$/.test(digest),
    )
  )
    throw new OfflineDownloadError("package")
  const paths = pack.assets.map(({ path }) => path)
  if (
    !paths.includes(ENTRY_PATH) ||
    !paths.includes(pack.release.pdf) ||
    !paths.some((path) => path.endsWith(".js")) ||
    !paths.some((path) => path.endsWith(".css"))
  ) {
    throw new OfflineDownloadError("package")
  }
  return pack
}

async function readPointer() {
  const response = await caches.match(POINTER, { cacheName: METADATA })
  return response ? response.json() : null
}

function matchPack(record, path) {
  if (!record?.paths.includes(path)) return undefined
  return caches.match(path, { cacheName: record.cacheName })
}

async function isComplete(record) {
  if (!record) return false
  const entries = await Promise.all(record.paths.map((path) => matchPack(record, path)))
  return entries.every(Boolean)
}

function status(record) {
  return record ? { version: record.version, checkedAt: record.checkedAt, ...record.release } : null
}

async function downloadedStatus() {
  const pointer = await readPointer()
  if (await isComplete(pointer?.active)) return status(pointer.active)
  if (await isComplete(pointer?.previous)) return status(pointer.previous)
  return null
}

async function fetchChecked(path) {
  const response = await fetch(path, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000) })
  if (!response.ok || response.status !== 200) throw new OfflineDownloadError("package")
  return response
}

async function verifiedAsset(asset) {
  const response = await fetchChecked(asset.path)
  const body = await response.clone().arrayBuffer()
  const digest = await crypto.subtle.digest("SHA-256", body)
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  if (body.byteLength !== asset.size || hex !== asset.digest) throw new OfflineDownloadError("package")
  return response
}

let download
const listeners = new Set()

function reportProgress(files, total) {
  for (const port of listeners) port.postMessage({ progress: { files, total } })
}

async function downloadPack() {
  const pack = validatePack(await (await fetchChecked(PACK_PATH)).json().catch(() => null))
  const old = await readPointer()
  const active = (await isComplete(old?.active)) ? old.active : null
  const previous = active ?? ((await isComplete(old?.previous)) ? old.previous : null)
  const meta = await caches.open(METADATA)
  if (active?.version === pack.version) {
    const refreshed = { ...active, checkedAt: Date.now() }
    await meta.put(POINTER, Response.json({ ...old, active: refreshed }))
    return status(refreshed)
  }

  const cacheName = CACHE_PREFIX + pack.version + "-" + crypto.randomUUID()
  const cache = await caches.open(cacheName)
  try {
    reportProgress(0, pack.assets.length)
    // Only publish this cache after every file has been verified and saved.
    for (const [index, asset] of pack.assets.entries()) {
      await cache.put(asset.path, await verifiedAsset(asset))
      reportProgress(index + 1, pack.assets.length)
    }
    const next = {
      cacheName,
      version: pack.version,
      release: pack.release,
      checkedAt: Date.now(),
      paths: pack.assets.map(({ path }) => path),
    }
    await meta.put(POINTER, Response.json({ active: next, previous }))
    // Retain one complete prior release for already-open tabs and interrupted updates.
    const retained = [next.cacheName, previous?.cacheName]
    const names = await caches.keys()
    await Promise.allSettled(
      names.filter((name) => name.startsWith(CACHE_PREFIX) && !retained.includes(name)).map((name) => caches.delete(name)),
    )
    return status(next)
  } catch (error) {
    const pointer = await readPointer()
    if (pointer?.active.cacheName !== cacheName) await caches.delete(cacheName)
    throw error
  }
}

self.addEventListener("message", (event) => {
  const port = event.ports[0]
  if (!port || !["offline-status", "offline-download"].includes(event.data)) return
  event.waitUntil(
    (async () => {
      try {
        if (event.data === "offline-status") {
          port.postMessage({ status: await downloadedStatus() })
          return
        }
        listeners.add(port)
        download ??= downloadPack().finally(() => {
          download = undefined
        })
        port.postMessage({ status: await download })
      } catch (error) {
        const code =
          error instanceof OfflineDownloadError ? error.code : error?.name === "QuotaExceededError" ? "storage" : "connection"
        port.postMessage({ failed: true, code })
      } finally {
        listeners.delete(port)
        port.close()
      }
    })(),
  )
})

async function offlinePage(pointer) {
  if (await isComplete(pointer?.active)) return matchPack(pointer.active, ENTRY_PATH)
  if (await isComplete(pointer?.previous)) return matchPack(pointer.previous, ENTRY_PATH)
  return undefined
}

async function navigate(request, path) {
  const pointer = await readPointer().catch(() => null)
  if (APP_PATHS.has(path)) {
    const page = await offlinePage(pointer)
    if (page) return page
  }
  try {
    // Leave normal online navigation and legitimate 4xx responses intact.
    const response = await fetch(request, { signal: AbortSignal.timeout(3500) })
    if (response.status < 500) return response
    return (await offlinePage(pointer)) ?? response
  } catch (error) {
    const page = await offlinePage(pointer)
    if (page) return page
    throw error
  }
}

async function packAsset(request, path) {
  const pointer = await readPointer().catch(() => null)
  const cached = (await matchPack(pointer?.active, path)) ?? (await matchPack(pointer?.previous, path))
  return cached ?? fetch(request)
}

self.addEventListener("fetch", (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return
  if (url.search === "?offline=1" && isTimetable(url.pathname)) {
    event.respondWith(packAsset(request, url.pathname))
  } else if (request.mode === "navigate") {
    event.respondWith(navigate(request, url.pathname))
  } else if (!url.search && url.pathname !== ENTRY_PATH && isAsset(url.pathname)) {
    event.respondWith(packAsset(request, url.pathname))
  }
})
