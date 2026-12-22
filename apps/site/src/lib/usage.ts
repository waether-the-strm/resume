// What the site measures about its own use (ADR 0022): the contract. One list says which events
// exist and which fields each may carry; the browser's tracker (`scripts/usage.ts`) is typed by
// it and the Worker (`worker/usage.ts`) stores only what it allows. No DOM here, no storage.
//
// The rules of the list, so that it stays what the note to visitors says it is:
//   - a field is one of a fixed set of words, a whole number within bounds, or yes/no;
//   - no free text, except the two fields of `error`, which are cut short and name our own code;
//   - nothing that names a person, a device or a place, and nothing that joins two visits. The one
//     place is the visit's country, two letters the Worker writes (ADR 0022, amended);
//   - a link's tags (`source`, `medium`, `campaign`) are words of the registry, `campaigns.ts`.
// A visit is one load of a page. Its id is random, made in the page, kept nowhere.

import { CAMPAIGN_VALUES, MEDIUM_VALUES, SOURCE_VALUES } from "./campaigns.ts"

/** The version of the batch the browser sends. A new optional field does not move it: a field
 *  the Worker does not know is dropped, not refused (`parseBatch`). */
export const USAGE_VERSION = 1
export const USAGE_PATH = "/api/usage"
/** The pages that report. */
export const USAGE_PAGES = ["cover", "play"] as const
export type UsagePage = (typeof USAGE_PAGES)[number]

/** One batch carries at most this many events, and is no longer than this. */
export const BATCH_MAX = 25
export const BODY_MAX = 8_000
/** One visit reports at most this many events; a loop cannot flood the table. */
export const VISIT_MAX = 200
/** No time on a page is believed past a day. */
const DAY_MS = 24 * 60 * 60 * 1000

// Literals, not calls: a bundle that does not use the list (the browser's) can drop it whole.
const MS = { int: [0, DAY_MS] } as const
const COUNT = { int: [0, 999] } as const

const POINTER = ["mouse", "touch", "pen", "key"] as const
const CONTROL = ["mouse", "touch", "pen", "keys"] as const
const RENDER = ["gems", "css"] as const
/** The hint's moment on screen (`data-hint`), or none. */
const HINT = ["none", "twitch", "pssst", "hold", "back"] as const

/** The lower bound of the width class a viewport falls in, in CSS pixels. */
export const WIDTHS = [0, 360, 480, 760, 1024, 1440] as const
const WIDTH_WORDS = ["0", "360", "480", "760", "1024", "1440"] as const
export type WidthClass = (typeof WIDTH_WORDS)[number]
export const widthClass = (px: number): WidthClass =>
  String([...WIDTHS].reverse().find((bound) => px >= bound) ?? 0) as WidthClass

/** A visit reports at most this many events of one type, unless the type has its own cap. */
export const TYPE_MAX = 40
/** The types with a cap of their own. */
export const USAGE_CAPS: { readonly [type: string]: number } = {
  visit: 1,
  first_input: 1,
  leave: 8,
  error: 5,
  pill_hint: 3,
  dead_click: 5,
  game_control: 6,
  game_ball_lost: 12,
}

/**
 * Every event and its fields. A field is a list of words, `{ int: [min, max] }`,
 * `{ text: max }` or "bool".
 */
