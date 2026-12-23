// The game's shared board (#317, ADR 0021): the ten fastest times of everyone who played.
//
//   POST   /api/board/runs   a game starts: the server notes the time and answers with a run id
//   GET    /api/board?screen=narrow|wide   the ten fastest, visible, of this stage and screen;
//          …&ms=<time>   and the place that time would take over every time on that board (#466)
//   POST   /api/board        { run, name, ms, play, w, h }: saves a time on the board of its
//                            screen (narrow or wide, from `w`); answers with that board, its
//                            index in the ten (`rank`) and its place over every time (`place`)
//   DELETE /api/board        { run }: the page that saved a time takes it off again (#466), while
//                            it is open: the run's id is the key, and the run is freed so the
//                            time can be saved again; answers with that board after it
//   DELETE /_/api/board/<id> hides a time (the panel's Hide; behind the private gate, /_/)
//
// The time is the browser's, so it can be faked. What stops the cheap fakes (Jan's choice,
// 18 Dec 2026): a rate limit per address; a run is used once and must have been started on the
// server; the play clock sent with the time (the score without its penalties and bonuses) can be
// no longer than what the server saw pass, and neither is shorter than MIN_MS, which no perfect
// bot beats; a name is cleaned and checked against a short list. A determined player could still
// wait out a run and claim a time a little under it; Jan hides it.
//
// Previews share production's database, so every row carries the stage of the host it came from.
//
// Narrow and wide screens have a board each (src/lib/board-screen.ts): a narrow board is much
// easier. The size is the browser's word too; it is kept with the time, so the panel shows it.

import { authorize, type FeedbackAuthEnv } from "./feedback-auth.ts"
import { allow, type TelemetryLimiter } from "./telemetry.ts"
import { isScreen, isSide, screenOf, type Screen } from "../lib/board-screen.ts"

export const BOARD_PATH = "/api/board"
export const RUNS_PATH = "/api/board/runs"
const BOARD_PREFIX = "/api/board/"
/** Hiding is the panel's, so it lives under the private prefix (ADR 0025). */
export const HIDE_PREFIX = "/_/api/board/"

/** The board shows this many. */
export const BOARD_SIZE = 10
/** The most of a stage's newest times the rail's badge reads (#508): more new times than this
 *  since a browser's last visit show as this many. */
export const RAIL_BOARD_MAX = 200
export const NAME_MAX = 16
/** No time under this is believed: a perfect bot takes about 21 s on the cover. */
export const MIN_MS = 8_000
/** Nor over an hour. */
export const MAX_MS = 60 * 60 * 1000
/** The claimed time may exceed the server's by this much: the launch reaches it a little late. */
export const SLACK_MS = 2_000
/** How long the board's answer may be kept by the edge: a burst of reads costs one query. */
export const BOARD_CACHE_S = 10
/** A run older than this cannot be saved, and is swept. */
export const RUN_LIFE_MS = 24 * 60 * 60 * 1000
const MAX_BODY = 1_000

export type Stage = "production" | "preview" | "local"

export interface BoardEntry {
  id: number
  name: string
  ms: number
  /** When it was saved, SQLite's UTC datetime. */
  at: string
  stage: Stage
  /** Which board it is on. Null only before migration 0006, which puts those on the narrow one. */
  screen: Screen | null
  /** The board's size when it was set, in CSS pixels; null for a time saved before the split. */
  w: number | null
  h: number | null
  hidden: boolean
}

/** A saved time as the rail reads it: no name, no run, nothing that joins two visits. */
export interface BoardTime {
  id: number
  /** When it was saved, SQLite's UTC datetime. */
  at: string
}

/** A time as SQLite's `datetime('now')` stores it: UTC, without a zone. */
export function sqliteTime(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ")
}

