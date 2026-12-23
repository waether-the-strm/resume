// Whether this browser is measured at all (ADR 0022), on its own so the traffic sender (#528) can
// ask without loading the site's own tracker. Both of them ask it.

/** The storage key of the switch. "off" turns the measuring off in this browser. */
export const MEASURE_KEY = "strm-measure"

/** True when this browser is not to be measured. */
export function measuringOff(view: Window = window): boolean {
  const nav = view.navigator as Navigator & { globalPrivacyControl?: boolean }
  if (nav.globalPrivacyControl === true || nav.doNotTrack === "1") return true
  if (nav.webdriver) return true
  // The game's bot is not a visitor; on a local server it is measured, for the tests (the same
  // rule as its time on the shared board, ADR 0021).
  const local = ["localhost", "127.0.0.1"].includes(view.location.hostname)
  if (new URLSearchParams(view.location.search).get("play") === "bot" && !local) return true
  try {
    return view.localStorage.getItem(MEASURE_KEY) === "off"
  } catch {
    return false
  }
}
