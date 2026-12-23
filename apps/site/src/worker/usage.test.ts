import { test } from "node:test"
import assert from "node:assert/strict"
import { BODY_MAX } from "../lib/usage.ts"
import {
  countryOf,
  d1Usage,
  handleUsage,
  handleUsageExport,
  memoryUsage,
  READ_CAP,
  RETENTION_DAYS,
  rowsOf,
  SQL,
  type StoredUsageRow,
  type UsageDb,
  type UsageOptions,
  type UsageStatement,
} from "./usage.ts"

const PREVIEW = "https://pr-1-strm-dev.example.workers.dev"
const PRODUCTION = "https://strm.dev"
const VISIT = "0b9c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3"
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1"

const batch = (events: unknown[] = [{ t: "first_input", at: 400, f: { kind: "touch" } }]) => ({
  v: 1,
  visit: VISIT,
  page: "cover",
  events,
})

function rig(origin = PREVIEW) {
  const store = memoryUsage()
  const logs: string[] = []
  let swept: number | undefined
  const sweeping = { ...store, sweep: async (days: number) => void (swept = days) }
  const options = {
    store: sweeping,
    now: () => 1_000_000,
    hits: new Map<string, number[]>(),
    log: (line: string) => void logs.push(line),
    random: () => 0.99,
  }
  /** `cf` is Cloudflare's reading of the request, as the Worker is given it. */
  const call = (body: unknown, init: RequestInit = {}, more: UsageOptions = {}, cf?: unknown) => {
    const headers = new Headers(init.headers)
    if (!headers.has("origin")) headers.set("origin", origin)
    headers.set("cf-connecting-ip", "1.2.3.4")
    if (!headers.has("user-agent")) headers.set("user-agent", SAFARI)
    const request = new Request(`${origin}/api/usage`, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      ...init,
      headers,
    })
    if (cf !== undefined) Object.defineProperty(request, "cf", { value: cf })
    return handleUsage(request, {}, { ...options, ...more })
  }
  return { store, logs, call, options, swept: () => swept }
}

test("a batch is stored, one row per event, with the stage of its host", async () => {
  const { store, call } = rig()
  const response = await call(
    batch([
      { t: "visit", at: 3, f: { width: "360", pointer: "coarse", ref: "social" } },
      { t: "first_input", at: 400, f: { kind: "touch" } },
    ])
  )
  assert.equal(response.status, 204)
  assert.equal(await response.text(), "")
  assert.deepEqual(
    store.rows.map(({ stage, visit, page, type, atMs }) => ({ stage, visit, page, type, atMs })),
    [
      { stage: "preview", visit: VISIT, page: "cover", type: "visit", atMs: 3 },
      { stage: "preview", visit: VISIT, page: "cover", type: "first_input", atMs: 400 },
    ]
  )
  const production = rig(PRODUCTION)
  await production.call(batch())
  assert.equal(production.store.rows[0]?.stage, "production")
})

test("the visit gets the browser's and the system's family from the request, not the page", async () => {
  const { store, call } = rig()
  await call(batch([{ t: "visit", at: 1, f: { width: "360", browser: "Lynx", os: "Plan 9" } }]))
  assert.deepEqual(store.rows[0]?.payload, { width: "360", browser: "Safari", os: "iOS" })
  // Nothing of the request but those two words is kept: no version, no address.
  const kept = JSON.stringify(store.rows.map((row) => row.payload))
  for (const part of ["18", "1.2.3.4", "Mozilla", "iPhone", "Lynx"])
    assert.ok(!kept.includes(part), part)
  assert.deepEqual(
    rowsOf(
      { v: 1, visit: VISIT, page: "cover", events: [{ t: "leave", at: 9, f: {} }] },
      "local",
      SAFARI
    )[0]?.payload,
    {}
  )
})

