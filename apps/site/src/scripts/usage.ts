// What the site measures about its own use (ADR 0022), in the browser. `startUsage(page)` turns
// it on for a page and reports the page's own events (the visit, the first sign of a person,
// leaving, a script that failed); everything else calls `track`, or is handed it as a `report`.
// The list of events (`lib/usage.ts`) types every call here and is not loaded: the Worker holds
// what arrives to it.
// Until a page starts it, `track` does nothing: the labs and the tests measure nothing.
//
// Nothing is kept in the browser: the visit's id lives in this module and dies with the page.
// It is off for a visitor who asks not to be tracked (Global Privacy Control, Do Not Track),
// for a browser that set `strm-measure` to "off" (the note's switch, and Jan's own browsers),
// for a browser driven by a program, and for the game's bot.
import {
  BATCH_MAX,
  TYPE_MAX,
  USAGE_CAPS,
  USAGE_PATH,
  USAGE_VERSION,
  VISIT_MAX,
  referrerKind,
  widthClass,
  type UsageBatch,
  type UsageEvent,
  type UsageFields,
  type UsagePage,
  type UsageReport,
  type UsageType,
  type UsageValue,
} from "../lib/usage.ts"

/** The storage key of the switch. "off" turns the measuring off in this browser. */
export const MEASURE_KEY = "strm-measure"
/** An error is reported by its first words only. */
const ERROR_WORDS = 120
/** A batch waits this long for more events before it goes. */
export const BATCH_WAIT_MS = 2_000

export interface UsageDeps {
  page: UsagePage
  visit: string
  /** Milliseconds since the page started. */
  now(): number
  /** Sends one batch. `last`: the page is going away, so it must outlive it. */
  send(batch: UsageBatch, last: boolean): void
  /** Runs `fn` after `ms`. */
  later(fn: () => void, ms: number): void
}

export interface Usage {
  track: UsageReport
  /** A person is here: batches may go before the page is left. */
  acted(): void
  /** Sends what is waiting. `last`: even without a sign of a person. */
  flush(last?: boolean): void
}

/**
 * The queue. Nothing is sent before the first sign of a person, except on leaving: a machine
 * that loads the page and never touches it writes one batch at most.
 */
export function createUsage(deps: UsageDeps): Usage {
  let queue: UsageEvent[] = []
  let person = false
  let waiting = false
  let total = 0
  const counts = new Map<UsageType, number>()

  const flush = (last = false): void => {
    if (queue.length === 0 || (!person && !last)) return
    const events = queue.slice(0, BATCH_MAX)
    queue = queue.slice(BATCH_MAX)
    deps.send({ v: USAGE_VERSION, visit: deps.visit, page: deps.page, events }, last)
    if (queue.length > 0) flush(last)
  }
  const schedule = (): void => {
    if (waiting || !person) return
    waiting = true
    deps.later(() => {
      waiting = false
      flush()
    }, BATCH_WAIT_MS)
  }
  const track: UsageReport = (type, fields) => {
    const seen = counts.get(type) ?? 0
    if (seen >= (USAGE_CAPS[type] ?? TYPE_MAX) || total >= VISIT_MAX) return
    counts.set(type, seen + 1)
    total += 1
    // The types hold the fields to the list here; the Worker checks them against it again.
    const f = { ...fields } as Record<string, UsageValue>
    queue.push({ t: type, at: Math.max(0, Math.round(deps.now())), f })
    if (queue.length >= BATCH_MAX) flush()
    else schedule()
  }
  return {
    track,
    acted() {
      if (person) return
      person = true
      schedule()
    },
    flush,
  }
}

let current: Usage | undefined

/** Says what happened. Does nothing on a page that has not started the measuring. */
export const track: UsageReport = (type, fields) => current?.track(type, fields)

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

const newVisit = (): string => {
  try {
    return crypto.randomUUID()
  } catch {
    return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join("")
  }
}

function post(batch: UsageBatch, last: boolean): void {
  const body = JSON.stringify(batch)
  try {
    if (last && typeof navigator.sendBeacon === "function") {
      if (navigator.sendBeacon(USAGE_PATH, new Blob([body], { type: "application/json" }))) return
    }
    void fetch(USAGE_PATH, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined)
  } catch {
    // Measuring never gets in the page's way.
  }
}