export interface BoardStore {
  /** Notes a new run; sweeps runs older than `RUN_LIFE_MS`. */
  start(id: string, stage: Stage, now: number): Promise<void>
  /** When an unused run of this stage started; null if unknown, used or of another stage. */
  peek(id: string, stage: Stage): Promise<number | null>
  /** Marks the run used and returns when it started; null if unknown, used or of another stage. */
  use(id: string, stage: Stage, now: number): Promise<number | null>
  add(entry: {
    stage: Stage
    screen: Screen
    w: number
    h: number
    name: string
    ms: number
    run: string
  }): Promise<number>
  /** The fastest visible entries of a stage's board for a screen. */
  top(stage: Stage, screen: Screen, size: number): Promise<BoardEntry[]>
  /** Every entry, hidden too, fastest first, at most `size` of each stage and screen (the times
   * without a screen, before migration 0006, are a third group), production first:
   * for the panel, so a flood of previews never pushes production's rows off it. */
  all(size: number): Promise<BoardEntry[]>
  /** How many visible times of a stage were saved at or after `since` (SQLite's UTC datetime,
   *  as `sqliteTime` writes it): the Overview's tile, as one `COUNT(*)` (#508). */
  countSince(stage: Stage, since: string): Promise<number>
  /** The newest visible times of a stage, newest first, at most `size`: each one's id and when
   *  it was saved, never its name (ADR 0022). What the rail's badge counts from (#508). */
  recent(stage: Stage, size: number): Promise<BoardTime[]>
  /** Hides one. False when the id is unknown. */
  hide(id: number): Promise<boolean>
  /** Deletes the entry a run of this stage saved and frees the run, so it can save again;
   * returns the board it was on and its time, or null when that run saved nothing here. */
  remove(run: string, stage: Stage): Promise<{ screen: Screen; ms: number } | null>
  /** The place of a time over every visible time on a board, 1 first: the times faster, and the
   * equal ones saved before it (`before`, an id; omitted, every equal one), plus one. */
  place(stage: Stage, screen: Screen, ms: number, before?: number): Promise<number>
}

/** The stage a request was made on: production on strm.dev, local on a loopback, else preview. */
export function stageOf(url: URL): Stage {
  const host = url.hostname
  if (host === "strm.dev" || host === "www.strm.dev") return "production"
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return "local"
  return "preview"
}

/**
 * A name as it is kept: no control or format characters, one space between words, trimmed, at
 * most `NAME_MAX` characters, cut between code points so an emoji is never halved.
 */
export const cleanName = (name: string): string =>
  [
    ...name
      .replace(/[\p{C}]/gu, "")
      .replace(/\s+/g, " ")
      .trim(),
  ]
    .slice(0, NAME_MAX)
    .join("")
    .trim()

// Stems of words no name on Jan's page should carry, in English and Polish. Matched after the name
// is folded: lower case, no accents, digits read as the letters they stand in for, only letters
// kept. Short on purpose: it catches the obvious, the panel's Hide catches the rest.
const BLOCKED = [
  "fuck",
  "shit",
  "cunt",
  "nigg",
  "fagg",
  "nazi",
  "hitler",
  "whore",
  "kurw",
  "chuj",
  "huj",
  "pierdol",
  "pizd",
  "jeban",
  "jebac",
  "cwel",
  "pedal",
  "szmat",
  "dziwk",
]
const LEET: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
}

export function blockedName(name: string): boolean {
  const folded = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\u0142/g, "l")
    .replace(/[0-9@$]/g, (c) => LEET[c] ?? c)
    .replace(/[^a-z]/g, "")
  return BLOCKED.some((stem) => folded.includes(stem))
}

export type Verdict = { ok: true } | { ok: false; error: string }

/**
 * Whether a claimed time can stand, given when the server saw its run start. Pure. `ms` is the
 * score (the play clock, plus a penalty for every lost ball, less a bonus for every crumb), so
 * it can outrun the wall clock; `play` is the clock alone, and that is what the server's own
 * clock bounds.
 */
export function judge(ms: number, play: number, startedAt: number, now: number): Verdict {
  const whole = (n: number) => Number.isInteger(n) && n >= MIN_MS && n <= MAX_MS
  if (!whole(ms) || !whole(play)) return { ok: false, error: "time" }
  if (now - startedAt > RUN_LIFE_MS) return { ok: false, error: "run" }
  if (play > now - startedAt + SLACK_MS) return { ok: false, error: "time" }
  return { ok: true }
}