test("a link opened inside an app is a visit from an in-app browser, not from no browser", async () => {
  const { store, call } = rig()
  const app =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148"
  await call(batch([{ t: "visit", at: 1, f: { width: "360" } }]), {
    headers: { "user-agent": app },
  })
  assert.deepEqual(store.rows[0]?.payload, { width: "360", browser: "in-app", os: "iOS" })
  const named = `${app} Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; en_US; en; scale=3.00)`
  await call(batch([{ t: "visit", at: 1, f: {} }]), { headers: { "user-agent": named } })
  assert.deepEqual(store.rows[1]?.payload, { browser: "Instagram", os: "iOS" })
  // The agent itself is never kept.
  const kept = JSON.stringify(store.rows.map((row) => row.payload))
  for (const part of ["Mozilla", "iPhone", "357", "Mobile"]) assert.ok(!kept.includes(part), part)
})

test("the visit gets its country from the request: two letters, nothing finer", async () => {
  const { store, call } = rig()
  const visit = (f: Record<string, unknown> = { width: "360" }) => batch([{ t: "visit", at: 1, f }])
  await call(visit(), {}, {}, { country: "NO", region: "Oslo", city: "Oslo" })
  assert.deepEqual(store.rows[0]?.payload, {
    width: "360",
    browser: "Safari",
    os: "iOS",
    country: "NO",
  })
  // Only the visit carries it.
  await call(batch([{ t: "first_input", at: 4, f: { kind: "touch" } }]), {}, {}, { country: "NO" })
  assert.deepEqual(store.rows[1]?.payload, { kind: "touch" })
  // Nothing finer than the country is kept.
  assert.ok(!JSON.stringify(store.rows).includes("Oslo"))
})

test("a country the page claims is not believed", async () => {
  const { store, call } = rig()
  await call(batch([{ t: "visit", at: 1, f: { country: "PL" } }]), {}, {}, { country: "NO" })
  assert.equal(store.rows[0]?.payload.country, "NO")
  // Without Cloudflare's reading (a local server, a test) there is none, whatever the page says.
  await call(batch([{ t: "visit", at: 1, f: { country: "PL" } }]))
  assert.equal(store.rows[1]?.payload.country, undefined)
})

test("an unknown, special or malformed country is stored as none", async () => {
  for (const country of ["XX", "T1", "no", "NOR", "N", "", " NO", 47, null, undefined]) {
    const { store, call } = rig()
    await call(batch([{ t: "visit", at: 1, f: {} }]), {}, {}, { country })
    assert.equal(store.rows[0]?.payload.country, undefined, String(country))
  }
  assert.equal(countryOf("SE"), "SE")
  assert.equal(countryOf("XX"), undefined)
  assert.equal(countryOf("T1"), undefined)
  // A local server's rows get none even where a reading is given (wrangler's own `cf`).
  const local = rowsOf(
    { v: 1, visit: VISIT, page: "cover", events: [{ t: "visit", at: 1, f: {} }] },
    "local",
    "",
    "NO"
  )
  assert.equal(local[0]?.payload.country, undefined)
})

test("the export carries the visit's country", async () => {
  const { store, call } = rig(PRODUCTION)
  await call(batch([{ t: "visit", at: 1, f: { width: "360" } }]), {}, {}, { country: "NO" })
  const response = await handleUsageExport(
    new Request(`${PRODUCTION}/_feedback-review/usage.json?stage=production&days=1`),
    {},
    { store }
  )
  const body = (await response.json()) as { rows: { type: string; fields: object }[] }
  assert.deepEqual(body.rows[0]?.fields, {
    width: "360",
    browser: "Safari",
    os: "iOS",
    country: "NO",
  })
})

test("a visitor who asks not to be tracked is not stored", async () => {
  const { store, call } = rig()
  assert.equal((await call(batch(), { headers: { "sec-gpc": "1" } })).status, 204)
  assert.equal((await call(batch(), { headers: { dnt: "1" } })).status, 204)
  assert.equal(store.rows.length, 0)
})

test("another site cannot post, and only POST is taken", async () => {
  const { store, call } = rig()
  assert.equal((await call(batch(), { headers: { origin: "https://example.org" } })).status, 403)
  const get = await handleUsage(new Request(`${PREVIEW}/api/usage`), {}, { store })
  assert.equal(get.status, 405)
  assert.equal(store.rows.length, 0)
})

