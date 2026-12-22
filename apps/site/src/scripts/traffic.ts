// Traffic (#528), in the browser: one page view per load (the site has no client-side
// navigation), and at most three named events (`TRAFFIC_EVENTS`), posted to the site's own
// endpoint. The Worker decides whether anything goes on to Umami (src/worker/traffic.ts); this
// never loads Umami's script or asks Umami's hosts for anything.
//
// Off when the site's own measuring is off (`measuringOff`, as `heldBack`: Global Privacy Control, Do Not Track,
// a browser driven by a program, the game's bot, the stored switch), on a page that says so
// (`data-traffic="off"` on <html>: the private pages, the tester path), and on any path of the
// private part or the tester path. No cookie, no storage, no identifier.
//
// It costs the page nothing before its `load`: the base layout imports this module only once the
// page has loaded and the browser is idle. A visit that leaves before then reports no page view,
// and a named event announced before then (`TRAFFIC_SIGNAL`) is not reported.
import {
  TRAFFIC_EVENTS,
  TRAFFIC_PATH,
  TRAFFIC_SIGNAL,
  UTM_KEYS,
  reduceAddress,
  referrerOrigin,
  type TrafficEvent,
  type TrafficReport,
} from "../lib/traffic.ts"

/**
 * `measuringOff` (./measuring-off.ts), written out again. Imported, that module becomes a chunk
 * of its own, an extra request on every page that loads the tracker before its load and on every
 * page that loads this after; a unit test holds the two to the same answers.
 */
export function heldBack(view: Window = window): boolean {
  const nav = view.navigator as Navigator & { globalPrivacyControl?: boolean }
  if (nav.globalPrivacyControl === true || nav.doNotTrack === "1" || nav.webdriver) return true
  const local = ["localhost", "127.0.0.1"].includes(view.location.hostname)
  if (new URLSearchParams(view.location.search).get("play") === "bot" && !local) return true
  try {
    return view.localStorage.getItem("strm-measure") === "off"
  } catch {
    return false
  }
}

let on = false

/** A `keepalive` fetch: it outlives the page when a followed link unloads it. */
function post(report: TrafficReport): void {
  try {
    void fetch(TRAFFIC_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(report),
      keepalive: true,
    }).catch(() => undefined)
  } catch {
    // Traffic never gets in the page's way.
  }
}

/** The report of this page as it is now; null on a page that is never reported. */
function reportOf(name?: TrafficEvent): TrafficReport | null {
  const url = reduceAddress(location.pathname + location.search, location.origin)
  if (!url) return null
  const referrer = referrerOrigin(document.referrer, location.origin)
  return {
    url,
    ...(referrer ? { referrer } : {}),
    ...(document.title ? { title: document.title.slice(0, 120) } : {}),
    ...(navigator.language ? { language: navigator.language } : {}),
    screen: `${screen.width}x${screen.height}`,
    ...(name ? { name } : {}),
  }
}

/** A named event. Does nothing on a page that has not started the traffic. */
export function trafficEvent(name: TrafficEvent): void {
  if (!on) return
  const report = reportOf(name)
  if (report) post(report)
}

/** The named event of a followed link: a contact (mail, LinkedIn) or the CV's PDF. */
export function linkEvent(link: HTMLAnchorElement): TrafficEvent | undefined {
  const href = link.getAttribute("href") ?? ""
  if (href.startsWith("mailto:")) return "contact"
  try {
    const url = new URL(href, location.href)
    if (/(^|\.)linkedin\.com$/.test(url.hostname)) return "contact"
    if (url.origin === location.origin && url.pathname.toLowerCase().endsWith(".pdf")) {
      return "cv-download"
    }
  } catch {
    return undefined
  }
  return undefined
}

/**
 * Takes the `utm_` parameters out of the address bar (#530), so a link copied from it does not
 * carry someone else's tag. Every other parameter and the hash stay; nothing is reloaded and no
 * history entry is added. This is the one place that does it.
 */
export function cleanTags(): void {
  try {
    const url = new URL(location.href)
    const had = UTM_KEYS.filter((key) => url.searchParams.has(key))
    if (had.length === 0) return
    for (const key of had) url.searchParams.delete(key)
    history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`)
  } catch {
    // The address stays as it was.
  }
}

/** Reports this page's view, once, and listens for the followed links. */
export function startTraffic(): void {
  try {
    if (on) return
    // `data-traffic="off"` is read by the base layout, which then never loads this; a private
    // path has no report (`reduceAddress`).
    const report = heldBack() ? null : reportOf()
    // The address has been read, here and by the tracker, which reads it as it starts, before the
    // page's load: the link's tags now leave the address bar (#530), held back or not.
    cleanTags()
    if (!report) return
    on = true
    post(report)
    // One listener for every link of the page: a press that follows a link, by any button or key.
    addEventListener(
      "click",
      (event) => {
        const link = (event.target as Element | null)?.closest?.("a[href]")
        if (!(link instanceof HTMLAnchorElement)) return
        const name = linkEvent(link)
        if (name) trafficEvent(name)
      },
      { capture: true, passive: true }
    )
    // The events the page announces, such as the cover's game starting.
    addEventListener(TRAFFIC_SIGNAL, (event) => {
      const name = (event as CustomEvent<unknown>).detail
      if ((TRAFFIC_EVENTS as readonly unknown[]).includes(name)) trafficEvent(name as TrafficEvent)
    })
  } catch {
    // Traffic never gets in the page's way.
  }
}
