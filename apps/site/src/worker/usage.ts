// POST /api/usage (ADR 0022): what the cover and the game report about their own use.
//
// The browser sends a batch of events of one visit (one load of a page). The Worker keeps what
// the contract allows (`lib/usage.ts`) and nothing else: no address, no user agent, no cookie.
// From the request it adds three things to the `visit` event: the browser's and the system's
// family, without versions, and the country Cloudflare gives the request, as two letters
// (ADR 0022, amended). The address is read for the rate limit only and is not stored.
//
// A visitor who asks not to be tracked (Sec-GPC, DNT) is not stored even if the page sent
// something. The answer is 204 whether or not the batch was kept, so the page never retries;
// a missing table (migration 0005 not applied yet) or a failed write is logged and dropped.
//
// Previews share production's database, so every row carries the stage of the host it came from.

import { BODY_MAX, parseBatch, type UsageBatch, type UsageValue } from "../lib/usage.ts"
import { stageOf, type Stage } from "./board.ts"
import { placeOf, readAgent } from "./environment.ts"
import { allow, type TelemetryLimiter } from "./telemetry.ts"

export { USAGE_PATH } from "../lib/usage.ts"

/** Rows older than this are deleted. */
export const RETENTION_DAYS = 180
/** One request in this many also sweeps the old rows. */
const SWEEP_ONE_IN = 50
export const LOCAL_LIMIT = 60

export interface UsageRow {
  stage: Stage
  visit: string
  page: string
  type: string
  atMs: number
  payload: Record<string, UsageValue>
}
/** A row as it is read back: with its id and the time the Worker received it (UTC). */
export interface StoredUsageRow extends UsageRow {
  id: number
  receivedAt: string
}

/** The rows of one read: one stage, a window of days, oldest first, capped. */
export interface UsageRead {
  stage: Stage
  days: number
}

export interface UsageStore {
  add(rows: UsageRow[]): Promise<void>
  /** Deletes the rows received more than `days` days ago. */
  sweep(days: number): Promise<void>
  /**
   * The rows of one stage received in the last `days` days, oldest first, at most `READ_CAP`.
   * When more match, the newest `READ_CAP` are kept and then listed oldest first.
   */
  read(query: UsageRead): Promise<StoredUsageRow[]>
  /** The number of distinct visits of one stage with a row received in the last `days` days. */
  visits(query: UsageRead): Promise<number>
}

export interface UsageStatement {
  bind(...values: unknown[]): UsageStatement
  run(): Promise<unknown>
  all<T = unknown>(): Promise<{ results: T[] }>
}
export interface UsageDb {
  prepare(sql: string): UsageStatement
  batch(statements: UsageStatement[]): Promise<unknown>
}

/** One export holds at most this many rows. */
export const READ_CAP = 20_000
/** The export's window, in days. */
export const DAYS_MIN = 1
export const DAYS_MAX = 180
export const DAYS_DEFAULT = 30
export const USAGE_EXPORT_PATH = "/_/api/usage.json"
const STAGES: readonly Stage[] = ["production", "preview", "local"]

export interface UsageEnv {
  TELEMETRY_DB?: unknown
  USAGE_LIMIT?: TelemetryLimiter
}

export interface UsageOptions {
  store?: UsageStore
  now?: () => number
  hits?: Map<string, number[]>
  log?: (line: string) => void
  /** Zero to one; decides whether this request sweeps. */
  random?: () => number
  /** Keeps the sweep alive after the response. The Worker passes `ctx.waitUntil`. */
  waitUntil?: (promise: Promise<unknown>) => void
}

const sharedHits = new Map<string, number[]>()
const empty = (status = 204): Response => new Response(null, { status })
const refuse = (status: number, error: string): Response =>
  new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json" },
  })

/**
 * A country as two capital letters, or undefined: unknown, missing, malformed, or one of
 * Cloudflare's special values (`XX` unknown, `T1` Tor).
 */
export function countryOf(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^[A-Z]{2}$/.test(value)) return undefined
  return value === "XX" || value === "T1" ? undefined : value
}

/**
 * The rows of a batch, with the browser's and the system's family and the country on its
 * `visit`. `country` is Cloudflare's `request.cf.country`; a local server has none.
 */
