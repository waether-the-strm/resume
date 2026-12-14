import assert from "node:assert/strict"
import { test } from "node:test"
import type { FeedbackSubmittedV2 } from "@strm/feedback"
import { sessionStart, type PageContext } from "../scripts/testing/events.ts"
import worker from "../../worker/index.ts"
import { DAILY_MAIL_CAP, enqueueFeedbackMail, type MailPost } from "./feedback-mail.ts"
import { handleTelemetry, type TelemetryEnv } from "./telemetry.ts"

const context: PageContext = {
  sessionId: "session-ada",
  testerName: "Ada",
  feedbackLang: "pl",
  copy: "b",
  pageLang: "en",
  viewport: { w: 390, h: 664 },
  theme: "dark",
  reducedMotion: false,
}

const mailEnv: TelemetryEnv = {
  RESEND_API_KEY: "test-key",
  ADMIN_EMAIL: "jan@strm.dev",
  FEEDBACK_FROM: "hi+feedback@strm.dev",
}

function requestFor(body: unknown, url = "https://strm.dev/api/telemetry"): Request {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.8" },
    body: JSON.stringify(body),
  })
}

/** A v1 note, the shape the mail tests were written against. The client builder is v2 now. */
function note(overrides: Partial<PageContext> = {}, comment = "Calm and clear.") {
  const page = { ...context, ...overrides }
  return {
    type: "feedback_submitted" as const,
    sessionId: page.sessionId,
    testerName: page.testerName,
    feedbackLang: page.feedbackLang,
    copy: page.copy,
    pageLang: page.pageLang,
    viewport: page.viewport,
    theme: page.theme,
    reducedMotion: page.reducedMotion,
    scores: { visuals: 4, clarity: 5, tone: 3 },
    favorite: "a" as const,
    comment,
    signature: "Ada",
  }
}

interface MailState {
  sessions: Set<string>
  sentToday: number
  claims: unknown[][]
  fail?: "unique" | "down"
}

function mailDb(state: MailState) {
  return {
    prepare(sql: string) {
      return {
        async all() {
          return { results: [] }
        },
        bind(...values: unknown[]) {
          return {
            async run() {
              if (sql.includes("INSERT INTO events")) return { meta: { changes: 1 } }
              if (!sql.includes("INSERT INTO feedback_mail")) throw new Error(sql)
              state.claims.push(values)
              if (state.fail === "unique") throw new Error("UNIQUE constraint failed")
              if (state.fail === "down") throw new Error("no such table")
              const sessionId = String(values[0])
              const cap = Number(values[1])
              if (state.sessions.has(sessionId) || state.sentToday >= cap) {
                return { meta: { changes: 0 } }
              }
              state.sessions.add(sessionId)
              state.sentToday += 1
              return { meta: { changes: 1 } }
            },
          }
        },
      }
    },
  }
}

function sentBodies(
  calls: { init: RequestInit }[]
): { from: string; to: string[]; subject: string; text: string }[] {
  return calls.map((call) => {
    const body = JSON.parse(String(call.init.body)) as {
      from: string
      to: string[]
      subject: string
      text: string
      html?: string
      cc?: string
      bcc?: string
    }
    assert.equal(body.html, undefined)
    assert.equal(body.cc, undefined)
    assert.equal(body.bcc, undefined)
    assert.deepEqual(Object.keys(body).sort(), ["from", "subject", "text", "to"])
    return body
  })
}

test("a stored note is mailed once, and nothing else is", async () => {
  const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
  const calls: { url: string; init: RequestInit }[] = []
  const lines: string[] = []
  const post: MailPost = async (url, init) => {
    calls.push({ url, init })
    const headers = new Headers(init.headers)
    assert.equal(headers.get("authorization"), "Bearer test-key")
    return new Response(null, { status: 200 })
  }
  const pending: Promise<unknown>[] = []
  const options = {
    hits: new Map<string, number[]>(),
    log: (line: string) => lines.push(line),
    post,
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  }
  const env = { ...mailEnv, TELEMETRY_DB: mailDb(state) }
  const other = await handleTelemetry(requestFor(sessionStart(context, "")), env, options)
  const stored = await handleTelemetry(requestFor(note()), env, options)
  await Promise.all(pending)
  assert.equal(other.status, 200)
  assert.equal(stored.status, 200)
  assert.equal(calls.length, 1)
  assert.equal(calls[0]?.url, "https://api.resend.com/emails")
  assert.deepEqual(state.claims[0]?.[1], DAILY_MAIL_CAP)
  const [body] = sentBodies(calls)
  assert.equal(body?.from, "hi+feedback@strm.dev")
  assert.deepEqual(body?.to, ["jan@strm.dev"])
  assert.equal(body?.subject, "[strm.dev feedback] Nowa opinia od Ada (wariant: A)")
  assert.match(body?.text ?? "", /Visuals: 4\nClarity: 5\nTone: 3\nFavourite: A/)
  assert.match(body?.text ?? "", /Calm and clear\./)
  assert.match(
    body?.text ?? "",
    /Feedback language: pl\nPage language: en\nDevice: Phone\nTheme: dark/
  )
  assert.match(body?.text ?? "", /https:\/\/strm\.dev\/_feedback-review$/)
  assert.doesNotMatch(body?.text ?? "", /resend|api\./)
  assert.deepEqual(lines, [])
})

