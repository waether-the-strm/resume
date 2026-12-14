import assert from "node:assert/strict"
import { test } from "node:test"
import { buildReport, type FeedbackDb, type Row } from "./feedback-data.ts"
import { handleFeedback, type FeedbackEnv } from "./feedback.ts"
import { renderPage } from "./feedback-page.ts"

const PASSWORD = "correct horse"
const basic = (password: string, user = "jan"): string => `Basic ${btoa(`${user}:${password}`)}`

function row(id: number, at: string, event: string, session: string, payload: object): Row {
  return {
    id,
    received_at: at,
    event,
    session_id: session,
    payload: JSON.stringify({ type: event, sessionId: session, ...payload }),
  }
}

const context = {
  testerName: "Ada",
  feedbackLang: "pl",
  copy: "b",
  pageLang: "en",
  viewport: { w: 390, h: 664 },
  theme: "dark",
  reducedMotion: true,
}

const ROWS: Row[] = [
  row(1, "2026-12-11 08:00:00", "session_start", "session-ada", context),
  row(2, "2026-12-11 08:00:20", "modal_dismissed", "session-ada", { openMs: 900 }),
  row(3, "2026-12-11 08:01:00", "variant_switched", "session-ada", { from: "", to: "a" }),
  row(4, "2026-12-11 08:01:30", "scroll_milestone", "session-ada", {
    milestone: "words",
    depth: 20,
  }),
  row(5, "2026-12-11 08:02:30", "scroll_milestone", "session-ada", {
    milestone: "work",
    depth: 71,
  }),
  row(6, "2026-12-11 08:03:00", "scroll_milestone", "session-ada", {
    milestone: "card",
    depth: 55,
  }),
  row(7, "2026-12-11 08:04:05", "feedback_submitted", "session-ada", {
    ...context,
    scores: { visuals: 4, clarity: 5, tone: 3 },
    favorite: "a",
    comment: "<script>alert(1)</script> Calm & clear.",
    signature: "Ada <b>L.</b>",
  }),
  row(8, "2026-12-11 09:00:00", "session_start", "session-bo", {
    ...context,
    testerName: "Bo",
    viewport: { w: 1280, h: 800 },
  }),
  row(9, "2026-12-11 09:00:40", "scroll_milestone", "session-bo", {
    milestone: "structure",
    depth: 33,
  }),
  row(10, "2026-12-11 10:00:00", "session_start", "session-cy", {
    ...context,
    testerName: "Cy",
    viewport: { w: 1280, h: 800 },
  }),
  row(11, "2026-12-11 10:05:00", "feedback_submitted", "session-cy", {
    ...context,
    testerName: "Cy",
    viewport: { w: 1280, h: 800 },
    copy: "",
    scores: { visuals: 2, clarity: 3, tone: 4 },
    favorite: "",
    comment: "Fine.",
    signature: "Cy",
  }),
]

/** A fake D1 that serves the rows and records what it is asked to delete. */
function fakeDb(rows: Row[] = ROWS): FeedbackDb & { deleted: string[] } {
  const deleted: string[] = []
  return {
    deleted,
    prepare(sql: string) {
      return {
        async all<T>() {
          return { results: rows as unknown as T[] }
        },
        bind(...values: unknown[]) {
          return {
            async run() {
              if (!/^DELETE FROM events WHERE session_id = \?$/.test(sql)) throw new Error(sql)
              const id = String(values[0])
              deleted.push(id)
              return { meta: { changes: rows.filter((r) => r.session_id === id).length } }
            },
          }
        },
      }
    },
  }
}

function env(extra: Partial<FeedbackEnv> = {}): FeedbackEnv {
  return { FEEDBACK_PASSWORD: PASSWORD, TELEMETRY_DB: fakeDb(), ...extra }
}

function get(path: string, authorization?: string, host = "strm.dev"): Request {
  return new Request(`https://${host}${path}`, {
    headers: authorization ? { authorization } : {},
  })
}

const opts = () => ({ hits: new Map<string, number[]>() })

test("no credentials is 401 with a Basic challenge", async () => {
  const response = await handleFeedback(get("/_feedback-review"), env(), opts())
  assert.equal(response.status, 401)
  assert.equal(response.headers.get("www-authenticate"), 'Basic realm="feedback", charset="UTF-8"')
  assert.equal(await response.text(), "")
})