export function rowsOf(
  batch: UsageBatch,
  stage: Stage,
  userAgent: string,
  country?: unknown
): UsageRow[] {
  return batch.events.map((event) => {
    const payload = { ...event.f }
    if (event.t === "visit") {
      // Whatever the page sent for these three is not believed.
      delete payload.browser
      delete payload.os
      delete payload.country
      const agent = readAgent(userAgent)
      if (agent.browser) payload.browser = agent.browser.slice(0, 24)
      if (agent.os) payload.os = agent.os.slice(0, 16)
      const place = stage === "local" ? undefined : countryOf(country)
      if (place) payload.country = place
    }
    return { stage, visit: batch.visit, page: batch.page, type: event.t, atMs: event.at, payload }
  })
}

/** True when the request says its visitor asks not to be tracked: Global Privacy Control or Do
 *  Not Track. The server's half of `measuringOff`; the traffic endpoint asks it too. */
export function asksNotToBeTracked(request: Request): boolean {
  return request.headers.get("sec-gpc") === "1" || request.headers.get("dnt") === "1"
}

export async function handleUsage(
  request: Request,
  env: UsageEnv,
  options: UsageOptions = {}
): Promise<Response> {
  if (request.method !== "POST") return refuse(405, "method")
  const url = new URL(request.url)
  // The page posts from the same origin; another site cannot post through a visitor.
  const origin = request.headers.get("origin")
  if (origin !== null && origin !== url.origin) return refuse(403, "origin")
  if (asksNotToBeTracked(request)) return empty()

  const now = options.now ?? Date.now
  const log = options.log ?? ((line: string) => console.log(line))
  const ip = request.headers.get("cf-connecting-ip") ?? "local"
  const within = env.USAGE_LIMIT
    ? (await env.USAGE_LIMIT.limit({ key: `usage:${ip}` })).success
    : allow(options.hits ?? sharedHits, `usage:${ip}`, LOCAL_LIMIT, now(), 60_000)
  if (!within) return refuse(429, "rate")

  if (Number(request.headers.get("content-length") ?? 0) > BODY_MAX) return refuse(413, "size")
  const raw = await request.text()
  if (raw.length > BODY_MAX) return refuse(413, "size")
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return refuse(400, "invalid")
  }
  const batch = parseBatch(body)
  if (!batch) return refuse(400, "invalid")

  const rows = rowsOf(
    batch,
    stageOf(url),
    request.headers.get("user-agent") ?? "",
    placeOf(request)?.country
  )
  const store = options.store ?? (env.TELEMETRY_DB ? d1Usage(env.TELEMETRY_DB as UsageDb) : null)
  if (!store) {
    log(JSON.stringify({ usage: rows }))
    return empty()
  }
  try {
    await store.add(rows)
  } catch {
    log(JSON.stringify({ usage: "store_failed", events: rows.length }))
    return empty()
  }
  if ((options.random ?? Math.random)() < 1 / SWEEP_ONE_IN) {
    const sweep = store.sweep(RETENTION_DAYS).catch(() => undefined)
    if (options.waitUntil) options.waitUntil(sweep)
    else void sweep
  }
  return empty()
}

export const SQL = {
  add: "INSERT INTO usage_events (stage, visit, page, type, at_ms, payload) VALUES (?, ?, ?, ?, ?, ?)",
  sweep: "DELETE FROM usage_events WHERE received_at < datetime('now', ?)",
  // Newest first so a cap keeps the latest rows; the store then reverses to oldest first.
  read: `SELECT id, received_at AS receivedAt, stage, visit, page, type, at_ms AS atMs, payload
    FROM usage_events
    WHERE stage = ? AND received_at >= datetime('now', ?)
    ORDER BY received_at DESC, id DESC
    LIMIT ?`,
  visits: `SELECT COUNT(DISTINCT visit) AS visits
    FROM usage_events
    WHERE stage = ? AND received_at >= datetime('now', ?)`,
}

export function d1Usage(db: UsageDb): UsageStore {
  return {
    async add(rows) {
      const insert = db.prepare(SQL.add)
      await db.batch(
        rows.map((row) =>
          insert.bind(
            row.stage,
            row.visit,
            row.page,
            row.type,
            row.atMs,
            JSON.stringify(row.payload)
          )
        )
      )
    },
    async sweep(days) {
      await db.prepare(SQL.sweep).bind(`-${days} days`).run()
    },
    async read({ stage, days }) {
      const { results } = await db
        .prepare(SQL.read)
        .bind(stage, `-${days} days`, READ_CAP)
        .all<D1UsageRow>()
      return results.map(fromD1).reverse()
    },
    async visits({ stage, days }) {
      const { results } = await db
        .prepare(SQL.visits)
        .bind(stage, `-${days} days`)
        .all<{ visits: number }>()
      return Number(results[0]?.visits ?? 0)
    },
  }
}

