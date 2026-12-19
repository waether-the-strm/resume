// The leaderboard (#317, the MVP): the best times, fastest first. For now it lives in the
// player's own browser (`localBoard`); a shared board on the Worker and D1 replaces it behind
// the same `Board` interface, so the game does not change when it moves.

export interface Entry {
  name: string
  /** The time, in milliseconds. */
  ms: number
  /** When it was played, ISO 8601. */
  at: string
}

export interface Board {
  top(): Promise<Entry[]>
  /** Adds an entry; returns the board after it and the entry's place (0 first, -1 not on it). */
  add(entry: Entry): Promise<{ entries: Entry[]; rank: number }>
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
      const result = insert(read(), { ...entry, name: cleanName(entry.name) })
      write(result.entries)
      return result
    },
  }
}
