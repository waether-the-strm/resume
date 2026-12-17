// The tester's device, and their choice to share it (#330). On by default; the welcome and
// About say what is recorded and why, and a switch there turns it off. The choice is kept in
// this browser (localStorage), so a tester who turned it off is not asked again. The place
// (country, city, network) is added by the Worker; this side sends what only the browser knows.

import type { DeviceV2 } from "@strm/feedback"
import { environmentWithdrawn, postTelemetry } from "./events.ts"
import { testingKeys, type Memory } from "./session.ts"

/** localStorage: "off" when the tester turned it off. */
export const ENVIRONMENT_PREF = "strm.testing.environment"
/** sessionStorage: the client hints, fetched once, so a start sent on `pagehide` has them. */
const HINTS = "strm.testing.hints"

interface Store {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function durable(): Store | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

/** Whether the tester shares the device and the place. */
export function environmentShared(store: Store | null = durable()): boolean {
  try {
    return store?.getItem(ENVIRONMENT_PREF) !== "off"
  } catch {
    return true
  }
}

/**
 * Records the choice. Turned off after the session's start went out, it asks the Worker to
 * remove what was recorded; turned on again, it applies from the next session.
 */
export function setEnvironmentShared(
  on: boolean,
  sessionId: string,
  memory: Memory,
  store: Store | null = durable()
): void {
  try {
    store?.setItem(ENVIRONMENT_PREF, on ? "on" : "off")
  } catch {
    // Storage can be blocked: the choice still holds for this page.
  }
  if (!on && memory.getItem(testingKeys.started) === "1") {
    postTelemetry(environmentWithdrawn(sessionId))
  }
}

interface HintValues {
  platform?: string
  platformVersion?: string
  model?: string
  fullVersionList?: { brand: string; version: string }[]
}

/** Asks a Chromium browser for its client hints once, and keeps them for the session. */
export function prefetchHints(view: Window, memory: Memory): void {
  if (memory.getItem(HINTS) !== null) return
  const data = (
    view.navigator as Navigator & {
      userAgentData?: { getHighEntropyValues(hints: string[]): Promise<HintValues> }
    }
  ).userAgentData
  if (!data) return
  data
    .getHighEntropyValues(["platform", "platformVersion", "model", "fullVersionList"])
    .then((values) => memory.setItem(HINTS, JSON.stringify(values)))
    .catch(() => undefined)
}

/** The device as this browser reports it. */
export function readDevice(view: Window, memory: Memory): DeviceV2 {
  let hints: HintValues = {}
  try {
    hints = JSON.parse(memory.getItem(HINTS) ?? "{}") as HintValues
  } catch {
    hints = {}
  }
  const pointer = view.matchMedia("(pointer: coarse)").matches
    ? "coarse"
    : view.matchMedia("(pointer: fine)").matches
      ? "fine"
      : "none"
  const browsers = (hints.fullVersionList ?? [])
    .filter((brand) => !/Not.?A.?Brand/i.test(brand.brand))
    .map((brand) => `${brand.brand} ${brand.version}`)
    .join(", ")
  return {
    screen: { w: view.screen.width, h: view.screen.height },
    dpr: view.devicePixelRatio || 1,
    pointer,
    platform: hints.platform ?? "",
    platformVersion: hints.platformVersion ?? "",
    model: hints.model ?? "",
    browsers,
  }
}
