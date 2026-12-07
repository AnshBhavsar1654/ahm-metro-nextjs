import { createHash } from "node:crypto"
import { readFile, readdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { build } from "vite"

const project = process.cwd()
const publicDir = resolve(project, "public")
const outDir = resolve(publicDir, "offline")
const release = JSON.parse(await readFile("src/lib/timetable-release.json", "utf8"))
const sha256 = (data) => createHash("sha256").update(data).digest("hex")

await build({
  configFile: false,
  root: resolve(project, "src/offline"),
  base: "/offline/",
  publicDir: false,
  resolve: { alias: { "@": resolve(project, "src") } },
  define: { "process.env.NEXT_PUBLIC_API_BASE_URL": JSON.stringify("") },
  esbuild: { jsx: "automatic" },
  css: { postcss: project },
  build: { outDir, emptyOutDir: true, modulePreload: { polyfill: false } },
})

const paths = [
  "/offline/index.html",
  ...(await readdir(resolve(outDir, "assets"))).sort().map((name) => "/offline/assets/" + name),
  release.pdf,
  "/logo192.png",
  "/logo512.png",
  "/manifest.json",
]
const assets = await Promise.all(
  paths.map(async (path) => {
    const content = await readFile(resolve(publicDir, "." + path))
    return { path, size: content.byteLength, digest: sha256(content) }
  }),
)
const version = sha256(JSON.stringify({ release, assets })).slice(0, 24)
await writeFile(resolve(outDir, "pack.json"), JSON.stringify({ version, release, assets }))