test("a wrong password is 401, a right one (any user name) is let in", async () => {
  const wrong = await handleFeedback(get("/api/feedback-list", basic("nope")), env(), opts())
  assert.equal(wrong.status, 401)
  const right = await handleFeedback(get("/api/feedback-list", basic(PASSWORD, "")), env(), opts())
  assert.equal(right.status, 200)
  const garbage = await handleFeedback(get("/api/feedback-list", "Basic !!!"), env(), opts())
  assert.equal(garbage.status, 401)
  const bearer = await handleFeedback(
    get("/api/feedback-list", `Bearer ${PASSWORD}`),
    env(),
    opts()
  )
  assert.equal(bearer.status, 401)
})

test("with no secret set nothing gets in, not even an empty password", async () => {
  const bare = env()
  delete bare.FEEDBACK_PASSWORD
  for (const header of [undefined, basic(""), basic(PASSWORD)]) {
    const response = await handleFeedback(get("/_feedback-review", header), bare, opts())
    assert.equal(response.status, 401)
  }
  const empty = await handleFeedback(
    get("/_feedback-review", basic("")),
    env({ FEEDBACK_PASSWORD: "" }),
    opts()
  )
  assert.equal(empty.status, 401)
})

test("the dev bypass needs FEEDBACK_DEV=1 and localhost", async () => {
  const bare = env()
  delete bare.FEEDBACK_PASSWORD
  const local = await handleFeedback(
    get("/api/feedback-list", undefined, "localhost:4321"),
    { ...bare, FEEDBACK_DEV: "1" },
    opts()
  )
  assert.equal(local.status, 200)
  const flagOff = await handleFeedback(
    get("/api/feedback-list", undefined, "localhost"),
    bare,
    opts()
  )
  assert.equal(flagOff.status, 401)
  const remote = await handleFeedback(
    get("/api/feedback-list"),
    { ...bare, FEEDBACK_DEV: "1" },
    opts()
  )
  assert.equal(remote.status, 401)
})

test("credentialed requests are limited per address, a wrong guess included", async () => {
  const options = { hits: new Map<string, number[]>(), limit: 2, now: () => 1 }
  const request = () => get("/api/feedback-list", basic("nope"))
  assert.equal((await handleFeedback(request(), env(), options)).status, 401)
  assert.equal((await handleFeedback(request(), env(), options)).status, 401)
  assert.equal((await handleFeedback(request(), env(), options)).status, 429)
  // Over the limit, even the right password is refused.
  const right = await handleFeedback(get("/api/feedback-list", basic(PASSWORD)), env(), options)
  assert.equal(right.status, 429)
})

test("the rate-limit binding is used when it exists", async () => {
  const keys: string[] = []
  const FEEDBACK_LIMIT = {
    async limit({ key }: { key: string }) {
      keys.push(key)
      return { success: false }
    },
  }
  const response = await handleFeedback(
    get("/api/feedback-list", basic(PASSWORD)),
    env({ FEEDBACK_LIMIT }),
    opts()
  )
  assert.equal(response.status, 429)
  assert.equal(keys.length, 1)
})

test("every answer is private", async () => {
  const answers = [
    await handleFeedback(get("/_feedback-review"), env(), opts()),
    await handleFeedback(get("/_feedback-review", basic(PASSWORD)), env(), opts()),
    await handleFeedback(get("/api/feedback-list", basic(PASSWORD)), env(), opts()),
    await handleFeedback(get("/api/feedback/short", basic(PASSWORD)), env(), opts()),
  ]
  for (const response of answers) {
    assert.equal(response.headers.get("x-robots-tag"), "noindex")
    assert.equal(response.headers.get("cache-control"), "no-store")
    assert.equal(response.headers.get("referrer-policy"), "no-referrer")
  }
})

test("the derived context of a note", () => {
  const report = buildReport(ROWS, new Date("2026-12-11T12:00:00Z"))
  assert.equal(report.notes.length, 2)
  assert.equal(report.summary.sessions, 3)
  // Newest first: Cy's note came after Ada's.
  assert.deepEqual(
    report.notes.map((n) => n.testerName),
    ["Cy", "Ada"]
  )
  const ada = report.notes[1]
  assert.ok(ada)
  assert.equal(ada.context.device, "phone")
  assert.equal(ada.context.secondsToNote, 245)
  assert.deepEqual(ada.context.furthest, { milestone: "work", depth: 71 })
  assert.deepEqual(ada.context.switches, [{ from: "", to: "a" }])
  assert.equal(ada.context.feedbackLang, "pl")
  assert.equal(ada.context.pageLang, "en")
  assert.equal(ada.context.theme, "dark")
  assert.equal(ada.context.reducedMotion, true)
  assert.equal(report.notes[0]?.context.device, "desktop")
  assert.equal(report.notes[0]?.context.furthest, null)
  assert.equal(report.notes[0]?.context.secondsToNote, 300)
})