interface D1UsageRow {
  id: number
  receivedAt: string
  stage: Stage
  visit: string
  page: string
  type: string
  atMs: number
  payload: string
}

function fromD1(row: D1UsageRow): StoredUsageRow {
  let payload: Record<string, UsageValue> = {}
  try {
    const parsed: unknown = JSON.parse(row.payload)
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      payload = parsed as Record<string, UsageValue>
    }
  } catch {
    payload = {}
  }
  return {
    id: row.id,
    receivedAt: row.receivedAt,
    stage: row.stage,
    visit: row.visit,
    page: row.page,
    type: row.type,
    atMs: row.atMs,
    payload,
  }
}

const stamp = (ms: number): string => new Date(ms).toISOString().slice(0, 19).replace("T", " ")

/** A store in memory: the local server's, and the tests'. `rows` is what it holds. */
export function memoryUsage(): UsageStore & { rows: StoredUsageRow[] } {
  const rows: StoredUsageRow[] = []
  return {
    rows,
    async add(added) {
      const receivedAt = stamp(Date.now())
      for (const row of added) rows.push({ ...row, id: rows.length + 1, receivedAt })
    },
    async sweep(days) {
      const before = stamp(Date.now() - days * 86_400_000)
      for (let i = rows.length - 1; i >= 0; i--) {
        if ((rows[i]?.receivedAt ?? "") < before) rows.splice(i, 1)
      }
    },
    async read({ stage, days }) {
      const before = stamp(Date.now() - days * 86_400_000)
      const matched = rows.filter((row) => row.stage === stage && row.receivedAt >= before)
      matched.sort((a, b) =>
        a.receivedAt === b.receivedAt ? a.id - b.id : a.receivedAt < b.receivedAt ? -1 : 1
      )
      return matched.length > READ_CAP ? matched.slice(-READ_CAP) : matched
    },
    async visits({ stage, days }) {
      const before = stamp(Date.now() - days * 86_400_000)
      return new Set(
        rows.filter((row) => row.stage === stage && row.receivedAt >= before).map((r) => r.visit)
      ).size
    },
  }
}

export type UsageQuery = { stage: Stage; days: number } | { error: "stage" | "days" }

/** `stage` and `days` of the export. Missing values are the defaults; anything else is refused. */
export function readUsageQuery(url: URL): UsageQuery {
  const rawStage = url.searchParams.get("stage")
  const rawDays = url.searchParams.get("days")
  const stage = (rawStage ?? "production") as Stage
  if (!STAGES.includes(stage)) return { error: "stage" }
  if (rawDays === null) return { stage, days: DAYS_DEFAULT }
  if (!/^[0-9]+$/.test(rawDays)) return { error: "days" }
  const days = Number(rawDays)
  if (days < DAYS_MIN || days > DAYS_MAX) return { error: "days" }
  return { stage, days }
}

const missingTable = (error: unknown): boolean =>
  error instanceof Error && /no such table:\s*usage_events/i.test(error.message)

export interface UsageExportOptions {
  store?: UsageStore
}

/**
 * GET `/_/api/usage.json`: the stored rows of one stage, behind the panel's password
 * (the caller authorizes first). A missing table is a 503 in JSON, not a stack.
 */
export async function handleUsageExport(
  request: Request,
  env: UsageEnv,
  options: UsageExportOptions = {}
): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return refuse(405, "method")
  const query = readUsageQuery(new URL(request.url))
  if ("error" in query) return refuse(400, query.error)
  const store = options.store ?? (env.TELEMETRY_DB ? d1Usage(env.TELEMETRY_DB as UsageDb) : null)
  if (!store) return refuse(503, "no database")
  let rows: StoredUsageRow[]
  try {
    rows = await store.read(query)
  } catch (error) {
    if (missingTable(error)) return refuse(503, "usage table missing")
    return refuse(503, "read failed")
  }
  const body = {
    stage: query.stage,
    days: query.days,
    rows: rows.map((row) => ({
      id: row.id,
      receivedAt: row.receivedAt,
      visit: row.visit,
      page: row.page,
      type: row.type,
      atMs: row.atMs,
      fields: row.payload,
    })),
  }
  return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}
