// The leaderboard (#317): the best times, fastest first. The shared board (`remoteBoard`, ADR
// 0021) is everyone's, kept by the Worker in D1; when it cannot be reached, or refuses a time,
// the player's own browser keeps it (`localBoard`). Both are a `Board`, so the game asks the
// same questions of either.
//
// Narrow and wide screens have a board each (lib/board-screen.ts): a time goes on the board of the
// size it was played at, and each board is read for one of the two.

import { screenOf, type Screen } from "../../lib/board-screen.ts"

export type { Screen }

export interface Entry {
  name: string
  /** The time, in milliseconds. */
  ms: number
  /** When it was played, ISO 8601. */
  at: string
  /** The play clock alone, in milliseconds, without the penalties and bonuses in `ms`: what the
   * shared board checks against its own clock. Sent, never kept. */
  play?: number
}

/** A time to save: an entry and the board's size it was set at, in CSS pixels. */
export interface NewEntry extends Entry {
  w: number
  h: number
}

export interface Added {
  entries: Entry[]
  /** The entry's place: 0 first, -1 not on the board. */
  rank: number
  /** The shared board refused it: the name (try another), or the time (kept locally instead). */
  refused?: "name" | "time"
  /** Its place over every time on that board, 1 first, when the board knows it (the shared one
   * does; this browser's keeps only the ten). */
  place?: number
}

/** A board, and the place a time takes or would take on it over every time kept there. */
export interface Standing {
  entries: Entry[]
  place?: number
}

export interface Board {
  /** The board of one screen size. */
  top(screen: Screen): Promise<Entry[]>
  /** Adds an entry to the board of its size; returns that board after it and the entry's place. */
  add(entry: NewEntry): Promise<Added>
  /** A game starts (its first launch): the shared board starts its own clock. */
  start?(): void
  /** Whose board is shown now: everyone's, or this browser's (after a failure). */
  shared?(): boolean
  /** The board of one screen size, with the place a time not yet saved would take on it, when
   * the board knows it: the end card's read. */
  around?(screen: Screen, ms: number): Promise<Standing>
  /** Takes off the time this page saved last in this game (#466); returns the board after it and
   * the place the time would take again, or null when it could not. */
  remove?(): Promise<Standing | null>
}

export const BOARD_SIZE = 10
export const NAME_MAX = 16

/**
 * A name as it is kept: no control or format characters (zero-width spaces, direction overrides),
 * one space between words, trimmed, at most `NAME_MAX` characters, cut between code points so an
 * emoji is never halved.
 */
export const cleanName = (name: string): string =>
  [
    ...name
      .replace(/[\p{Cc}\p{Cf}]/gu, "")
      .replace(/\s+/g, " ")
      .trim(),
  ]
    .slice(0, NAME_MAX)
    .join("")
    .trim()

/** What follows the first letter of a name saved under its first letter: three bullets (U+2022). */
export const MASK = "\u2022\u2022\u2022"

/**
 * A name saved under its first letter (#453): the first grapheme of the cleaned name, as typed,
 * then `MASK`, whatever the name's length. Made in the page, before anything is sent, so the full
 * name never leaves the browser. A name that cleans to nothing is nothing. A grapheme longer than
 * the room left before `MASK` is cut, so the server's `cleanName` never cuts the bullets.
 */
export function maskName(name: string): string {
  const clean = cleanName(name)
  if (!clean) return ""
  const first =
    typeof Intl.Segmenter === "function"
      ? ([...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(clean)][0]
          ?.segment ?? "")
      : // Without the segmenter (an old browser): the first code point.
        ([...clean][0] ?? "")
  return [...first].slice(0, NAME_MAX - [...MASK].length).join("") + MASK
}

/** Puts an entry in its place. A tie goes to the time set first. */
export function insert(
  entries: readonly Entry[],
  entry: Entry,
  size = BOARD_SIZE
): { entries: Entry[]; rank: number } {
  let at = entries.findIndex((e) => e.ms > entry.ms)
  if (at === -1) at = entries.length
  const next = [...entries.slice(0, at), entry, ...entries.slice(at)].slice(0, size)
  return { entries: next, rank: at < size ? at : -1 }
}

/** The place a time would take on a board, by the rule of `insert`: 0 first, -1 after the ten. */
export const placeOf = (entries: readonly Entry[], ms: number, size = BOARD_SIZE): number =>
  insert(entries, { name: "", ms, at: "" }, size).rank

function parse(raw: string | null): Entry[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]")
    if (!Array.isArray(data)) return []
    return data
      .filter(
        (e): e is Entry =>
          typeof e === "object" &&
          e !== null &&
          typeof e.name === "string" &&
          typeof e.ms === "number" &&
          Number.isFinite(e.ms) &&
          typeof e.at === "string"
      )
      .sort((a, b) => a.ms - b.ms)
      .slice(0, BOARD_SIZE)
  } catch {
    return []
  }
}

type Store = Pick<Storage, "getItem" | "setItem">

/**
 * The board in the browser's storage, one key for each screen size (`<prefix>-narrow`,
 * `<prefix>-wide`). Without storage (a private window) it lasts the visit. The times kept before
 * the split, under `<prefix>` alone, are read as the narrow board's until it is first written,
 * as the shared board's were (ADR 0024).
 */