test("the summary and the sessions that sent no note", () => {
  const report = buildReport(ROWS)
  assert.deepEqual(report.summary.favorites, { "": 1, a: 1, b: 0, c: 0, d: 0, one: 0 })
  assert.deepEqual(report.summary.averages, { visuals: 3, clarity: 4, tone: 3.5 })
  assert.equal(report.silent.length, 1)
  assert.equal(report.silent[0]?.sessionId, "session-bo")
  assert.deepEqual(report.silent[0]?.furthest, { milestone: "structure", depth: 33 })
  assert.equal(report.silent[0]?.device, "desktop")
  const empty = buildReport([])
  assert.equal(empty.summary.averages, null)
})

test("a row with a broken payload is skipped, not fatal", () => {
  const broken: Row = {
    id: 99,
    received_at: "x",
    event: "session_start",
    session_id: "s-broken-1",
    payload: "{",
  }
  assert.equal(buildReport([...ROWS, broken]).summary.sessions, 3)
})

test("the page escapes every tester string", async () => {
  const response = await handleFeedback(get("/_feedback-review", basic(PASSWORD)), env(), opts())
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(!html.includes("<script>alert(1)</script>"))
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt; Calm &amp; clear."))
  assert.ok(!html.includes("<b>L.</b>"))
  assert.ok(html.includes("Ada"))
  assert.ok(html.includes("1 session without a note"))
  // Oslo is UTC+1 in December: 08:04 UTC is 09:04.
  assert.ok(html.includes("09:04"))
  assert.ok(html.includes("/api/feedback-list"))
})

test("a hostile name cannot break out of an attribute", () => {
  const hostile = '"><img src=x onerror=alert(1)>'
  const rows = ROWS.map((r) =>
    r.id === 7
      ? { ...r, payload: JSON.stringify({ ...JSON.parse(r.payload), testerName: hostile }) }
      : r
  )
  const html = renderPage(buildReport(rows))
  assert.ok(!html.includes("<img"))
  assert.ok(html.includes("&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"))
})

test("the filter keeps only the chosen favourite", async () => {
  const page = async (query: string): Promise<string> =>
    (await handleFeedback(get(`/_feedback-review${query}`, basic(PASSWORD)), env(), opts())).text()
  const a = await page("?favorite=a")
  assert.ok(a.includes("Ada") && !a.includes('<span class="fr-name">Cy'))
  const standard = await page("?favorite=default")
  assert.ok(standard.includes("Cy") && !standard.includes('<span class="fr-name">Ada'))
  const unknown = await page("?favorite=zzz")
  assert.ok(unknown.includes("Ada") && unknown.includes("Cy"))
})

test("the list is the same data as JSON", async () => {
  const response = await handleFeedback(get("/api/feedback-list", basic(PASSWORD)), env(), opts())
  const body = (await response.json()) as ReturnType<typeof buildReport>
  assert.equal(body.notes.length, 2)
  assert.equal(body.summary.notes, 2)
  assert.equal(body.silent.length, 1)
})

test("a missing stylesheet still closes a row, and loses to strm-ui when the link is present", () => {
  const html = renderPage(buildReport(ROWS), { stylesheet: "/_astro/Base.abc123.css" })
  const fallback = html.indexOf("grid-template-rows:0fr")
  const link = html.indexOf('href="/_astro/Base.abc123.css"')
  assert.ok(fallback !== -1 && link !== -1 && fallback < link)
  const bare = renderPage(buildReport(ROWS))
  assert.ok(bare.includes("grid-template-rows:0fr") && !bare.includes('rel="stylesheet"'))
})

test("the stylesheet of the site is linked when the home page names it", async () => {
  const ASSETS = {
    async fetch() {
      return new Response('<link rel="stylesheet" href="/_astro/Base.abc123.css">')
    },
  }
  const response = await handleFeedback(
    get("/_feedback-review", basic(PASSWORD)),
    env({ ASSETS }),
    opts()
  )
  assert.ok((await response.text()).includes('href="/_astro/Base.abc123.css"'))
})

