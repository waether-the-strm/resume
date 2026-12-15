import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { FeedbackSubmitted, FeedbackSubmittedV2 } from "@strm/feedback"
import { sessionStart, type PageContext } from "../scripts/testing/events.ts"
import worker from "../../worker/index.ts"
import { DAILY_MAIL_CAP, enqueueFeedbackMail, reviewLink, type MailPost } from "./feedback-mail.ts"
import { MAIL_COLORS } from "./feedback-mail-html.ts"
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

/** A note from the first form (v1). Stored notes of both versions are mailed. */
function note(
  overrides: Partial<PageContext> = {},
  comment = "Calm and clear."
): FeedbackSubmitted {
  return {
    type: "feedback_submitted",
    ...context,
    ...overrides,
    scores: { visuals: 4, clarity: 5, tone: 3 },
    favorite: "a",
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
): { from: string; to: string[]; subject: string; text: string; html: string }[] {
  return calls.map((call) => {
    const body = JSON.parse(String(call.init.body)) as {
      from: string
      to: string[]
      subject: string
      text: string
      html: string
      cc?: string
      bcc?: string
    }
    assert.equal(body.cc, undefined)
    assert.equal(body.bcc, undefined)
    assert.deepEqual(Object.keys(body).sort(), ["from", "html", "subject", "text", "to"])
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

const v2Note: FeedbackSubmittedV2 = {
  schemaVersion: 2,
  type: "feedback_submitted",
  sessionId: "session-html",
  submissionId: "sub-html-0001",
  testerName: "Ada",
  feedbackLang: "en",
  pageLang: "pl",
  viewport: { w: 390, h: 700 },
  theme: "light",
  reducedMotion: false,
  variantRated: "b",
  persona: "other",
  personaNote: "product analyst",
  scores: { clarity: 4, level: 5, conviction: 2 },
  favorite: "a",
  favoriteReasons: ["clear"],
  friction: "The card arrived late.\nSecond line.",
  signature: "Ada",
}

async function sendOne(event: FeedbackSubmittedV2, url = "https://strm.dev/api/telemetry") {
  const calls: RequestInit[] = []
  const task = enqueueFeedbackMail(
    event,
    requestFor(event, url),
    mailEnv,
    mailDb({ sessions: new Set(), sentToday: 0, claims: [] }),
    {
      log: () => undefined,
      post: async (_url, init) => {
        calls.push(init)
        return new Response(null, { status: 200 })
      },
    }
  )
  assert.ok(task)
  await task
  const [body] = sentBodies(calls.map((init) => ({ init })))
  assert.ok(body)
  return body
}

test("a v2 mail links to the note itself, in the text and on the button", async () => {
  const body = await sendOne(v2Note)
  const url = "https://strm.dev/_feedback-review?note=sub-html-0001#note-sub-html-0001"
  assert.equal(reviewLink(requestFor(v2Note), "sub-html-0001"), url)
  assert.ok(body.text.endsWith(url))
  assert.ok(body.html.includes(`href="${url}"`))
  assert.match(body.html, />Open the note</)
})

test("the HTML part carries the note: tester, persona, variant, scores, favourite, friction", async () => {
  const { html, text } = await sendOne(v2Note)
  assert.match(html, />Ada</)
  assert.match(html, /Something else: product analyst/)
  assert.match(html, /Rated variant B/)
  for (const [name, value] of [
    ["Clarity", 4],
    ["Level", 5],
    ["Conviction", 2],
  ] as const) {
    assert.match(html, new RegExp(`>${name}</td>`))
    assert.match(html, new RegExp(`>${value}/5<`))
  }
  assert.match(html, /Favourite/)
  assert.match(html, /A: [^<]+/)
  assert.match(html, /The card arrived late\.<br>Second line\./)
  // The plain text part is still the full note.
  assert.match(text, /Persona: Something else: product analyst/)
  assert.match(text, /Reasons: /)
})

test("the HTML part escapes every tester-written string", async () => {
  const hostile = `<script>alert("x")</script> & 'q'`
  const { html } = await sendOne({
    ...v2Note,
    testerName: hostile,
    personaNote: hostile,
    friction: hostile,
  })
  assert.doesNotMatch(html, /<script/i)
  assert.ok(html.includes("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;q&#39;"))
  assert.doesNotMatch(html, /alert\("x"\)/)
})

test("the HTML part is self-contained: literal colours, no custom properties, images or links but one", async () => {
  const { html } = await sendOne(v2Note)
  assert.doesNotMatch(html, /var\(|--[a-z]|<img|<link|<script|<style|url\(|@import|@font-face/i)
  assert.equal((html.match(/<a /g) ?? []).length, 1)
  assert.doesNotMatch(html, /prefers-color-scheme/)
})

test("a sparse note still renders: no persona, no reasons, no comment", async () => {
  const { html, text } = await sendOne({
    ...v2Note,
    testerName: "",
    persona: "hiring",
    personaNote: "",
    favoriteReasons: [],
    friction: "",
  })
  assert.match(html, />Anonymous</)
  assert.match(html, /No comment\./)
  assert.match(text, /No comment\./)
  assert.doesNotMatch(text, /Reasons:/)
})

test("a v1 note links to the review and says so", async () => {
  const state: MailState = { sessions: new Set(), sentToday: 0, claims: [] }
  const calls: RequestInit[] = []
  const event = note()
  const task = enqueueFeedbackMail(event, requestFor(event), mailEnv, mailDb(state), {
    log: () => undefined,
    post: async (_url, init) => {
      calls.push(init)
      return new Response(null, { status: 200 })
    },
  })
  await task
  const [body] = sentBodies(calls.map((init) => ({ init })))
  assert.match(body?.html ?? "", /href="https:\/\/strm\.dev\/_feedback-review"/)
  assert.match(body?.html ?? "", />Open the review</)
  assert.match(body?.html ?? "", /Visuals/)
})

test("the mail palette is the strm-ui light theme, resolved", () => {
  const css = readFileSync(
    new URL("../../../../packages/strm-ui/src/tokens/primitives.css", import.meta.url),
    "utf8"
  )
  const primitive = (name: string) => new RegExp(`--p-${name}:\\s*(#[0-9a-f]{6})`).exec(css)?.[1]
  assert.equal(MAIL_COLORS.paper, primitive("paper-100"))
  assert.equal(MAIL_COLORS.card, primitive("white"))
  assert.equal(MAIL_COLORS.ink, primitive("coal-900"))
  assert.equal(MAIL_COLORS.mute, primitive("stone-600"))
  assert.equal(MAIL_COLORS.line, primitive("paper-300"))
  assert.equal(MAIL_COLORS.accent, primitive("red-600"))
  assert.equal(MAIL_COLORS.onAccent, primitive("white"))
})