export interface BoardEnv extends FeedbackAuthEnv {
  /** The real D1, which has every method `BoardDb` names; other modules name fewer. */
  TELEMETRY_DB?: unknown
  BOARD_LIMIT?: TelemetryLimiter
}

export interface BoardOptions {
  /** Defaults to D1; tests and the local preview pass `memoryBoard()`. */
  store?: BoardStore
  now?: () => number
  hits?: Map<string, number[]>
  newId?: () => string
  /** The request already passed the gate of /_/ (private.ts). */
  passed?: boolean
}

export function isBoardPath(pathname: string): boolean {
  return pathname === BOARD_PATH || pathname.startsWith(BOARD_PREFIX)
}

const sharedHits = new Map<string, number[]>()
/** Requests per address and minute when there is no rate-limit binding (local, tests). */
const LOCAL_LIMIT = 30

export async function handleBoard(
  request: Request,
  env: BoardEnv,
  options: BoardOptions = {}
): Promise<Response> {
  const url = new URL(request.url)
  const now = options.now ?? Date.now
  const stage = stageOf(url)
  // Hiding is the panel's: the gate first, before anything is said about the database.
  const hiding = url.pathname.startsWith(HIDE_PREFIX)
  if (hiding) {
    const denied = await authorize(request, env, options.passed ? { passed: true } : {})
    if (denied) return denied
  }
  const store = options.store ?? (env.TELEMETRY_DB ? d1Board(env.TELEMETRY_DB as BoardDb) : null)
  if (!store) return json(503, { error: "no database" })

  if (hiding) {
    if (request.method !== "DELETE") return json(405, { error: "method" })
    if (foreign(request, url)) return json(403, { error: "origin" })
    const id = Number(url.pathname.slice(HIDE_PREFIX.length))
    if (!Number.isInteger(id) || id <= 0) return json(400, { error: "invalid" })
    return (await store.hide(id)) ? json(200, { hidden: true }) : json(404, { error: "not found" })
  }

  if (url.pathname === BOARD_PATH && (request.method === "GET" || request.method === "HEAD")) {
    // A page from before the split asks without a screen: the wide board.
    const asked = url.searchParams.get("screen") ?? "wide"
    if (!isScreen(asked)) return json(400, { error: "screen" })
    const read = await readBoard(request, asked, () => store.top(stage, asked, BOARD_SIZE))
    // With a time, the place it would take: counted apart, so the ten stay one cached answer for
    // every reader. A time the board could not hold is not asked about.
    const ms = Number(url.searchParams.get("ms") ?? Number.NaN)
    if (!read.ok || !Number.isInteger(ms) || ms < MIN_MS || ms > MAX_MS) return read
    const board = (await read.json()) as Record<string, unknown>
    return json(200, { ...board, place: await store.place(stage, asked, ms) })
  }
  const removing = request.method === "DELETE" && url.pathname === BOARD_PATH
  if (request.method !== "POST" && !removing) return json(405, { error: "method" })
  if (foreign(request, url)) return json(403, { error: "origin" })

  const ip = request.headers.get("cf-connecting-ip") ?? "local"
  const within = env.BOARD_LIMIT
    ? (await env.BOARD_LIMIT.limit({ key: `board:${ip}` })).success
    : allow(options.hits ?? sharedHits, `board:${ip}`, LOCAL_LIMIT, now(), 60_000)
  if (!within) return json(429, { error: "rate" })

  if (url.pathname === RUNS_PATH) {
    const id = (options.newId ?? newRunId)()
    await store.start(id, stage, now())
    return json(201, { run: id })
  }
  if (url.pathname !== BOARD_PATH) return json(404, { error: "not found" })

  // Refused on what it declares before it is read, then on what it is.
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) {
    return json(413, { error: "size" })
  }
  const raw = await request.text()
  if (raw.length > MAX_BODY) return json(413, { error: "size" })
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return json(400, { error: "invalid" })
  }
  const { run, name, ms, play = ms, w, h } = (body ?? {}) as Record<string, unknown>
  if (typeof run !== "string" || !/^[a-z0-9]{16,40}$/.test(run)) {
    return json(400, { error: "run" })
  }
  if (removing) {
    const removed = await store.remove(run, stage)
    if (!removed) return json(404, { error: "not found" })
    const { screen } = removed
    // The next read of that board is fresh, not the cached one with the time still on it.
    await edge()
      ?.delete(boardKey(url, screen))
      .catch(() => undefined)
    const entries = await store.top(stage, screen, BOARD_SIZE)
    // And where the time would stand if it were saved again.
    const place = await store.place(stage, screen, removed.ms)
    return json(200, { screen, entries: entries.map(publicEntry), place })
  }
  if (typeof name !== "string" || typeof ms !== "number" || typeof play !== "number") {
    return json(400, { error: "invalid" })
  }
  // Without the board's size the time has no board to go on.
  if (!isSide(w) || !isSide(h)) return json(400, { error: "size" })
  const screen = screenOf(w)
  const clean = cleanName(name)
  if (!clean) return json(400, { error: "name" })
  if (blockedName(clean)) return json(422, { error: "name" })
  // The verdict first, so a refused time leaves the run as it was; then the run is used, at
  // most once even when two saves race.
  const at = now()
  const startedAt = await store.peek(run, stage)
  if (startedAt === null) return json(409, { error: "run" })
  const verdict = judge(ms, play, startedAt, at)
  if (!verdict.ok) return json(422, { error: verdict.error })
  if ((await store.use(run, stage, at)) === null) return json(409, { error: "run" })
  const id = await store.add({ stage, screen, w, h, name: clean, ms, run })
  const entries = await store.top(stage, screen, BOARD_SIZE)
  return json(201, {
    screen,
    entries: entries.map(publicEntry),
    rank: entries.findIndex((e) => e.id === id),
    place: await store.place(stage, screen, ms, id),
  })
}

