import { test } from "node:test"
import assert from "node:assert/strict"
import { handleFeedback } from "./feedback.ts"
import { memoryUsage, USAGE_EXPORT_PATH, type StoredUsageRow } from "./usage.ts"

const PASSWORD = "correct horse"
const basic = (password: string, user = "jan"): string => `Basic ${btoa(`${user}:${password}`)}`

const get = (path: string, authorization?: string): Request =>
  new Request(`https://strm.dev${path}`, {
    headers: authorization ? { authorization } : {},
  })

const row = (id: number, stage: StoredUsageRow["stage"] = "production"): StoredUsageRow => ({
  id,
  receivedAt: new Date().toISOString().slice(0, 19).replace("T", " "),
  stage,
  visit: "0b9c1d2e-3f40-4a5b-8c6d-7e8f90a1b2c3",
  page: "cover",
  type: "visit",
  atMs: 3,
  payload: { width: "360" },
})

test("the usage export is 401 without the password", async () => {
  const store = memoryUsage()
  store.rows.push(row(1))
  const response = await handleFeedback(
    get(USAGE_EXPORT_PATH),
    { FEEDBACK_PASSWORD: PASSWORD },
    {
      usage: store,
      hits: new Map(),
    }
  )
  assert.equal(response.status, 401)
  assert.equal(response.headers.get("www-authenticate"), 'Basic realm="feedback", charset="UTF-8"')
})

test("the export defaults to production and 30 days", async () => {
  const store = memoryUsage()
  store.rows.push(row(1, "production"), row(2, "preview"))
  const response = await handleFeedback(
    get(USAGE_EXPORT_PATH, basic(PASSWORD)),
    { FEEDBACK_PASSWORD: PASSWORD },
    { usage: store, hits: new Map() }
  )
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("cache-control"), "no-store")
  const body = (await response.json()) as {
    stage: string
    days: number
    rows: { id: number; fields: unknown }[]
  }
  assert.equal(body.stage, "production")
  assert.equal(body.days, 30)
  assert.equal(body.rows.length, 1)
  assert.equal(body.rows[0]?.id, 1)
  assert.deepEqual(body.rows[0]?.fields, { width: "360" })
})

test("a bad stage or days is refused", async () => {
  const store = memoryUsage()
  const env = { FEEDBACK_PASSWORD: PASSWORD }
  const options = { usage: store, hits: new Map<string, number[]>() }
  for (const path of [
    `${USAGE_EXPORT_PATH}?stage=prod`,
    `${USAGE_EXPORT_PATH}?days=0`,
    `${USAGE_EXPORT_PATH}?days=181`,
    `${USAGE_EXPORT_PATH}?days=3.5`,
    `${USAGE_EXPORT_PATH}?days=ten`,
  ]) {
    const response = await handleFeedback(get(path, basic(PASSWORD)), env, options)
    assert.equal(response.status, 400, path)
    const body = (await response.json()) as { error: string }
    assert.ok(body.error === "stage" || body.error === "days", path)
  }
  const preview = await handleFeedback(
    get(`${USAGE_EXPORT_PATH}?stage=preview&days=7`, basic(PASSWORD)),
    env,
    options
  )
  assert.equal(preview.status, 200)
  const body = (await preview.json()) as { stage: string; days: number }
  assert.equal(body.stage, "preview")
  assert.equal(body.days, 7)
})

test("a missing usage table is a 503 in JSON, not a stack", async () => {
  const store = {
    add: async () => undefined,
    sweep: async () => undefined,
    read: async () => {
      throw new Error("D1_ERROR: no such table: usage_events")
    },
    visits: async () => 0,
  }
  const response = await handleFeedback(
    get(USAGE_EXPORT_PATH, basic(PASSWORD)),
    { FEEDBACK_PASSWORD: PASSWORD },
    { usage: store, hits: new Map() }
  )
  assert.equal(response.status, 503)
  const text = await response.text()
  assert.equal(text.includes("D1_ERROR"), false)
  assert.equal(text.includes("stack"), false)
  assert.deepEqual(JSON.parse(text), { error: "usage table missing" })
})