export const USAGE_EVENTS = {
  // The page: sent by the tracker itself.
  /** Once, first. `browser` and `os` are families without versions, and `country` the two
   *  capital letters Cloudflare gives the request: all three written by the Worker, never the
   *  page. `browser` is "in-app" for a web view inside an app that does not name itself. */
  visit: {
    width: WIDTH_WORDS,
    tall: "bool",
    pointer: ["fine", "coarse", "none"],
    hover: "bool",
    touch: "bool",
    theme: ["light", "dark"],
    themeSet: "bool",
    motion: ["full", "reduced"],
    sound: "bool",
    lang: ["en", "pl", "no"],
    ref: ["direct", "search", "social", "internal", "other"],
    /** The link's tags (#530), read from the address the visit arrived with: only values of the
     *  registry (`campaigns.ts`). A tag names a channel or a campaign, never a person. */
    source: SOURCE_VALUES,
    medium: MEDIUM_VALUES,
    campaign: CAMPAIGN_VALUES,
    browser: { text: 24 },
    os: { text: 16 },
    country: { text: 2 },
  },
  /** The first sign of a person: anything before it may be a machine. */
  first_input: { kind: ["pointer", "touch", "key", "wheel", "scroll"] },
  /** The page was hidden or closed; a tab hidden and shown again leaves more than once. `activeMs`
   *  is cumulative, the time in view since the page started, so the leave with the largest `at`
   *  (and `activeMs`) is the visit's end. Past the cap of `leave` the later ones are not sent. */
  leave: { activeMs: MS, acted: "bool" },
  /** A script failed. `source` is the file's name, `message` the first words of the error. */
  error: {
    kind: ["error", "rejection", "game-load", "webgl-lost"],
    message: { text: 120 },
    source: { text: 60 },
    line: { int: [0, 999_999] },
  },

  // The cover and its pill.
  /** A moment of the hint was shown, the first time in a visit. */
  pill_hint: { moment: ["twitch", "pssst", "hold"], round: COUNT },
  /** A press on the whole pill. `hint` is on screen then, `seen` the furthest the hint got. */
  pill_press: {
    pointer: POINTER,
    hint: HINT,
    seen: ["none", "twitch", "pssst", "hold"],
    n: COUNT,
  },
  /** A held press ended: torn on the pill, eased back off it, or Escape. `heldMs` is the time from the press to the letting go. */
  pill_strain: {
    heldMs: MS,
    end: ["tear", "back", "escape"],
    pointer: ["mouse", "pen", "touch"],
  },
  /** The pair landed. */
  pill_split: { via: ["press", "strain", "key", "other"], layout: ["row", "column"], n: COUNT },
  /** The pair became the pill again. `openMs` is how long the pair stood. */
  pill_merge: { via: ["idle", "press", "key", "escape", "other"], openMs: MS },
  /** One of the pair was chosen, once per pill in one opening: pressing it again while the game
   *  loads is not another choice. `openMs` is how long the pair had stood (0 when it was chosen
   *  while still tearing); `pressMs` runs from the press that opened the pair. */
  pill_choice: { choice: ["fun", "cv"], pointer: POINTER, openMs: MS, pressMs: MS, n: COUNT },
  /** A link was followed. */
  nav: {
    to: ["cv", "pdf", "play", "cover", "home", "tldr", "external"],
    from: ["pill", "pair", "blob", "game", "page"],
  },
  /** The blob or the game's menu was opened or closed. */
  menu: { where: ["blob", "game"], action: ["open", "close"] },
  /** A setting was changed. */
  setting: {
    name: ["theme", "sound", "motion", "shake", "lang"],
    value: ["light", "dark", "system", "on", "off", "full", "reduced", "en", "pl", "no"],
    where: ["blob", "game", "notice"],
  },
  /** A press on something that does nothing. */
  dead_click: { target: ["title", "line", "when", "days", "sky", "other"], pointer: POINTER },

  // The game. `game` counts the games of a visit from 1: it joins a game's events.
  /** The game is on screen. `loadMs` runs from the press to the first frame. */
  game_start: {
    game: COUNT,
    from: ["pair", "query", "again"],
    loadMs: MS,
    render: RENDER,
    /** `failed`: WebGL2 is there, but the stones' shaders did not build. */
    why: ["chosen", "no-webgl2", "software", "failed", "off", "lost"],
    bricks: COUNT,
  },
  /** The ball was launched for the first time in a game. `waitMs` runs from the start. */
  game_launch: { game: COUNT, control: CONTROL, waitMs: MS },
  /** The paddle was moved for the first time in a game. */
  game_move: { game: COUNT, control: CONTROL, waitMs: MS },
  /** The player took up another control. */
  game_control: { game: COUNT, to: CONTROL, n: COUNT },
  /** A ball was lost. `broken`: the bricks broken so far; `freed`: the letters freed so far. */
  game_ball_lost: { game: COUNT, n: COUNT, atMs: MS, broken: COUNT, freed: COUNT },
  /** A game ended: won, left by the player, or the page was hidden under it (`hidden`; if the
   *  player comes back and ends it, the later event of that game is the true one). */
  game_end: {
    game: COUNT,
    outcome: ["won", "left", "hidden"],
    /** `playMs` and `scoreMs` are whole seconds, in milliseconds (43000, not 43012): a time on the
     *  board never equals a visit's row to the millisecond, so a name is never joined to a visit
     *  (ADR 0022, amended 20 Dec). */
    playMs: MS,
    scoreMs: MS,
    lost: COUNT,
    /** The bricks on the board, as in `game_start`. */
    bricks: COUNT,
    /** The bricks broken: all of them when the game was won. */
    broken: COUNT,
    /** The letters freed from the broken bricks. */
    freed: COUNT,
    control: CONTROL,
    switches: COUNT,
    menus: COUNT,
    combo: COUNT,
    fps: ["under30", "30to50", "over50"],
    render: RENDER,
  },
  /** What became of the time: on the shared board, on this browser's, refused, not kept, or
   *  taken off again by the player (#466). A save and a removal each say theirs, so one game may
   *  say `saved`, `removed`, `saved`; `skipped` is said on leaving only when nothing else was.
   *  A won game with no `game_save` means the page was closed on the end card. */
  game_save: {
    game: COUNT,
    result: ["saved", "local", "refused", "failed", "skipped", "removed"],
    place: { int: [0, 10] },
    /** The box "Show only my first letter" was ticked. Nothing about the name itself. */
    initial: "bool",
  },
  /** The player left the game. */
  game_exit: {
    game: COUNT,
    via: ["back", "cv", "escape", "menu", "other"],
    after: ["play", "end"],
  },
} as const

