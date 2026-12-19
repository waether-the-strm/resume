import { test } from "node:test"
import assert from "node:assert/strict"
import { BODY_MAX } from "../lib/usage.ts"
import {
  d1Usage,
  handleUsage,
  memoryUsage,
  RETENTION_DAYS,
  rowsOf,
  SQL,
  type UsageOptions,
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
  const call = (body: unknown, init: RequestInit = {}, more: UsageOptions = {}) => {
    const headers = new Headers(init.headers)
    if (!headers.has("origin")) headers.set("origin", origin)
    headers.set("cf-connecting-ip", "1.2.3.4")
    if (!headers.has("user-agent")) headers.set("user-agent", SAFARI)
    return handleUsage(
      new Request(`${origin}/api/usage`, {
        method: "POST",
        body: typeof body === "string" ? body : JSON.stringify(body),
        ...init,
        headers,
      }),
      {},
      { ...options, ...more }
    )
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