test("delete removes one session and only that", async () => {
  const db = fakeDb()
  const request = (id: string, headers: Record<string, string> = {}) =>
    new Request(`https://strm.dev/api/feedback/${id}`, {
      method: "DELETE",
      headers: { authorization: basic(PASSWORD), ...headers },
    })
  const ok = await handleFeedback(request("session-ada"), env({ TELEMETRY_DB: db }), opts())
  assert.equal(ok.status, 200)
  assert.deepEqual(await ok.json(), { deleted: 7 })
  assert.deepEqual(db.deleted, ["session-ada"])
  const missing = await handleFeedback(request("session-zed"), env({ TELEMETRY_DB: db }), opts())
  assert.equal(missing.status, 404)
  const invalid = await handleFeedback(request("x%20y"), env({ TELEMETRY_DB: db }), opts())
  assert.equal(invalid.status, 400)
  const cross = await handleFeedback(
    request("session-ada", { origin: "https://evil.example" }),
    env({ TELEMETRY_DB: db }),
    opts()
  )
  assert.equal(cross.status, 403)
  assert.equal(db.deleted.length, 2)
})

test("delete without credentials touches nothing", async () => {
  const db = fakeDb()
  const response = await handleFeedback(
    new Request("https://strm.dev/api/feedback/session-ada", { method: "DELETE" }),
    env({ TELEMETRY_DB: db }),
    opts()
  )
  assert.equal(response.status, 401)
  assert.deepEqual(db.deleted, [])
})

test("each note is a compact button row with an expandable body", async () => {
  const response = await handleFeedback(get("/_feedback-review", basic(PASSWORD)), env(), opts())
  const html = await response.text()
  assert.equal(
    html.match(/<button type="button" class="fr-row ui-expand__trigger" aria-controls="/g)?.length,
    2
  )
  assert.ok(html.includes('class="ui-expand__panel" id="note-session-ada-body"'))
  assert.ok(!html.includes('id="note-session-ada-body" inert'))
  assert.ok(html.includes('panel.setAttribute("inert", "")'))
  assert.ok(html.includes('classList.add("is-leaving")'))
  assert.ok(html.includes("position:absolute"))
  assert.ok(!html.includes('scroll(notes, "start")'))
  assert.ok(html.includes('behavior: "instant"'))
  assert.ok(html.includes("requestAnimationFrame"))
  assert.ok(!html.includes("height - 8"))
  assert.ok(!html.includes("Math.sign(remaining)"))
  assert.ok(html.includes('addEventListener("wheel"'))
  assert.ok(html.includes('addEventListener("touchmove"'))
  assert.ok(html.includes("contextOpen"))
  assert.ok(html.includes("is-kept"))
  assert.ok(html.includes('getPropertyValue("--ease-out")'))
  assert.ok(html.includes('getPropertyValue("--motion-move")'))
  assert.ok(
    html.includes('id = "fr-scroll-hold"') ||
      html.includes('id="fr-scroll-hold"') ||
      html.includes("fr-scroll-hold")
  )
  assert.ok(html.includes('card.removeAttribute("id")'))
  assert.ok(html.includes("history.replaceState"))
  assert.ok(html.includes("transition:height var(--motion-move) var(--ease-out)"))
  assert.ok(html.includes("margin-block-end:var(--space-snug)"))
  assert.ok(html.includes('class="fr-context ui-expand"'))
  assert.ok(html.includes('class="ui-expand__trigger" id="silent-h"'))
  assert.ok(html.includes("notes.dataset.dir"))
  assert.ok(html.includes('behavior: motionOn() ? "smooth" : "auto"'))
  assert.ok(!html.includes("body.hidden") && !html.includes("card.hidden"))
  assert.ok(html.includes('aria-controls="note-session-ada-body"'))
  // The snippet is the first line of the comment, escaped.
  assert.ok(
    html.includes(
      '<span class="fr-snippet">&lt;script&gt;alert(1)&lt;/script&gt; Calm &amp; clear.</span>'
    )
  )
  // Both modes are offered, with the pager and a state the buttons report.
  assert.ok(html.includes('data-mode="one" aria-pressed="false"'))
  assert.ok(html.includes('id="pager"') && html.includes("1 / 2"))
  // The filter leaves one note: no mode toggle, no pager.
  const single = await (
    await handleFeedback(get("/_feedback-review?favorite=a", basic(PASSWORD)), env(), opts())
  ).text()
  assert.ok(!single.includes('id="pager"') && !single.includes('class="fr-mode"'))
})

test("without JavaScript a note body is open and not inert", () => {
  const html = renderPage(buildReport(ROWS))
  const boot = html.indexOf('classList.add("js")')
  const fallback = html.indexOf("grid-template-rows:0fr")
  assert.ok(boot !== -1 && fallback !== -1 && boot < fallback)
  assert.match(html, /html:not\(\.js\) \.fr-card>\.ui-expand__panel\{grid-template-rows:1fr\}/)
  assert.ok(!html.includes('id="note-session-ada-body" inert'))
  assert.match(html, /id="note-session-ada-body"/)
  assert.match(html, /Calm &amp; clear\./)
})
