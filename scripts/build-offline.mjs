import { createHash } from "node:crypto"
import { readFile, readdir, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { build, normalizePath } from "vite"

const project = process.cwd()
const sourceDir = normalizePath(resolve(project, "src"))
const publicDir = resolve(project, "public")
const outDir = resolve(publicDir, "offline")
const release = JSON.parse(await readFile("src/lib/timetable-release.json", "utf8"))
const sha256 = (data) => createHash("sha256").update(data).digest("hex")

await build({
  configFile: false,
  root: resolve(project, "src/offline"),
  base: "/offline/",
  publicDir: false,
  resolve: { alias: { "@": sourceDir } },
  plugins: [
    {
      // Next.js needs this boundary in source. The standalone app runs entirely in the browser.
      name: "offline-client-directives",
      enforce: "pre",
      transform(code, id) {
        if (!id.startsWith(sourceDir + "/") || !/\.tsx?$/.test(id)) return
        const directive = /^(?:"use client"|'use client');?[ \t]*(?=\r?\n|$)/
        if (directive.test(code)) return { code: code.replace(directive, (line) => " ".repeat(line.length)), map: null }
      },
    },
  ],
  define: { "process.env.NEXT_PUBLIC_API_BASE_URL": JSON.stringify("") },
  esbuild: { jsx: "automatic" },
  css: { postcss: project },
  build: {
    outDir,
    emptyOutDir: true,
    modulePreload: { polyfill: false },
    rollupOptions: {
      onwarn(warning, warn) {
        // Rollup already ignores the misplaced PURE markers in these Zod dependency comments.
        if (
          warning.code === "INVALID_ANNOTATION" &&
          /\/node_modules\/zod\/v4\/core\/(?:util|regexes)\.js$/.test(warning.id ?? "") &&
          warning.message.includes("@__PURE__")
        ) {
          return
        }
        warn(warning)
      },
      output: {
        manualChunks: {
          "react-runtime": ["react", "react-dom/client", "react/jsx-runtime"],
        },
      },
    },
  },
})

const paths = [
  "/offline/index.html",
  ...(await readdir(resolve(outDir, "assets"))).sort().map((name) => "/offline/assets/" + name),
  release.pdf,
]
const assets = await Promise.all(
  paths.map(async (path) => {
    const content = await readFile(resolve(publicDir, "." + path))
    return { path, size: content.byteLength, digest: sha256(content) }
  }),
)
const version = sha256(JSON.stringify({ release, assets })).slice(0, 24)
await writeFile(resolve(outDir, "pack.json"), JSON.stringify({ version, release, assets }))
