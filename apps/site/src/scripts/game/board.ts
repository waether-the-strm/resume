// The leaderboard (#317): the best times, fastest first. The shared board (`remoteBoard`, ADR
// 0021) is everyone's, kept by the Worker in D1; when it cannot be reached, or refuses a time,
// the player's own browser keeps it (`localBoard`). Both are a `Board`, so the game asks the
// same questions of either.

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

export interface Added {
  entries: Entry[]
  /** The entry's place: 0 first, -1 not on the board. */
  rank: number
  /** The shared board refused it: the name (try another), or the time (kept locally instead). */
  refused?: "name" | "time"
}

export interface Board {
  top(): Promise<Entry[]>
  /** Adds an entry; returns the board after it and the entry's place. */
  add(entry: Entry): Promise<Added>
  /** A game starts (its first launch): the shared board starts its own clock. */
  start?(): void
  /** Whose board is shown now: everyone's, or this browser's (after a failure). */
  shared?(): boolean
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

/** The board in the browser's storage. Without storage (a private window) it lasts the visit. */
export function localBoard(storage: Store | undefined, key = "strm-play-board"): Board {
  let memory: Entry[] = []
  /** The storage refused a write: from then on this visit's board is the one in memory. */
  let refused = !storage
  const read = (): Entry[] => {
    if (refused) return memory
    try {
      return parse(storage?.getItem(key) ?? null)
    } catch {
      return memory
    }
  }
  const write = (entries: Entry[]): void => {
    memory = entries
    try {
      storage?.setItem(key, JSON.stringify(entries))
    } catch {
      // Full, or a private window that reads but does not write: kept in memory for this visit.
      refused = true
    }
  }
  return {
    top: async () => read(),
    add: async (entry) => {
      const result = insert(read(), { name: cleanName(entry.name), ms: entry.ms, at: entry.at })
      write(result.entries)
      return result
    },
  }
}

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
  // Saves still go to the server.
  let shared = true
  // The last list came from the server: what the card's note tells.
  let shown = true
  const post = (url: string, body?: unknown): Promise<Response> =>
    fetcher(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: body === undefined ? "" : JSON.stringify(body),
      ...timeout(),
    })
  const read = async (response: Response): Promise<Entry[] | null> => {
    if (!response.ok) return null
    const data = (await response.json()) as { entries?: unknown }
    return Array.isArray(data.entries) ? parse(JSON.stringify(data.entries)) : null
  }
  return {
    shared: () => shown,
    start() {
      if (!shared) return
      run = post(`${API}/runs`)
        .then(async (r) => (r.ok ? (((await r.json()) as { run?: string }).run ?? null) : null))
        .catch(() => null)
    },
    async top() {
      if (shared) {
        try {
          const entries = await read(await fetcher(API, timeout()))
          if (entries) {
            shown = true
            return entries
          }
        } catch {
          // Slow or unreachable: this browser's board, for this read only.
        }
      }
      shown = false
      return fallback.top()
    },
    async add(entry) {
      const id = shared ? await run : null
      if (id) {
        try {
          const response = await post(API, {
            run: id,
            name: entry.name,
            ms: entry.ms,
            play: entry.play ?? entry.ms,
          })
          if (response.status === 422 || response.status === 400) {
            const { error } = (await response.json()) as { error?: string }
            if (error === "name") return { entries: await this.top(), rank: -1, refused: "name" }
            shared = shown = false
            return { ...(await fallback.add(entry)), refused: "time" }
          }
          if (response.ok) {
            const data = (await response.json()) as { entries?: unknown; rank?: unknown }
            if (Array.isArray(data.entries)) {
              shown = true
              return {
                entries: parse(JSON.stringify(data.entries)),
                rank: typeof data.rank === "number" ? data.rank : -1,
              }
            }
          }
        } catch {
          // Unreachable: kept in this browser.
        }
      }
      shared = shown = false
      return fallback.add(entry)
    },
  }
}