const matches = (query: string): boolean => window.matchMedia(query).matches

function visit(): UsageFields<"visit"> {
  const root = document.documentElement
  const theme = root.getAttribute("data-theme")
  const motion = root.getAttribute("data-motion")
  let sound = true
  try {
    sound = window.localStorage.getItem("strm-sound") !== "0"
  } catch {
    sound = true
  }
  const lang = root.lang.slice(0, 2)
  return {
    width: widthClass(window.innerWidth),
    tall: window.innerHeight > window.innerWidth,
    pointer: matches("(pointer: fine)") ? "fine" : matches("(pointer: coarse)") ? "coarse" : "none",
    hover: matches("(hover: hover)"),
    touch: navigator.maxTouchPoints > 0,
    theme:
      theme === "light" || theme === "dark"
        ? theme
        : matches("(prefers-color-scheme: dark)")
          ? "dark"
          : "light",
    themeSet: theme === "light" || theme === "dark",
    motion:
      motion === "full" || motion === "reduced"
        ? motion
        : matches("(prefers-reduced-motion: reduce)")
          ? "reduced"
          : "full",
    sound,
    ...(lang === "en" || lang === "pl" || lang === "no" ? { lang } : {}),
    ref: referrerKind(document.referrer, location.hostname),
  }
}

/** The file's name out of a script's address: no host, no query. */
const fileOf = (address: string): string => (address.split(/[?#]/)[0] ?? "").split("/").pop() ?? ""

const FIRST: Record<string, NonNullable<UsageFields<"first_input">["kind"]>> = {
  pointerdown: "pointer",
  pointermove: "pointer",
  touchstart: "touch",
  keydown: "key",
  wheel: "wheel",
  scroll: "scroll",
}

/**
 * Turns the measuring on for this page, once. Reports the visit, the first sign of a person,
 * every time the page is hidden, and scripts that fail. Returns `track`.
 */
export function startUsage(page: UsagePage): UsageReport {
  if (current || measuringOff()) return track
  const usage = createUsage({
    page,
    visit: newVisit(),
    now: () => performance.now(),
    send: post,
    later: (fn, ms) => void window.setTimeout(fn, ms),
  })
  current = usage
  usage.track("visit", visit())

  let acted = false
  const first = (event: Event): void => {
    // A pointer that only moves is a person on a desktop; on a phone the first sign is a touch.
    if (acted || !event.isTrusted) return
    acted = true
    for (const name of Object.keys(FIRST)) removeEventListener(name, first, true)
    const pointer = event instanceof PointerEvent && event.pointerType === "touch"
    usage.track("first_input", { kind: pointer ? "touch" : (FIRST[event.type] ?? "pointer") })
    usage.acted()
  }
  for (const name of Object.keys(FIRST)) {
    addEventListener(name, first, { capture: true, passive: true })
  }

  // The time the page was in view, counted while it is. It adds up across every hiding, so each
  // `leave` carries the whole of it so far and the last one is the visit's.
  let active = 0
  let since: number | undefined =
    document.visibilityState === "visible" ? performance.now() : undefined
  const hidden = (): void => {
    if (since === undefined) return
    active += performance.now() - since
    since = undefined
    usage.track("leave", { activeMs: active, acted })
    usage.flush(true)
  }
  // On `window`, where the event arrives last: a part of the page that has something to say as
  // the page is hidden (a game cut short) listens on `document` and is heard before this sends.
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hidden()
    else since ??= performance.now()
  })
  addEventListener("pagehide", hidden)

  addEventListener("error", (event) => {
    if (!(event instanceof ErrorEvent)) return
    usage.track("error", {
      kind: "error",
      message: event.message.slice(0, ERROR_WORDS),
      source: fileOf(event.filename ?? "").slice(0, 60),
      line: event.lineno ?? 0,
    })
  })
  addEventListener("unhandledrejection", (event) => {
    const reason: unknown = event.reason
    usage.track("error", {
      kind: "rejection",
      message: (reason instanceof Error ? reason.message : String(reason)).slice(0, ERROR_WORDS),
    })
  })
  return track
}
