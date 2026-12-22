// Traffic (#528): where visits come from and which pages they see, for the Umami panel. The page
// reports to the site's own Worker (`TRAFFIC_PATH`); the Worker checks the report and forwards it
// (src/worker/traffic.ts). Umami's script is never loaded: nothing in the browser talks to it.
//
// Shared by the page and the Worker, so both hold one rule for what a report may carry:
//   - the path, with only the five `utm_` parameters, each cut short; no other parameter, no hash;
//   - the referrer as an origin only; the site's own origin is no referrer;
//   - the title, the browser's language and the screen as `WxH`, each bounded;
//   - for a named event, one name of TRAFFIC_EVENTS.
// Never from the private part (`/_…`) or the tester path (`/t`, `/t/…`): an invitation's key is in
// that address and must not leave the site.

/** The endpoint, under /api/ (the Worker runs first there). A neutral name: blockers match words. */
export const TRAFFIC_PATH = "/api/page"

/** The named events: the game started, a contact link followed, the CV's PDF downloaded. */
export const TRAFFIC_EVENTS = ["game-start", "contact", "cv-download"] as const
export type TrafficEvent = (typeof TRAFFIC_EVENTS)[number]

/** The window event a page announces a named event with: `detail` is its name. The sender, which
 *  loads after the page, listens for it; one announced before it has loaded is not reported. */
export const TRAFFIC_SIGNAL = "strm:traffic"

export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
] as const
export const UTM_MAX = 80
export const PATH_MAX = 200
export const TITLE_MAX = 120

/** What the page sends. Every field but `url` is optional; nothing else is accepted. */
export interface TrafficReport {
  /** The path and its `utm_` parameters, as `reduceAddress` makes it. */
  url: string
  /** An origin (`https://example.com`), or absent. */
  referrer?: string
  title?: string
  language?: string
  /** `1440x900`. */
  screen?: string
  name?: TrafficEvent
}

const FIELDS = new Set(["url", "referrer", "title", "language", "screen", "name"])

/** True for a path no report may come from: the private part and the tester path. */
export function isUnreported(pathname: string): boolean {
  return pathname.startsWith("/_") || pathname === "/t" || pathname.startsWith("/t/")
}

/**
 * The address as it may be reported: the path and the `utm_` parameters it has, in a fixed
 * order, each cut to UTM_MAX. Null for a path that is never reported.
 */
export function reduceAddress(address: string, base = "https://strm.dev"): string | null {
  let url: URL
  try {
    url = new URL(address, base)
  } catch {
    return null
  }
  const path = url.pathname.slice(0, PATH_MAX)
  if (isUnreported(path)) return null
  const kept = new URLSearchParams()
  for (const key of UTM_KEYS) {
    const value = url.searchParams.get(key)?.trim()
    if (value) kept.set(key, value.slice(0, UTM_MAX))
  }
  const query = kept.toString()
  return query ? `${path}?${query}` : path
}

/** The referrer's origin, or undefined: none, not http(s), or the site's own origin. */
export function referrerOrigin(referrer: string, own: string): string | undefined {
  if (!referrer) return undefined
  try {
    const url = new URL(referrer)
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined
    return url.origin === new URL(own).origin ? undefined : url.origin
  } catch {
    return undefined
  }
}

const LANGUAGE = /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8}){0,2}$/
const SCREEN = /^\d{2,5}x\d{2,5}$/
const ORIGIN = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/i

/** A title as it may be reported: no control characters, one space between words, cut. */
const cleanTitle = (title: string): string =>
  title
    .replace(/[\p{C}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, TITLE_MAX)

/**
 * A report as the Worker accepts it, or null. Only the known fields; each checked and bounded;
 * the address reduced again, whatever the page did.
 */
export function parseReport(body: unknown, own = "https://strm.dev"): TrafficReport | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null
  const raw = body as Record<string, unknown>
  for (const key of Object.keys(raw)) if (!FIELDS.has(key)) return null
  // A path of this site: not an address elsewhere, not a protocol-relative one.
  if (typeof raw.url !== "string" || !raw.url.startsWith("/") || raw.url.startsWith("//")) {
    return null
  }
  const url = reduceAddress(raw.url, own)
  if (!url) return null
  const report: TrafficReport = { url }
  if (raw.referrer !== undefined) {
    if (typeof raw.referrer !== "string" || !ORIGIN.test(raw.referrer)) return null
    const origin = referrerOrigin(raw.referrer, own)
    if (origin) report.referrer = origin
  }
  if (raw.title !== undefined) {
    if (typeof raw.title !== "string") return null
    const title = cleanTitle(raw.title)
    if (title) report.title = title
  }
  if (raw.language !== undefined) {
    if (typeof raw.language !== "string" || !LANGUAGE.test(raw.language)) return null
    report.language = raw.language
  }
  if (raw.screen !== undefined) {
    if (typeof raw.screen !== "string" || !SCREEN.test(raw.screen)) return null
    report.screen = raw.screen
  }
  if (raw.name !== undefined) {
    if (!(TRAFFIC_EVENTS as readonly unknown[]).includes(raw.name)) return null
    report.name = raw.name as TrafficEvent
  }
  return report
}
