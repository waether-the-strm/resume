import assert from "node:assert/strict"
import { test } from "node:test"
import {
  clickEvent,
  feedbackSubmitted,
  feedbackUnlocked,
  modalDismissed,
  scrollMilestone,
  sessionStart,
  variantSwitched,
  type PageContext,
} from "../scripts/testing/events.ts"
import { parseEvent, readStored } from "@strm/feedback"
import { feedbackConfig } from "../testing/config.ts"
import { allow, handleTelemetry, type TelemetryDb } from "./telemetry.ts"

const context: PageContext = {
  sessionId: "session-1",
  testerName: "Ada",
  feedbackLang: "pl",
  copy: "b",
  pageLang: "en",
  viewport: { w: 390, h: 664 },
  theme: "dark",
  reducedMotion: false,
}

function post(body: unknown, ip = "203.0.113.8"): Request {
  return new Request("https://strm.dev/api/telemetry", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": ip },
    body: JSON.stringify(body),
  })
}

test("the client events are the events the worker accepts", () => {
  const events = [
    sessionStart(context, "design"),
    modalDismissed(context.sessionId, 1200.4),
    variantSwitched(context.sessionId, "", "a"),
    scrollMilestone(context.sessionId, "card", 40),
    clickEvent(context.sessionId, "skip_to_card_clicked"),
    clickEvent(context.sessionId, "cta_clicked"),
    feedbackUnlocked(context.sessionId, 12000),
    feedbackSubmitted(context, "design", "submission-1", {
      scores: { clarity: 5, level: 3, conviction: 4 },
      favorite: "one",
      favoriteReasons: [],
      friction: "  Calm.  ",
      signature: "Ada",
    }),
  ]
  for (const event of events) {
    const parsed = parseEvent(event, feedbackConfig)
    assert.ok(parsed, event.type)
    // The session start and the note are v2; the other events are still v1.
    const v2 = event.type === "session_start" || event.type === "feedback_submitted"
    assert.equal(parsed?.version, v2 ? 2 : 1)
    assert.equal(parsed?.event.type, event.type)
  }
  const note = parseEvent(events[7], feedbackConfig)
  assert.equal(
    note?.event.type === "feedback_submitted" && note.version === 2 ? note.event.friction : "",
    "Calm."
  )
  assert.equal(
    note?.event.type === "feedback_submitted" && note.version === 2 ? note.event.variantRated : "",
    "b"
  )
})

test("a missing binding logs the event and answers 200", async () => {
  const lines: string[] = []
  const response = await handleTelemetry(
    post(sessionStart(context, "")),
    {},
    {
      log: (line) => lines.push(line),
      hits: new Map(),
    }
  )
  assert.equal(response.status, 200)
  const logged = JSON.parse(lines[0] ?? "{}") as { telemetry?: { type?: string } }
  assert.equal(logged.telemetry?.type, "session_start")
})

test("a bound database receives the validated event", async () => {
  const bound: { sql: string; values: unknown[] }[] = []
  const db: TelemetryDb = {
    prepare(sql) {
      return {
        bind(...values) {
          bound.push({ sql, values })
          return {
            async run() {
              return { success: true }
            },
          }
        },
      }
    },
  }
  const response = await handleTelemetry(
    post(scrollMilestone("session-1", "work", 80)),
    { TELEMETRY_DB: db },
    {
      hits: new Map(),
    }
  )
  assert.equal(response.status, 200)
  assert.match(bound[0]?.sql ?? "", /INSERT INTO events/)
  assert.deepEqual(bound[0]?.values.slice(0, 2), ["scroll_milestone", "session-1"])
})