const publicEntry = (e: BoardEntry) => ({ name: e.name, ms: e.ms, at: e.at })

function newRunId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")
}

function foreign(request: Request, url: URL): boolean {
  const origin = request.headers.get("origin")
  return origin !== null && origin !== url.origin
}

function json(status: number, body: unknown, cache = "no-store"): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache },
  })
}

/** The key the edge keeps a board's answer under. */
const boardKey = (url: URL, screen: Screen): Request =>
  new Request(`${url.origin}${BOARD_PATH}?screen=${screen}`)

/** The edge's cache, where there is one (the Worker on a zone; not tests, not workers.dev). */
const edge = (): Cache | undefined =>
  typeof caches === "undefined" ? undefined : (caches as unknown as { default?: Cache }).default

/**
 * Reading is open and unlimited, so it is cached for `BOARD_CACHE_S`: a burst of readers costs
 * one query on the database that feedback and telemetry share. A save answers with the board
 * itself, so the saver never waits on the cache.
 */
async function readBoard(
  request: Request,
  screen: Screen,
  read: () => Promise<BoardEntry[]>
): Promise<Response> {
  const cache = edge()
  const key = boardKey(new URL(request.url), screen)
  const hit = await cache?.match(key).catch(() => undefined)
  if (hit) return hit
  const response = json(
    200,
    { screen, entries: (await read()).map(publicEntry) },
    `public, max-age=${BOARD_CACHE_S}`
  )
  await cache?.put(key, response.clone()).catch(() => undefined)
  return response
}

// The stores.

export interface BoardStatement {
  run(): Promise<{ meta?: { changes?: number; last_row_id?: number } }>
  all<T = unknown>(): Promise<{ results: T[] }>
  first<T = unknown>(): Promise<T | null>
}

export interface BoardDb {
  prepare(sql: string): BoardStatement & { bind(...values: unknown[]): BoardStatement }
}

const COLUMNS =
  "id, name, ms, created_at AS at, stage, screen, w, h, hidden_at IS NOT NULL AS hidden"