test("what is not a batch is refused, and so is a long one", async () => {
  const { store, call } = rig()
  assert.equal((await call("{")).status, 400)
  assert.equal((await call({ v: 1, visit: "x", page: "cover", events: [] })).status, 400)
  assert.equal((await call(batch([{ t: "unknown", at: 1 }]))).status, 400)
  assert.equal((await call("x".repeat(BODY_MAX + 1))).status, 413)
  assert.equal(store.rows.length, 0)
})

test("an address is held to a rate", async () => {
  const { call } = rig()
  let last = 0
  for (let i = 0; i < 61; i++) last = (await call(batch())).status
  assert.equal(last, 429)
})

test("a failed write is dropped quietly: the page is told nothing went wrong", async () => {
  const { call, logs } = rig()
  const failing = {
    add: async () => {
      throw new Error("no such table: usage_events")
    },
    sweep: async () => undefined,
    read: async () => [],
    visits: async () => 0,
  }
  assert.equal((await call(batch(), {}, { store: failing })).status, 204)
  assert.match(logs.join("\n"), /store_failed/)
})

test("without a database the batch is logged", async () => {
  const logs: string[] = []
  const response = await handleUsage(
    new Request(`${PREVIEW}/api/usage`, { method: "POST", body: JSON.stringify(batch()) }),
    {},
    { log: (line) => void logs.push(line), hits: new Map() }
  )
  assert.equal(response.status, 204)
  assert.match(logs[0] ?? "", /first_input/)
})

test("now and then a request sweeps what is older than the retention", async () => {
  const quiet = rig()
  await quiet.call(batch())
  assert.equal(quiet.swept(), undefined)
  const sweeping = rig()
  const waited: Promise<unknown>[] = []
  await sweeping.call(
    batch(),
    {},
    { random: () => 0, waitUntil: (promise) => void waited.push(promise) }
  )
  await Promise.all(waited)
  assert.equal(sweeping.swept(), RETENTION_DAYS)
})

test("the D1 store writes one statement per row, in one batch", async () => {
  const bound: unknown[][] = []
  let batches = 0
  const statement = (sql: string) => ({
    sql,
    bind(...values: unknown[]) {
      bound.push([sql, ...values])
      return this
    },
    run: async () => undefined,
    all: async () => ({ results: [] }),
  })
  const store = d1Usage({
    prepare: (sql) => statement(sql),
    batch: async (statements) => void (batches += statements.length > 0 ? 1 : 0),
  })
  await store.add(
    rowsOf(
      { v: 1, visit: VISIT, page: "play", events: [{ t: "leave", at: 9, f: { acted: true } }] },
      "production",
      ""
    )
  )
  await store.sweep(180)
  assert.equal(batches, 1)
  assert.deepEqual(bound, [
    [SQL.add, "production", VISIT, "play", "leave", 9, '{"acted":true}'],
    [SQL.sweep, "-180 days"],
  ])
})

const stampAgo = (days: number): string =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 19).replace("T", " ")

const stored = (
  partial: Partial<StoredUsageRow> & Pick<StoredUsageRow, "id" | "stage" | "receivedAt">
): StoredUsageRow => ({
  visit: VISIT,
  page: "cover",
  type: "visit",
  atMs: 1,
  payload: {},
  ...partial,
})