test("the same session is not mailed twice, and the day has a cap", async () => {
  const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
  const calls: RequestInit[] = []
  const post: MailPost = async (_url, init) => {
    calls.push(init)
    return new Response(null, { status: 200 })
  }
  const pending: Promise<unknown>[] = []
  const env = { ...mailEnv, TELEMETRY_DB: mailDb(state) }
  const options = {
    hits: new Map<string, number[]>(),
    log: () => undefined,
    post,
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  }
  await handleTelemetry(requestFor(note()), env, options)
  await handleTelemetry(requestFor(note({ sessionId: "session-ada" }, "Again.")), env, options)
  state.sentToday = DAILY_MAIL_CAP
  await handleTelemetry(
    requestFor(note({ sessionId: "session-bea", testerName: "Bea" })),
    env,
    options
  )
  await Promise.all(pending)
  assert.equal(calls.length, 1)
  assert.equal(state.claims.length, 3)
})

test("a failing send still answers 200", async () => {
  const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
  const lines: string[] = []
  const post: MailPost = async () => new Response("no", { status: 502 })
  const pending: Promise<unknown>[] = []
  const response = await handleTelemetry(
    requestFor(note()),
    { ...mailEnv, TELEMETRY_DB: mailDb(state) },
    {
      hits: new Map(),
      log: (line) => lines.push(line),
      post,
      waitUntil: (promise) => pending.push(promise),
    }
  )
  assert.equal(response.status, 200)
  await Promise.all(pending)
  assert.deepEqual(lines, [JSON.stringify({ mail: "failed", sessionId: "session-ada" })])

  const thrown: string[] = []
  const again = await handleTelemetry(
    requestFor(note({ sessionId: "session-cy", testerName: "Cy" })),
    { ...mailEnv, TELEMETRY_DB: mailDb({ sessions: new Set(), sentToday: 0, claims: [] }) },
    {
      hits: new Map(),
      log: (line) => thrown.push(line),
      post: async () => {
        throw new Error("Bearer test-key leaked")
      },
      waitUntil: (promise) => pending.push(promise),
    }
  )
  assert.equal(again.status, 200)
  await Promise.all(pending)
  assert.equal(
    thrown.some((line) => line.includes("test-key")),
    false
  )
  assert.match(thrown.join("\n"), /"mail":"failed"/)
})

test("the response does not wait for the mail", async () => {
  const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  let started = false
  const post: MailPost = async () => {
    started = true
    await gate
    return new Response(null, { status: 200 })
  }
  const pending: Promise<unknown>[] = []
  try {
    const response = await Promise.race([
      handleTelemetry(
        requestFor(note()),
        { ...mailEnv, TELEMETRY_DB: mailDb(state) },
        {
          hits: new Map(),
          post,
          waitUntil: (promise) => pending.push(promise),
        }
      ),
      new Promise<Response>((_resolve, reject) => {
        setTimeout(() => reject(new Error("mail blocked the response")), 1000)
      }),
    ])
    assert.equal(response.status, 200)
    assert.equal(pending.length, 1)
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(started, true)
  } finally {
    release()
    await Promise.allSettled(pending)
  }
})

test("an empty name keeps Jan's Polish and adds none, and a wide viewport is a desktop", async () => {
  const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
  const calls: RequestInit[] = []
  const post: MailPost = async (_url, init) => {
    calls.push(init)
    return new Response(null, { status: 200 })
  }
  const pending: Promise<unknown>[] = []
  const env = { ...mailEnv, TELEMETRY_DB: mailDb(state) }
  const options = {
    hits: new Map<string, number[]>(),
    post,
    waitUntil: (promise: Promise<unknown>) => pending.push(promise),
  }
  await handleTelemetry(
    requestFor(
      note({ testerName: "", viewport: { w: 1280, h: 800 } }, ""),
      "https://pr-1-strm-dev.mirecki-janek.workers.dev/api/telemetry"
    ),
    env,
    options
  )
  await Promise.all(pending)
  const [body] = sentBodies(calls.map((init) => ({ init })))
  assert.equal(body?.subject, "[strm.dev feedback] Nowa opinia (wariant: A)")
  assert.match(body?.text ?? "", /No comment\./)
  assert.match(body?.text ?? "", /Device: Desktop/)
  assert.match(
    body?.text ?? "",
    /https:\/\/pr-1-strm-dev\.mirecki-janek\.workers\.dev\/_feedback-review$/
  )
})