export const SQL = {
  sweep: "DELETE FROM board_runs WHERE started_at < ?",
  start: "INSERT INTO board_runs (id, stage, started_at) VALUES (?, ?, ?)",
  peek: "SELECT started_at AS startedAt FROM board_runs WHERE id = ? AND stage = ? AND used_at IS NULL",
  use: `UPDATE board_runs SET used_at = ? WHERE id = ? AND stage = ? AND used_at IS NULL
  RETURNING started_at AS startedAt`,
  add: "INSERT INTO board (stage, screen, w, h, name, ms, run_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
  top: `SELECT ${COLUMNS} FROM board WHERE stage = ? AND screen = ? AND hidden_at IS NULL
  ORDER BY ms, id LIMIT ?`,
  all: `SELECT ${COLUMNS} FROM (
    SELECT *, ROW_NUMBER() OVER (PARTITION BY stage, screen ORDER BY ms, id) AS place FROM board
  ) WHERE place <= ?
  ORDER BY CASE stage WHEN 'production' THEN 0 WHEN 'preview' THEN 1 ELSE 2 END,
    CASE screen WHEN 'wide' THEN 0 WHEN 'narrow' THEN 1 ELSE 2 END, ms, id`,
  countSince: `SELECT COUNT(*) AS n FROM board WHERE stage = ? AND hidden_at IS NULL
  AND created_at >= ?`,
  recent: `SELECT id, created_at AS at FROM board WHERE stage = ? AND hidden_at IS NULL
  ORDER BY created_at DESC, id DESC LIMIT ?`,
  hide: "UPDATE board SET hidden_at = COALESCE(hidden_at, datetime('now')) WHERE id = ?",
  remove: "DELETE FROM board WHERE run_id = ? AND stage = ? RETURNING screen, ms",
  place: `SELECT COUNT(*) AS n FROM board WHERE stage = ? AND screen = ? AND hidden_at IS NULL
  AND (ms < ? OR (ms = ? AND id < ?))`,
  free: "UPDATE board_runs SET used_at = NULL WHERE id = ? AND stage = ?",
} as const

const fromRow = (row: BoardEntry): BoardEntry => ({ ...row, hidden: Boolean(row.hidden) })

export function d1Board(db: BoardDb): BoardStore {
  return {
    async start(id, stage, now) {
      await db
        .prepare(SQL.sweep)
        .bind(now - RUN_LIFE_MS)
        .run()
      await db.prepare(SQL.start).bind(id, stage, now).run()
    },
    async peek(id, stage) {
      const row = await db.prepare(SQL.peek).bind(id, stage).first<{ startedAt: number }>()
      return row ? Number(row.startedAt) : null
    },
    async use(id, stage, now) {
      const row = await db.prepare(SQL.use).bind(now, id, stage).first<{ startedAt: number }>()
      return row ? Number(row.startedAt) : null
    },
    async add({ stage, screen, w, h, name, ms, run }) {
      const result = await db.prepare(SQL.add).bind(stage, screen, w, h, name, ms, run).run()
      return Number(result.meta?.last_row_id ?? 0)
    },
    async top(stage, screen, size) {
      return (await db.prepare(SQL.top).bind(stage, screen, size).all<BoardEntry>()).results.map(
        fromRow
      )
    },
    async all(size) {
      return (await db.prepare(SQL.all).bind(size).all<BoardEntry>()).results.map(fromRow)
    },
    async countSince(stage, since) {
      const row = await db.prepare(SQL.countSince).bind(stage, since).first<{ n: number }>()
      return Number(row?.n ?? 0)
    },
    async recent(stage, size) {
      const { results } = await db
        .prepare(SQL.recent)
        .bind(stage, size)
        .all<{ id: number; at: string }>()
      return results.map((row) => ({ id: Number(row.id), at: row.at }))
    },
    async hide(id) {
      const result = await db.prepare(SQL.hide).bind(id).run()
      return (result.meta?.changes ?? 0) > 0
    },
    async remove(run, stage) {
      const row = await db
        .prepare(SQL.remove)
        .bind(run, stage)
        .first<{ screen: Screen | null; ms: number }>()
      if (!row) return null
      await db.prepare(SQL.free).bind(run, stage).run()
      // A time from before the split has no screen: it is on the narrow board.
      return { screen: row.screen ?? "narrow", ms: Number(row.ms) }
    },
    async place(stage, screen, ms, before = Number.MAX_SAFE_INTEGER) {
      const row = await db
        .prepare(SQL.place)
        .bind(stage, screen, ms, ms, before)
        .first<{ n: number }>()
      return Number(row?.n ?? 0) + 1
    },
  }
}