export function localBoard(storage: Store | undefined, prefix = "strm-play-board"): Board {
  const memory: Record<Screen, Entry[]> = { narrow: [], wide: [] }
  /** The storage refused a write: from then on this visit's board is the one in memory. */
  let refused = !storage
  const read = (screen: Screen): Entry[] => {
    if (refused) return memory[screen]
    try {
      const kept = storage?.getItem(`${prefix}-${screen}`) ?? null
      return parse(kept ?? (screen === "narrow" ? (storage?.getItem(prefix) ?? null) : null))
    } catch {
      return memory[screen]
    }
  }
  const write = (screen: Screen, entries: Entry[]): void => {
    memory[screen] = entries
    try {
      storage?.setItem(`${prefix}-${screen}`, JSON.stringify(entries))
    } catch {
      // Full, or a private window that reads but does not write: kept in memory for this visit.
      refused = true
    }
  }
  /** The entry added last, and its board: what `remove` takes off. */
  let last: { screen: Screen; entry: Entry } | undefined
  return {
    top: async (screen) => read(screen),
    add: async (entry) => {
      const screen = screenOf(entry.w)
      const kept = { name: cleanName(entry.name), ms: entry.ms, at: entry.at }
      const result = insert(read(screen), kept)
      write(screen, result.entries)
      last = { screen, entry: kept }
      return result
    },
    remove: async () => {
      if (!last) return null
      const { screen, entry } = last
      last = undefined
      const entries = read(screen)
      const at = entries.findIndex(
        (e) => e.name === entry.name && e.ms === entry.ms && e.at === entry.at
      )
      // Not on the board (it was outside the ten): nothing to take off.
      if (at === -1) return { entries }
      const next = entries.filter((_, i) => i !== at)
      write(screen, next)
      return { entries: next }
    },
  }
}

const isPlace = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0

/** The part of `fetch` this uses; tests pass a fake. */
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

const API = "/api/board"
/** A request that has not answered by then has failed: the board falls back to this browser's. */
export const BOARD_TIMEOUT_MS = 5_000
const timeout = (): { signal?: AbortSignal } =>
  typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(BOARD_TIMEOUT_MS) } : {}

/**
 * The shared board on the Worker (ADR 0021). A failed save hands over to `fallback` for the rest
 * of the visit, so a game always ends on a board. A failed or slow read falls back for that read
 * only: the next save still goes to the server.
 */
export function remoteBoard(fetcher: Fetch, fallback: Board): Board {
  let run: Promise<string | null> = Promise.resolve(null)
  // Where this game's last save went: the shared board (its run), this browser's, or nowhere yet.
  // The run is the key that removes it (#466); it is never shown, and forgotten with the game.
  let last: { run: string } | "local" | undefined
  // Saves still go to the server.
  let shared = true
  // The last list came from the server: what the card's note tells.
  let shown = true
  const post = (url: string, body?: unknown, method = "POST"): Promise<Response> =>
    fetcher(url, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? "" : JSON.stringify(body),
      ...timeout(),
    })
  const read = async (response: Response): Promise<Standing | null> => {
    if (!response.ok) return null
    const data = (await response.json()) as { entries?: unknown; place?: unknown }
    if (!Array.isArray(data.entries)) return null
    const entries = parse(JSON.stringify(data.entries))
    return isPlace(data.place) ? { entries, place: data.place } : { entries }
  }
  /** The board of a screen, and with a time, the place it would take; else this browser's. */
  const look = async (screen: Screen, ms?: number): Promise<Standing> => {
    if (shared) {
      try {
        const query = ms === undefined ? "" : `&ms=${ms}`
        const answer = await read(await fetcher(`${API}?screen=${screen}${query}`, timeout()))
        if (answer) {
          shown = true
          return answer
        }
      } catch {
        // Slow or unreachable: this browser's board, for this read only.
      }
    }
    shown = false
    return { entries: await fallback.top(screen) }
  }
  return {
    shared: () => shown,
    start() {
      last = undefined
      if (!shared) return
      run = post(`${API}/runs`)
        .then(async (r) => (r.ok ? (((await r.json()) as { run?: string }).run ?? null) : null))
        .catch(() => null)
    },
    async top(screen) {
      return (await look(screen)).entries
    },
    around: (screen, ms) => look(screen, ms),
    async add(entry) {
      const id = shared ? await run : null
      if (id) {
        try {
          const response = await post(API, {
            run: id,
            name: entry.name,
            ms: entry.ms,
            play: entry.play ?? entry.ms,
            w: entry.w,
            h: entry.h,
          })
          if (response.status === 422 || response.status === 400) {
            const { error } = (await response.json()) as { error?: string }
            if (error === "name") {
              return { entries: await this.top(screenOf(entry.w)), rank: -1, refused: "name" }
            }
            shared = shown = false
            last = "local"
            return { ...(await fallback.add(entry)), refused: "time" }
          }
          if (response.ok) {
            const data = (await response.json()) as {
              entries?: unknown
              rank?: unknown
              place?: unknown
            }
            if (Array.isArray(data.entries)) {
              shown = true
              last = { run: id }
              return {
                entries: parse(JSON.stringify(data.entries)),
                rank: typeof data.rank === "number" ? data.rank : -1,
                ...(isPlace(data.place) ? { place: data.place } : {}),
              }
            }
          }
        } catch {
          // Unreachable: kept in this browser.
        }
      }
      shared = shown = false
      last = "local"
      return fallback.add(entry)
    },
    async remove() {
      const saved = last
      if (!saved) return null
      if (saved === "local") {
        const answer = (await fallback.remove?.()) ?? null
        if (answer) last = undefined
        return answer
      }
      try {
        const answer = await read(await post(API, { run: saved.run }, "DELETE"))
        if (answer) {
          shown = true
          last = undefined
        }
        return answer
      } catch {
        // Unreachable: the time stays; the card says so and offers to try again.
        return null
      }
    },
  }
}