test("mail is skipped when the secret or the single recipient is missing", async () => {
  const lines: string[] = []
  let posted = 0
  const post: MailPost = async () => {
    posted += 1
    return new Response(null, { status: 200 })
  }
  const state = (): MailState => ({ sessions: new Set(), sentToday: 0, claims: [] })
  const options = {
    hits: new Map<string, number[]>(),
    log: (line: string) => lines.push(line),
    post,
    waitUntil: () => assert.fail("unconfigured mail must not be scheduled"),
  }
  const missing = await handleTelemetry(
    requestFor(note()),
    { TELEMETRY_DB: mailDb(state()) },
    options
  )
  const many = await handleTelemetry(
    requestFor(note({ sessionId: "session-bea" })),
    { ...mailEnv, ADMIN_EMAIL: "jan@strm.dev, other@example.com", TELEMETRY_DB: mailDb(state()) },
    options
  )
  assert.equal(missing.status, 200)
  assert.equal(many.status, 200)
  assert.equal(posted, 0)
  assert.equal(lines.length, 2)
  assert.match(lines[0] ?? "", /unconfigured/)
})

test("a v2 note is mailed with its three scores and its written note", async () => {
  const v2: FeedbackSubmittedV2 = {
    schemaVersion: 2,
    type: "feedback_submitted",
    sessionId: "session-v2ok",
    submissionId: "submit-v2ok",
    testerName: "Ada",
    feedbackLang: "en",
    pageLang: "pl",
    viewport: { w: 390, h: 700 },
    theme: "light",
    reducedMotion: false,
    variantRated: "a",
    persona: "hiring",
    personaNote: "",
    scores: { clarity: 4, level: 5, conviction: 2 },
    favorite: "one",
    favoriteReasons: [],
    friction: "The card arrived late.",
    signature: "Ada",
  }
  const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
  const calls: RequestInit[] = []
  const task = enqueueFeedbackMail(v2, requestFor(v2), mailEnv, mailDb(state), {
    log: () => undefined,
    post: async (_url, init) => {
      calls.push(init)
      return new Response(null, { status: 200 })
    },
  })
  assert.ok(task)
  await task
  const [body] = sentBodies(calls.map((init) => ({ init })))
  assert.equal(body?.subject, "[strm.dev feedback] Nowa opinia od Ada (wariant: Only viewed one)")
  assert.match(body?.text ?? "", /Clarity: 4\nLevel: 5\nConviction: 2\nFavourite: Only viewed one/)
  assert.match(body?.text ?? "", /The card arrived late\./)
  assert.match(
    body?.text ?? "",
    /Variant rated: A\nPersona: Hiring \/ leading a team\nDevice: Phone\nTheme: light/
  )
})

test("persona other is mailed with the phrase, and as the label alone when it is empty", async () => {
  const base: FeedbackSubmittedV2 = {
    schemaVersion: 2,
    type: "feedback_submitted",
    sessionId: "session-other",
    submissionId: "submit-other",
    testerName: "Ada",
    feedbackLang: "en",
    pageLang: "en",
    viewport: { w: 1280, h: 800 },
    theme: "light",
    reducedMotion: false,
    variantRated: "",
    persona: "other",
    personaNote: "product analyst",
    scores: { clarity: 3, level: 3, conviction: 3 },
    favorite: "one",
    favoriteReasons: [],
    friction: "A sentence.",
    signature: "Ada",
  }
  const send = async (personaNote: string) => {
    const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
    const calls: RequestInit[] = []
    const event = { ...base, personaNote }
    const task = enqueueFeedbackMail(event, requestFor(event), mailEnv, mailDb(state), {
      log: () => undefined,
      post: async (_url, init) => {
        calls.push(init)
        return new Response(null, { status: 200 })
      },
    })
    assert.ok(task)
    await task
    const [body] = sentBodies(calls.map((init) => ({ init })))
    return body?.text ?? ""
  }
  assert.match(await send("product analyst"), /Persona: Something else: product analyst/)
  const empty = await send("  ")
  assert.match(empty, /Persona: Something else\n/)
  assert.doesNotMatch(empty, /Something else:/)
})

test("the worker entry keeps the mail on waitUntil", async () => {
  const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
  const calls: { url: string; init: RequestInit }[] = []
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const original = globalThis.fetch
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} })
    await gate
    return new Response(null, { status: 200 })
  }) as typeof fetch
  const pending: Promise<unknown>[] = []
  try {
    const response = await Promise.race([
      worker.fetch(
        requestFor(note()),
        {
          ...mailEnv,
          TELEMETRY_DB: mailDb(state),
          ASSETS: {
            async fetch() {
              return new Response(null, { status: 404 })
            },
          },
        },
        {
          waitUntil(promise) {
            pending.push(promise)
          },
        }
      ),
      new Promise<Response>((_resolve, reject) => {
        setTimeout(() => reject(new Error("mail blocked the response")), 1000)
      }),
    ])
    assert.equal(response.status, 200)
    assert.equal(pending.length, 1)
    await new Promise((resolve) => setTimeout(resolve, 0))
    assert.equal(calls.length, 1)
    assert.equal(calls[0]?.url, "https://api.resend.com/emails")
  } finally {
    release()
    await Promise.allSettled(pending)
    globalThis.fetch = original
  }
})