/** A stored time in milliseconds: SQLite's UTC datetime, or an ISO string (the memory store's
 *  seeds use both). */
function storedMs(value: string): number {
  const text = /[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : `${value.replace(" ", "T")}Z`
  return new Date(text).getTime()
}

/** The same in memory: tests and the local preview server. */
export function memoryBoard(
  seed: (Omit<BoardEntry, "id" | "screen" | "w" | "h"> &
    Partial<Pick<BoardEntry, "screen" | "w" | "h">>)[] = []
): BoardStore {
  const runs = new Map<string, { stage: Stage; startedAt: number; used: boolean }>()
  /** The run that saved each row, by the row's id: kept apart so no entry ever carries it. */
  const runOf = new Map<number, string>()
  const rows: BoardEntry[] = seed.map((e, i) => ({
    screen: null,
    w: null,
    h: null,
    ...e,
    id: i + 1,
  }))
  let lastId = rows.length
  const fastest = (a: BoardEntry, b: BoardEntry) => a.ms - b.ms || a.id - b.id
  return {
    async start(id, stage, now) {
      for (const [key, run] of runs) if (run.startedAt < now - RUN_LIFE_MS) runs.delete(key)
      runs.set(id, { stage, startedAt: now, used: false })
    },
    async peek(id, stage) {
      const run = runs.get(id)
      return !run || run.used || run.stage !== stage ? null : run.startedAt
    },
    async use(id, stage, _now) {
      const run = runs.get(id)
      if (!run || run.used || run.stage !== stage) return null
      run.used = true
      return run.startedAt
    },
    async add({ stage, screen, w, h, name, ms, run }) {
      const id = ++lastId
      runOf.set(id, run)
      const at = sqliteTime(new Date())
      rows.push({ id, stage, screen, w, h, name, ms, at, hidden: false })
      return id
    },
    async top(stage, screen, size) {
      return rows
        .filter((r) => r.stage === stage && r.screen === screen && !r.hidden)
        .sort(fastest)
        .slice(0, size)
        .map((r) => ({ ...r }))
    },
    async all(size) {
      const order: Stage[] = ["production", "preview", "local"]
      const screens: (Screen | null)[] = ["wide", "narrow", null]
      return order.flatMap((stage) =>
        screens.flatMap((screen) =>
          rows
            .filter((r) => r.stage === stage && r.screen === screen)
            .sort(fastest)
            .slice(0, size)
            .map((r) => ({ ...r }))
        )
      )
    },
    async countSince(stage, since) {
      const from = storedMs(since)
      return rows.filter((r) => r.stage === stage && !r.hidden && storedMs(r.at) >= from).length
    },
    async recent(stage, size) {
      return rows
        .filter((r) => r.stage === stage && !r.hidden)
        .sort((a, b) => storedMs(b.at) - storedMs(a.at) || b.id - a.id)
        .slice(0, size)
        .map((r) => ({ id: r.id, at: r.at }))
    },
    async hide(id) {
      const row = rows.find((r) => r.id === id)
      if (!row) return false
      row.hidden = true
      return true
    },
    async remove(run, stage) {
      const at = rows.findIndex((r) => r.stage === stage && runOf.get(r.id) === run)
      const row = rows[at]
      if (!row) return null
      rows.splice(at, 1)
      runOf.delete(row.id)
      const saved = runs.get(run)
      if (saved && saved.stage === stage) saved.used = false
      return { screen: row.screen ?? "narrow", ms: row.ms }
    },
    async place(stage, screen, ms, before = Number.MAX_SAFE_INTEGER) {
      const ahead = rows.filter(
        (r) =>
          r.stage === stage &&
          r.screen === screen &&
          !r.hidden &&
          (r.ms < ms || (r.ms === ms && r.id < before))
      )
      return ahead.length + 1
    },
  }
}
