const MAPS_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "maps.google.com",
  "google.com",
  "www.google.com",
  "google.co.in",
  "www.google.co.in",
])

export function isAllowedMapsUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      MAPS_HOSTS.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    )
  } catch {
    return false
  }
}

/** Accept a URL by itself or the link embedded in a Maps share message. */
export function normalizeMapsLink(value: string): string | null {
  const text = value.trim()
  if (!text) return null
  const standalone = text.includes("://") ? text : `https://${text}`
  const links = text.match(/https?:\/\/[^\s<>"“”]+/gi) ?? []
  for (const candidate of [standalone, ...links]) {
    const link = candidate.replace(/[),.;!\]]+$/, "")
    if (!/\s/.test(link) && isAllowedMapsUrl(link)) return link
  }
  return null
}