test("a v2 note is stored as sent, and reads back as v2", async () => {
  const bound: unknown[][] = []
  const db: TelemetryDb = {
    prepare() {
      return {
        bind(...values) {
          bound.push(values)
          return { run: async () => ({ success: true }) }
        },
      }
    },
  }
  const note = feedbackSubmitted(context, "founder", "submission-2", {
    scores: { clarity: 4, level: 2, conviction: 3 },
    favorite: "a",
    favoriteReasons: ["concrete", "senior"],
    friction: "The second screen lost me.",
    signature: "Ada",
  })
  const response = await handleTelemetry(post(note), { TELEMETRY_DB: db }, { hits: new Map() })
  assert.equal(response.status, 200)
  assert.deepEqual(bound[0]?.slice(0, 2), ["feedback_submitted", "session-1"])
  const stored = readStored(String(bound[0]?.[2]), feedbackConfig)
  assert.equal(stored?.version, 2)
  assert.deepEqual(stored?.event, note)
})

test("the worker still accepts a v1 note, as the rows already stored", async () => {
  const v1 = {
    type: "feedback_submitted",
    sessionId: "session-1",
    testerName: "Ada",
    feedbackLang: "en",
    copy: "b",
    pageLang: "en",
    viewport: { w: 390, h: 664 },
    theme: "dark",
    reducedMotion: false,
    scores: { visuals: 4, clarity: 5, tone: 3 },
    favorite: "one",
    comment: "Calm.",
    signature: "Ada",
  }
  const response = await handleTelemetry(post(v1), {}, { hits: new Map(), log: () => {} })
  assert.equal(response.status, 200)
})

test("invalid payloads are refused and not logged", async () => {
  const lines: string[] = []
  const options = { log: (line: string) => lines.push(line), hits: new Map() }
  assert.equal((await handleTelemetry(post({ type: "session_start" }), {}, options)).status, 400)
  assert.equal((await handleTelemetry(post("nope"), {}, options)).status, 400)
  const huge = await handleTelemetry(
    new Request("https://strm.dev/api/telemetry", { method: "POST", body: "x".repeat(9000) }),
    {},
    options
  )
  assert.equal(huge.status, 400)
  assert.equal(
    (await handleTelemetry(new Request("https://strm.dev/api/telemetry"), {}, options)).status,
    405
  )
  assert.deepEqual(lines, [])
})

test("the same session is rate-limited", async () => {
  const hits = new Map<string, number[]>()
  const options = { hits, sessionLimit: 1, ipLimit: 10, now: () => 1_000 }
  const first = await handleTelemetry(post(clickEvent("session-1", "cta_clicked")), {}, options)
  const second = await handleTelemetry(post(clickEvent("session-1", "cta_clicked")), {}, options)
  assert.equal(first.status, 200)
  assert.equal(second.status, 429)
})

test("a store failure answers 500 and keeps the event in the log", async () => {
  const lines: string[] = []
  const db: TelemetryDb = {
    prepare() {
      return {
        bind() {
          return {
            async run() {
              throw new Error("down")
            },
          }
        },
      }
    },
  }
  const response = await handleTelemetry(
    post(modalDismissed("session-1", 10)),
    { TELEMETRY_DB: db },
    {
      log: (line) => lines.push(line),
      hits: new Map(),
    }
  )
  assert.equal(response.status, 500)
  const logged = JSON.parse(lines[0] ?? "{}") as { error?: string; telemetry?: { type?: string } }
  assert.equal(logged.error, "store_failed")
  assert.equal(logged.telemetry?.type, "modal_dismissed")
})

test("a post from another origin or a declared oversize body is refused before it is read", async () => {
  const lines: string[] = []
  const options = { log: (line: string) => lines.push(line), hits: new Map() }
  const body = JSON.stringify(clickEvent("session-1", "cta_clicked"))
  const foreign = new Request("https://strm.dev/api/telemetry", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://evil.example" },
    body,
  })
  assert.equal((await handleTelemetry(foreign, {}, options)).status, 403)
  const same = new Request("https://strm.dev/api/telemetry", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://strm.dev" },
    body,
  })
  assert.equal((await handleTelemetry(same, {}, options)).status, 200)
  const declared = new Request("https://strm.dev/api/telemetry", {
    method: "POST",
    headers: { "content-length": "9000" },
    body,
  })
  assert.equal((await handleTelemetry(declared, {}, options)).status, 413)
})

