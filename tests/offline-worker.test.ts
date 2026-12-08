// @vitest-environment node
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"
import { expect, test } from "vitest"

const origin = "https://metro.test"
const shell = "/offline/index.html"
const pdf = "/schedule.pdf"
const script = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8")
const assets: Record<string, string> = {
  [shell]: "<main>Metro tools</main>",
  "/offline/assets/app.js": "run()",
  "/offline/assets/app.css": "body{}",
  [pdf]: "%PDF",
}

function worker() {
  const stores = new Map<string, Map<string, Response>>()
  const listeners = new Map<string, (event: Record<string, unknown>) => void>()
  let version = "a".repeat(24)
  let brokenAsset = ""
  let online = true
  let networkCalls = 0
  const network = async (request: string | Request) => {
    networkCalls += 1
    if (!online) throw new Error("offline")
    const path = typeof request === "string" ? request : new URL(request.url).pathname
    if (path === "/offline/pack.json") {
      return Response.json({
        version,
        release: { pdf, effectiveDate: "2026-05-18" },
        assets: Object.entries(assets).map(([path, body]) => ({
          path,
          size: Buffer.byteLength(body),
          digest: createHash("sha256").update(body).digest("hex"),
        })),
      })
    }
    if (path === brokenAsset) return new Response("invalid download")
    return new Response(assets[path] ?? "online response")
  }
  runInNewContext(script, {
    AbortSignal,
    crypto,
    Response,
    URL,
    Uint8Array,
    fetch: network,
    self: {
      location: { origin },
      addEventListener: (name: string, listener: (event: Record<string, unknown>) => void) => listeners.set(name, listener),
    },
    caches: {
      open: async (name: string) => {
        const store = stores.get(name) ?? new Map()
        stores.set(name, store)
        return {
          put: async (path: string, response: Response) => {
            store.set(path, response.clone())
          },
        }
      },
      match: async (path: string, { cacheName }: { cacheName: string }) => stores.get(cacheName)?.get(path)?.clone(),
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
    },
  })
  return {
    async message(action: string) {
      const replies: unknown[] = []
      let handled: Promise<void> | undefined
      listeners.get("message")!({
        data: action,
        ports: [{ postMessage: (reply: unknown) => replies.push(reply), close() {} }],
        waitUntil: (value: Promise<void>) => {
          handled = value
        },
      })
      await handled
      return replies.at(-1)
    },
    fetch(path: string, mode = "navigate", method = "GET") {
      let response: Promise<Response> | undefined
      listeners.get("fetch")!({
        request: { url: origin + path, mode, method },
        respondWith: (result: Promise<Response>) => {
          response = result
        },
      })
      return response
    },
    interruptUpdate() {
      version = "b".repeat(24)
      brokenAsset = "/offline/assets/app.css"
    },
    disconnect() {
      online = false
    },
    calls() {
      return networkCalls
    },
  }
}

test("opens the downloaded shell, its code, and timetable without caching journey requests", async () => {
  const app = worker()
  expect(await app.message("offline-status")).toEqual({ status: null })
  expect(await app.message("offline-download")).toMatchObject({ status: { version: "a".repeat(24) } })
  app.disconnect()
  expect(await (await app.fetch("/routes?from=Thaltej&to=Paldi"))?.text()).toBe(assets[shell])
  expect(await (await app.fetch("/offline/assets/app.js", "cors"))?.text()).toBe(assets["/offline/assets/app.js"])
  expect(await (await app.fetch(pdf + "?offline=1", "cors"))?.text()).toBe(assets[pdf])
  expect(app.fetch("/api/journey", "cors", "POST")).toBeUndefined()
})

test("keeps the previous complete download when an update has a corrupt file", async () => {
  const app = worker()
  const first = await app.message("offline-download")
  app.interruptUpdate()
  expect(await app.message("offline-download")).toEqual({ failed: true, code: "package" })
  expect(await app.message("offline-status")).toEqual(first)
  app.disconnect()
  const calls = app.calls()
  expect(await (await app.fetch("/offline"))?.text()).toBe(assets[shell])
  expect(app.calls()).toBe(calls)
})