export type UsageType = keyof typeof USAGE_EVENTS

type Spec =
  | readonly string[]
  | "bool"
  | { readonly int: readonly [number, number] }
  | { readonly text: number }
type ValueOf<S> = S extends "bool"
  ? boolean
  : S extends { readonly int: readonly [number, number] }
    ? number
    : S extends { readonly text: number }
      ? string
      : S extends readonly (infer W)[]
        ? W
        : never

/** The fields an event of this type may carry. All are optional: say what the code knows. */
export type UsageFields<T extends UsageType> = {
  -readonly [K in keyof (typeof USAGE_EVENTS)[T]]?: ValueOf<(typeof USAGE_EVENTS)[T][K]>
}

/** What the pill and the game are handed to say what happened. Absent: nothing is measured. */
export type UsageReport = <T extends UsageType>(type: T, fields?: UsageFields<T>) => void

export type UsageValue = string | number | boolean
export interface UsageEvent {
  /** The type. */
  t: UsageType
  /** Milliseconds since the page started. */
  at: number
  /** The fields that passed the list. */
  f: Record<string, UsageValue>
}
export interface UsageBatch {
  v: typeof USAGE_VERSION
  visit: string
  page: UsagePage
  events: UsageEvent[]
}

const VISIT_ID = /^[a-z0-9-]{16,40}$/
// Printable ASCII without quotes, angle brackets or the at sign: an error's words, not markup,
// and never an address.
const UNSAFE = /[^\x20-\x7e]|["'<>@`\\]/g

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** One value as the list allows it, or undefined. A number is rounded and held to its bounds. */
export function cleanValue(spec: Spec, value: unknown): UsageValue | undefined {
  if (spec === "bool") return typeof value === "boolean" ? value : undefined
  if (Array.isArray(spec)) {
    return typeof value === "string" && spec.includes(value) ? value : undefined
  }
  if ("int" in spec) {
    if (typeof value !== "number" || !Number.isFinite(value)) return undefined
    return Math.min(spec.int[1], Math.max(spec.int[0], Math.round(value)))
  }
  if ("text" in spec) {
    if (typeof value !== "string") return undefined
    const clean = value.replace(UNSAFE, " ").replace(/\s+/g, " ").trim().slice(0, spec.text)
    return clean === "" ? undefined : clean
  }
  return undefined
}

/** The fields of one event that the list allows; anything else is dropped. */
export function cleanFields(type: UsageType, fields: unknown): Record<string, UsageValue> {
  const out: Record<string, UsageValue> = {}
  if (!isRecord(fields)) return out
  const specs = USAGE_EVENTS[type] as Record<string, Spec>
  for (const [name, spec] of Object.entries(specs)) {
    const value = cleanValue(spec, fields[name])
    if (value !== undefined) out[name] = value
  }
  return out
}

export const isUsageType = (type: unknown): type is UsageType =>
  typeof type === "string" && Object.hasOwn(USAGE_EVENTS, type)

/**
 * A batch as the Worker keeps it, or null when it is not one. An event of an unknown type and a
 * field the list does not name are dropped, not refused: a tab left open across a deploy still
 * reports what both sides know.
 */
export function parseBatch(input: unknown): UsageBatch | null {
  if (!isRecord(input) || input.v !== USAGE_VERSION) return null
  const { visit, page, events } = input
  if (typeof visit !== "string" || !VISIT_ID.test(visit)) return null
  if (typeof page !== "string" || !(USAGE_PAGES as readonly string[]).includes(page)) return null
  if (!Array.isArray(events) || events.length === 0 || events.length > BATCH_MAX) return null
  const kept: UsageEvent[] = []
  for (const event of events) {
    if (!isRecord(event) || !isUsageType(event.t)) continue
    const at = cleanValue(MS, event.at)
    if (typeof at !== "number") continue
    kept.push({ t: event.t, at, f: cleanFields(event.t, event.f) })
  }
  if (kept.length === 0) return null
  return { v: USAGE_VERSION, visit, page: page as UsagePage, events: kept }
}

/** Where a visit came from, as a kind. The address itself is never sent. */
export function referrerKind(
  referrer: string,
  host: string
): NonNullable<UsageFields<"visit">["ref"]> {
  if (referrer === "") return "direct"
  let from: string
  try {
    from = new URL(referrer).hostname.toLowerCase()
  } catch {
    return "other"
  }
  if (from === host.toLowerCase()) return "internal"
  const name = from.replace(/^(www|m|l|lm|out|search)\./, "")
  if (/^(google|bing|duckduckgo|yahoo|ecosia|brave|kagi|startpage|qwant|yandex)\./.test(name)) {
    return "search"
  }
  if (
    /^(linkedin\.com|lnkd\.in|t\.co|x\.com|twitter\.com|facebook\.com|instagram\.com|threads\.net|bsky\.app|reddit\.com|news\.ycombinator\.com|mastodon\.social)$/.test(
      name
    )
  ) {
    return "social"
  }
  return "other"
}