test("expired rate-limit keys are swept once the map is large", () => {
  const hits = new Map<string, number[]>()
  for (let i = 0; i < 5_001; i++) hits.set(`session:${i}`, [0])
  assert.equal(allow(hits, "session:new", 10, 120_000, 60_000), true)
  assert.equal(hits.size, 1)
})

test("the rate-limiting binding decides for an address when it is bound", async () => {
  const keys: string[] = []
  let allowNext = true
  const limiter = {
    async limit({ key }: { key: string }) {
      keys.push(key)
      return { success: allowNext }
    },
  }
  const options = { hits: new Map(), ipLimit: 0 }
  const first = await handleTelemetry(
    post(clickEvent("session-1", "cta_clicked")),
    { TELEMETRY_LIMIT: limiter },
    options
  )
  assert.equal(first.status, 200)
  allowNext = false
  const second = await handleTelemetry(
    post(clickEvent("session-2", "cta_clicked")),
    { TELEMETRY_LIMIT: limiter },
    options
  )
  assert.equal(second.status, 429)
  assert.deepEqual(keys, ["ip:203.0.113.8", "ip:203.0.113.8"])
})

// #330: the environment of a session, only for a tester who shares it.
function recordingDb(): { db: TelemetryDb; bound: { sql: string; values: unknown[] }[] } {
  const bound: { sql: string; values: unknown[] }[] = []
  const db: TelemetryDb = {
    prepare(sql) {
      return {
        bind(...values) {
          bound.push({ sql, values })
          return {
            async run() {
              return { success: true }
            },
          }
        },
      }
    },
  }
  return { db, bound }
}

const place = { country: "PL", region: "Lesser Poland", city: "Kraków", asOrganization: "UPC" }
const device = {
  screen: { w: 390, h: 844 },
  dpr: 3,
  pointer: "coarse",
  platform: "",
  platformVersion: "",
  model: "",
  browsers: "",
}

test("a shared session start carries the device and the place; the client cannot write the place", async () => {
  const { db, bound } = recordingDb()
  const start = {
    ...sessionStart(context, "design"),
    pagePath: "/t/",
    shareEnvironment: true,
    device,
    environment: { city: "Forged", deviceType: "desktop" },
  }
  const response = await handleTelemetry(
    post(start),
    { TELEMETRY_DB: db },
    { hits: new Map(), place }
  )
  assert.equal(response.status, 200)
  const stored = JSON.parse(String(bound[0]?.values[2]))
  assert.equal(stored.pagePath, "/t/")
  assert.equal(stored.device.pointer, "coarse")
  assert.equal(stored.environment.city, "Kraków")
  assert.equal(stored.environment.network, "UPC")
  assert.equal(stored.environment.host, "strm.dev")
  // The stored row reads back with its environment.
  const read = readStored(String(bound[0]?.values[2]), feedbackConfig)
  assert.equal(read?.event.type === "session_start" && "environment" in read.event, true)
})

test("a tester who does not share sends no device and gets no place", async () => {
  const { db, bound } = recordingDb()
  const start = {
    ...sessionStart(context, "design"),
    shareEnvironment: false,
    device,
    environment: { city: "Forged", deviceType: "desktop" },
  }
  await handleTelemetry(post(start), { TELEMETRY_DB: db }, { hits: new Map(), place })
  const stored = JSON.parse(String(bound[0]?.values[2]))
  assert.equal(stored.shareEnvironment, false)
  assert.equal(stored.device, undefined)
  assert.equal(stored.environment, undefined)
})

test("turning it off later removes the device and the place from the session's start", async () => {
  const { db, bound } = recordingDb()
  const withdrawn = { schemaVersion: 2, type: "environment_withdrawn", sessionId: "session-1" }
  const response = await handleTelemetry(post(withdrawn), { TELEMETRY_DB: db }, { hits: new Map() })
  assert.equal(response.status, 200)
  assert.match(bound[0]?.sql ?? "", /UPDATE events SET payload = json_set\(json_remove/)
  assert.deepEqual(bound[0]?.values, ["session-1"])
  assert.match(bound[1]?.sql ?? "", /INSERT INTO events/)
})