test("read returns one stage, the window, oldest first, and the cap", async () => {
  const store = memoryUsage()
  store.rows.push(
    stored({ id: 1, stage: "production", receivedAt: stampAgo(40), type: "leave" }),
    stored({ id: 2, stage: "preview", receivedAt: stampAgo(2), type: "visit" }),
    stored({ id: 3, stage: "production", receivedAt: stampAgo(10), type: "first_input" }),
    stored({ id: 4, stage: "production", receivedAt: stampAgo(1), type: "leave" }),
    stored({ id: 5, stage: "local", receivedAt: stampAgo(1), type: "visit" })
  )
  const rows = await store.read({ stage: "production", days: 30 })
  assert.deepEqual(
    rows.map((row) => row.id),
    [3, 4]
  )
  const preview = await store.read({ stage: "preview", days: 30 })
  assert.deepEqual(
    preview.map((row) => row.id),
    [2]
  )
  const wide = await store.read({ stage: "production", days: 180 })
  assert.deepEqual(
    wide.map((row) => row.id),
    [1, 3, 4]
  )

  const capped = memoryUsage()
  for (let i = 1; i <= READ_CAP + 5; i++) {
    capped.rows.push(stored({ id: i, stage: "production", receivedAt: stampAgo(1) }))
  }
  const kept = await capped.read({ stage: "production", days: 30 })
  assert.equal(kept.length, READ_CAP)
  assert.equal(kept[0]?.id, 6)
  assert.equal(kept.at(-1)?.id, READ_CAP + 5)
})

test("the D1 store reads one stage, newest first under the cap, then oldest first", async () => {
  const bound: unknown[][] = []
  const statement = (sql: string) => ({
    sql,
    bind(...values: unknown[]) {
      bound.push([sql, ...values])
      return this
    },
    run: async () => undefined,
    all: async <T>() => ({
      results: [
        {
          id: 2,
          receivedAt: "2026-12-19 10:00:00",
          stage: "production",
          visit: VISIT,
          page: "cover",
          type: "leave",
          atMs: 9,
          payload: '{"acted":true}',
        },
        {
          id: 1,
          receivedAt: "2026-12-18 10:00:00",
          stage: "production",
          visit: VISIT,
          page: "cover",
          type: "visit",
          atMs: 1,
          payload: "{}",
        },
      ] as T[],
    }),
  })
  const store = d1Usage({
    prepare: (sql) => statement(sql),
    batch: async () => undefined,
  })
  const rows = await store.read({ stage: "production", days: 30 })
  assert.deepEqual(bound, [[SQL.read, "production", "-30 days", READ_CAP]])
  assert.deepEqual(
    rows.map((row) => ({ id: row.id, type: row.type, payload: row.payload })),
    [
      { id: 1, type: "visit", payload: {} },
      { id: 2, type: "leave", payload: { acted: true } },
    ]
  )
})

test("visits counts distinct visits of one stage inside the window, in memory", async () => {
  const store = memoryUsage()
  store.rows.push(
    stored({ id: 1, stage: "production", receivedAt: stampAgo(1), visit: "a" }),
    stored({ id: 2, stage: "production", receivedAt: stampAgo(2), visit: "a", type: "leave" }),
    stored({ id: 3, stage: "production", receivedAt: stampAgo(3), visit: "b" }),
    stored({ id: 4, stage: "production", receivedAt: stampAgo(20), visit: "c" }),
    stored({ id: 5, stage: "preview", receivedAt: stampAgo(1), visit: "d" }),
    stored({ id: 6, stage: "preview", receivedAt: stampAgo(1), visit: "e" })
  )
  assert.equal(await store.visits({ stage: "production", days: 7 }), 2)
  assert.equal(await store.visits({ stage: "production", days: 30 }), 3)
  assert.equal(await store.visits({ stage: "preview", days: 7 }), 2)
  assert.equal(await store.visits({ stage: "local", days: 7 }), 0)
})

test("the D1 store counts visits with one statement bound to the stage and the window", async () => {
  const bound: unknown[][] = []
  const db = (results: unknown[]): UsageDb => ({
    prepare: (sql) => {
      const statement: UsageStatement = {
        bind(...values) {
          bound.push([sql, ...values])
          return statement
        },
        run: async () => undefined,
        all: async <T>() => ({ results: results as T[] }),
      }
      return statement
    },
    batch: async () => undefined,
  })
  assert.equal(await d1Usage(db([{ visits: 4 }])).visits({ stage: "preview", days: 7 }), 4)
  assert.deepEqual(bound, [[SQL.visits, "preview", "-7 days"]])
  assert.match(SQL.visits, /COUNT\(DISTINCT visit\)/)
  assert.equal(await d1Usage(db([])).visits({ stage: "preview", days: 7 }), 0)
})
