import assert from "node:assert/strict"
import { test } from "node:test"
import { buildReport, type FeedbackDb, type Row } from "./feedback-data.ts"
import { exportJson, exportMarkdown } from "./feedback-export.ts"
import { handleFeedback, type FeedbackEnv } from "./feedback.ts"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { renderPage } from "./feedback-page.ts"
import { FALLBACK } from "./feedback-page/shared.ts"
import { memoryInvites } from "./invites.ts"
import { memoryBoard } from "./board.ts"

const PASSWORD = "correct horse"
const basic = (password: string, user = "jan"): string => `Basic ${btoa(`${user}:${password}`)}`

const ROWS: Row[] = fixtureRows()
const NOW = new Date("2026-12-14T09:00:00Z")
const report = () => buildReport(ROWS, NOW, fixtureConfig)

/** A tester's v2 submission, changed field by field, for the one-off cases below. */
function withNote(change: (payload: Record<string, unknown>) => void): Row[] {
  return ROWS.map((r) => {
    if (r.session_id !== "fixture-ada" || r.event !== "feedback_submitted") return r
    const payload = JSON.parse(r.payload) as Record<string, unknown>
    change(payload)
    return { ...r, payload: JSON.stringify(payload) }
  })
}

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

const opts = () => ({ hits: new Map<string, number[]>(), config: fixtureConfig })

test("no credentials is 401 with a Basic challenge", async () => {
  const response = await handleFeedback(get("/_/feedback/"), env(), opts())
  assert.equal(response.status, 401)
  assert.equal(response.headers.get("www-authenticate"), 'Basic realm="feedback", charset="UTF-8"')
  assert.equal(await response.text(), "")
})

test("a wrong password is 401, a right one (any user name) is let in", async () => {
  const wrong = await handleFeedback(get("/_/api/feedback-list", basic("nope")), env(), opts())
  assert.equal(wrong.status, 401)
  const right = await handleFeedback(
    get("/_/api/feedback-list", basic(PASSWORD, "")),
    env(),
    opts()
  )
  assert.equal(right.status, 200)
  const garbage = await handleFeedback(get("/_/api/feedback-list", "Basic !!!"), env(), opts())
  assert.equal(garbage.status, 401)
  const bearer = await handleFeedback(
    get("/_/api/feedback-list", `Bearer ${PASSWORD}`),
    env(),
    opts()
  )
  assert.equal(bearer.status, 401)
})

test("with no secret set nothing gets in, not even an empty password", async () => {
  const bare = env()
  delete bare.FEEDBACK_PASSWORD
  for (const header of [undefined, basic(""), basic(PASSWORD)]) {
    const response = await handleFeedback(get("/_/feedback/", header), bare, opts())
    assert.equal(response.status, 401)
  }
  const empty = await handleFeedback(
    get("/_/feedback/", basic("")),
    env({ FEEDBACK_PASSWORD: "" }),
    opts()
  )
  assert.equal(empty.status, 401)
})

test("the dev bypass needs FEEDBACK_DEV=1 and localhost", async () => {
  const bare = env()
  delete bare.FEEDBACK_PASSWORD
  const local = await handleFeedback(
    get("/_/api/feedback-list", undefined, "localhost:4321"),
    { ...bare, FEEDBACK_DEV: "1" },
    opts()
  )
  assert.equal(local.status, 200)
  const flagOff = await handleFeedback(
    get("/_/api/feedback-list", undefined, "localhost"),
    bare,
    opts()
  )
  assert.equal(flagOff.status, 401)
  const remote = await handleFeedback(
    get("/_/api/feedback-list"),
    { ...bare, FEEDBACK_DEV: "1" },
    opts()
  )
  assert.equal(remote.status, 401)
})

test("credentialed requests are limited per address, a wrong guess included", async () => {
  const options = { hits: new Map<string, number[]>(), limit: 2, now: () => 1 }
  const request = () => get("/_/api/feedback-list", basic("nope"))
  assert.equal((await handleFeedback(request(), env(), options)).status, 401)
  assert.equal((await handleFeedback(request(), env(), options)).status, 401)
  assert.equal((await handleFeedback(request(), env(), options)).status, 429)
  // Over the limit, even the right password is refused.
  const right = await handleFeedback(get("/_/api/feedback-list", basic(PASSWORD)), env(), options)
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
    get("/_/api/feedback-list", basic(PASSWORD)),
    env({ FEEDBACK_LIMIT }),
    opts()
  )
  assert.equal(response.status, 429)
  assert.equal(keys.length, 1)
})

test("every answer is private", async () => {
  const answers = [
    await handleFeedback(get("/_/feedback/"), env(), opts()),
    await handleFeedback(get("/_/feedback/", basic(PASSWORD)), env(), opts()),
    await handleFeedback(get("/_/api/feedback-list", basic(PASSWORD)), env(), opts()),
    await handleFeedback(get("/_/api/feedback/short", basic(PASSWORD)), env(), opts()),
  ]
  for (const response of answers) {
    assert.equal(response.headers.get("x-robots-tag"), "noindex")
    assert.equal(response.headers.get("cache-control"), "no-store")
    assert.equal(response.headers.get("referrer-policy"), "no-referrer")
  }
})

test("twenty v2 notes, two v1 notes and two silent sessions are told apart", () => {
  const r = report()
  assert.equal(r.notes.length, 20)
  assert.equal(r.legacy.length, 2)
  assert.equal(r.silent.length, 2)
  assert.equal(r.summary.sessions, 24)
  // Newest first.
  assert.equal(r.notes[0]?.testerName, "Tess")
  assert.equal(r.notes.at(-1)?.testerName, "Ada")
})

test("the derived context of a note", () => {
  const ada = report().notes.find((n) => n.testerName === "Ada")
  assert.ok(ada)
  assert.equal(ada.variantRated, "a")
  assert.equal(ada.persona, "hiring")
  assert.equal(ada.context.device, "desktop")
  assert.equal(ada.context.secondsToNote, 410)
  assert.deepEqual(ada.context.furthest, { milestone: "work", depth: 92 })
  assert.deepEqual(ada.context.variantsSeen, ["a"])
  const fay = report().notes.find((n) => n.testerName === "Fay")
  assert.deepEqual(fay?.context.switches, [{ from: "a", to: "" }])
  assert.deepEqual(fay?.context.variantsSeen, ["a", ""])
  const cy = report().notes.find((n) => n.testerName === "Cy")
  assert.equal(cy?.context.device, "phone")
})

test("flags are computed from the scores, the time and the depth", () => {
  const flags = Object.fromEntries(report().notes.map((n) => [n.testerName, n.flags]))
  assert.deepEqual(flags.Ada, ["not-convinced"])
  assert.deepEqual(flags.Cy, ["feels-junior"])
  assert.deepEqual(flags.Noa, ["not-convinced", "feels-junior"])
  assert.deepEqual(flags.Kai, ["quick-scan"])
  assert.deepEqual(flags.Eli, ["quick-scan"], "depth 45 is under half")
  assert.deepEqual(flags.Oli, [])
})

test("a follow-up answer is attached to its submission, and is empty without one", () => {
  const notes = report().notes
  const ada = notes.find((n) => n.testerName === "Ada")
  assert.deepEqual(ada?.followup, {
    questionId: "convince-gap",
    chips: ["proof"],
    text: "I wanted one finished project.",
  })
  assert.equal(notes.find((n) => n.testerName === "Bo")?.followup, null)
})

test("a v2 row the config does not accept is dropped, a row that is not JSON too", () => {
  const broken: Row = {
    id: 999,
    received_at: "x",
    event: "session_start",
    session_id: "s-broken-1",
    payload: "{",
  }
  assert.equal(buildReport([...ROWS, broken], NOW, fixtureConfig).summary.sessions, 24)
  const foreign = withNote((p) => {
    p.persona = "astronaut"
  })
  assert.equal(buildReport(foreign, NOW, fixtureConfig).notes.length, 19)
})

test("persona other shows the phrase, and the label alone when the phrase is empty", () => {
  const config = {
    ...fixtureConfig,
    personas: [
      ...fixtureConfig.personas,
      { id: "other", label: { en: "Something else", pl: "Coś innego" } },
    ],
  }
  const phrase = withNote((payload) => {
    payload.persona = "other"
    payload.personaNote = "product analyst"
  })
  const html = renderPage(buildReport(phrase, NOW, config), { config })
  assert.ok(html.includes("Something else: product analyst"))
  const empty = withNote((payload) => {
    payload.persona = "other"
    payload.personaNote = "   "
  })
  const blank = renderPage(buildReport(empty, NOW, config), { config })
  assert.ok(blank.includes(">Something else<"))
  assert.ok(!blank.includes("Something else:"))
  const hostile = withNote((payload) => {
    payload.persona = "other"
    payload.personaNote = "<script>"
  })
  const safe = renderPage(buildReport(hostile, NOW, config), { config })
  assert.ok(safe.includes("Something else: &lt;script&gt;"))
  assert.ok(!safe.includes("Something else: <script>"))
})

test("the page escapes every tester string", async () => {
  const rows = withNote((p) => {
    p.friction = "<script>alert(1)</script> Calm & clear."
    p.testerName = '"><img src=x onerror=alert(1)>'
  })
  const html = renderPage(buildReport(rows, NOW, fixtureConfig), { config: fixtureConfig })
  assert.ok(!html.includes("<script>alert(1)</script>"))
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt; Calm &amp; clear."))
  assert.ok(!html.includes("<img"))
  assert.ok(html.includes("&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"))
  // The embedded data of the page sits in a script tag; a tester's name cannot close it.
  const data = html.slice(html.indexOf('id="fr-inv-data"'))
  const body = data.slice(0, data.indexOf("</script>"))
  assert.ok(!body.includes("<img"))
})

test("the page gives the page of a signed-in reader and links the raw data", async () => {
  const response = await handleFeedback(get("/_/feedback/", basic(PASSWORD)), env(), opts())
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.ok(html.includes("Ada") && html.includes("Feels junior"))
  // Oslo is UTC+1 in December: 08:00 UTC is 09:00, and Ada's note came 410 s after.
  assert.ok(html.includes("09:06"))
  assert.ok(html.includes("2 sessions without a note"))
  assert.ok(html.includes("Legacy: 2 notes"))
  assert.ok(html.includes("/_/api/feedback-list"))
  assert.ok(html.includes("/_/api/usage.json"))
  assert.ok(html.includes("Opening this page turns measuring off in this browser."))
  assert.ok(html.includes("fr-measure-off"))
  assert.ok(html.includes('localStorage.setItem("strm-measure", "off")'))
})

test("the persona filter narrows the notes, the matrix and the exports, and ignores an unknown id", async () => {
  const page = async (query: string): Promise<string> =>
    (await handleFeedback(get(`/_/feedback/${query}`, basic(PASSWORD)), env(), opts())).text()
  const hiring = await page("?persona=hiring")
  assert.equal(hiring.match(/<article class="fr-card /g)?.length, 5)
  assert.ok(hiring.includes("Notes, persona: Hiring"))
  assert.ok(!hiring.includes('<span class="fr-name">Bo</span>'))
  assert.ok(hiring.includes('aria-current="true">Hiring'))
  const unknown = await page("?persona=zzz")
  assert.equal(unknown.match(/<article class="fr-card /g)?.length, 20)
})

test("?note= shows its note even when the persona filter would hide it, with an anchor per submission", async () => {
  const page = async (query: string): Promise<string> =>
    (await handleFeedback(get(`/_/feedback/${query}`, basic(PASSWORD)), env(), opts())).text()
  const filtered = await page("?persona=hiring&note=sub-bo-0001")
  assert.equal(filtered.match(/<article class="fr-card /g)?.length, 20)
  assert.ok(filtered.includes('<article class="fr-card ui-expand" id="note-sub-bo-0001"'))
  // An unknown id changes nothing.
  const unknown = await page("?persona=hiring&note=sub-nobody")
  assert.equal(unknown.match(/<article class="fr-card /g)?.length, 5)
})

test("the matrix counts testers per variant and shows an average only from five", () => {
  const html = renderPage(report(), { config: fixtureConfig })
  const variant = (id: string): string => {
    const start = html.lastIndexOf("<article", html.indexOf(`data-variant="${id}"`))
    return html.slice(start, html.indexOf("</article>", start))
  }
  assert.match(variant("a"), /<strong class="fr-testers">5<\/strong> rated/)
  assert.match(variant("a"), /average <\/span>/)
  assert.match(variant("b"), /<strong class="fr-testers">3<\/strong>/)
  assert.ok(!variant("b").includes("average </span>"))
  // The friction sits under the variant it was written about.
  assert.ok(variant("b").includes("The first screen is bold"))
  assert.ok(!variant("a").includes("The first screen is bold"))
})

test("the export holds the filtered set, friction first, with flags", () => {
  const hiring = report().notes.filter((n) => n.persona === "hiring")
  const options = { generatedAt: NOW.toISOString(), persona: "hiring", config: fixtureConfig }
  const json = JSON.parse(exportJson(hiring, options)) as {
    count: number
    filter: { persona: string }
    notes: { tester: string; flags: string[]; friction: string }[]
  }
  assert.equal(json.count, 5)
  assert.equal(json.filter.persona, "Hiring")
  assert.deepEqual(json.notes.map((n) => n.tester).sort(), ["Ada", "Fay", "Jun", "Noa", "Ray"])
  assert.deepEqual(json.notes.find((n) => n.tester === "Noa")?.flags, [
    "Understands but not convinced",
    "Feels junior",
  ])
  const md = exportMarkdown(hiring, options)
  assert.ok(md.startsWith("# Feedback notes: strm.dev"))
  assert.ok(md.includes("Filter: Hiring. 5 notes."))
  assert.ok(md.includes("### Noa (Hiring): Understands but not convinced, Feels junior"))
  assert.ok(!md.includes("### Bo"))
  assert.ok(md.indexOf("> Clear and not convincing") < md.indexOf("Scores: clarity 4, level 2"))
  assert.ok(md.includes("Follow-up"))
})

test("the page carries the two downloads, built from the filtered set", () => {
  const html = renderPage(report(), { config: fixtureConfig, persona: "founder" })
  const json = /id="export-json" href="data:application\/json;charset=utf-8,([^"]+)"/.exec(html)
  assert.ok(json?.[1])
  const parsed = JSON.parse(decodeURIComponent(json[1])) as { count: number }
  assert.equal(parsed.count, 4)
  assert.ok(html.includes('download="feedback-founder-2026-12-14.md"'))
})

test("the list is the same data as JSON", async () => {
  const response = await handleFeedback(get("/_/api/feedback-list", basic(PASSWORD)), env(), opts())
  const body = (await response.json()) as ReturnType<typeof buildReport>
  assert.equal(body.notes.length, 20)
  assert.equal(body.legacy.length, 2)
  assert.equal(body.silent.length, 2)
})

test("a missing stylesheet still closes a row, and loses to strm-ui when the link is present", () => {
  const html = renderPage(report(), {
    config: fixtureConfig,
    stylesheet: "/_astro/Base.abc123.css",
  })
  // With the stylesheet found, the page does not carry the fallback that would sit after it.
  assert.ok(html.includes('href="/_astro/Base.abc123.css"') && !html.includes(FALLBACK))
  const bare = renderPage(report(), { config: fixtureConfig })
  assert.ok(bare.includes("grid-template-rows:0fr") && !bare.includes("/_astro/"))
})

test("the stylesheet of the site is linked when the home page names it", async () => {
  const ASSETS = {
    async fetch() {
      return new Response('<link rel="stylesheet" href="/_astro/Base.abc123.css">')
    },
  }
  const response = await handleFeedback(
    get("/_/feedback/", basic(PASSWORD)),
    env({ ASSETS }),
    opts()
  )
  assert.ok((await response.text()).includes('href="/_astro/Base.abc123.css"'))
})

test("the notes page sits in the private frame: rail, bar, crumbs, one h1 and one theme switch", async () => {
  const response = await handleFeedback(get("/_/feedback/", basic(PASSWORD)), env(), opts())
  const html = await response.text()
  assert.ok(html.includes('class="pf-rail"') && html.includes('class="pf-bar"'))
  assert.ok(html.includes('<li>Testing</li><li aria-current="page">Notes</li>'))
  assert.equal((html.match(/<h1/g) ?? []).length, 1)
  assert.ok(html.includes('<h1 class="pf-title">Notes</h1>'))
  // The frame's switch replaces the panel's own; the exports and the line stay in the page.
  assert.ok(!html.includes('id="fr-theme"') && html.includes("data-pf-theme"))
  assert.ok(html.includes('id="export-json"') && html.includes("(Oslo)"))
  // The rail's badge, and the times it counts from, read for the page without a second read.
  assert.ok(html.includes('data-fresh="notes" hidden'))
  assert.ok(html.includes('<script type="application/json" id="pf-fresh">{"at":'))
  assert.ok(html.includes('"room":"notes","keep":true'))
  assert.ok(html.includes('aria-current="page"><svg class="ui-nav__icon"'))
})

test("a filtered view marks what it shows but does not count as having seen the room (#545)", async () => {
  const keep = async (path: string) => {
    const html = await (await handleFeedback(get(path, basic(PASSWORD)), env(), opts())).text()
    return /"keep":(true|false)/.exec(html)?.[1]
  }
  assert.equal(await keep("/_/feedback/"), "true")
  assert.equal(await keep("/_/feedback/?invite=AAAAAA"), "false")
  assert.equal(await keep("/_/feedback/invites/"), "true")
  assert.equal(await keep("/_/feedback/invites/?view=revoked"), "false")
  assert.equal(await keep("/_/game/board/"), "true")
})

test("the invitations and the board are rooms of their own, and the notes page has neither", async () => {
  const store = memoryInvites()
  await store.create({ name: "Room Tester", variant: "b", note: "" })
  const page = async (path: string) =>
    (
      await handleFeedback(get(path, basic(PASSWORD)), env(), {
        ...opts(),
        invites: store,
        board: memoryBoard(),
      })
    ).text()
  const notes = await page("/_/feedback/")
  assert.ok(!notes.includes('id="fr-invites"') && !notes.includes('id="board-h"'))
  assert.ok(notes.includes("location.replace(to + hash)"))
  const invites = await page("/_/feedback/invites/")
  assert.ok(invites.includes('<h1 class="pf-title">Invitations</h1>'))
  assert.ok(invites.includes("Room Tester") && invites.includes('id="fr-invites"'))
  assert.ok(invites.includes('<li>Testing</li><li aria-current="page">Invitations</li>'))
  assert.ok(!invites.includes('id="notes-h"'))
  const board = await page("/_/game/board/")
  assert.ok(board.includes('<h1 class="pf-title">Board</h1>'))
  assert.ok(board.includes('<li>Game</li><li aria-current="page">Board</li>'))
  assert.ok(!board.includes('id="notes-h"'))
  const post = await handleFeedback(
    new Request("https://strm.dev/_/feedback/invites/", {
      method: "POST",
      headers: { authorization: basic(PASSWORD) },
    }),
    env(),
    opts()
  )
  assert.equal(post.status, 405)
})

test("delete removes one session and only that", async () => {
  const db = fakeDb()
  const request = (id: string, headers: Record<string, string> = {}) =>
    new Request(`https://strm.dev/_/api/feedback/${id}`, {
      method: "DELETE",
      headers: { authorization: basic(PASSWORD), ...headers },
    })
  const ok = await handleFeedback(request("fixture-ada"), env({ TELEMETRY_DB: db }), opts())
  assert.equal(ok.status, 200)
  assert.deepEqual(await ok.json(), { deleted: 4 })
  assert.deepEqual(db.deleted, ["fixture-ada"])
  const missing = await handleFeedback(request("fixture-zed"), env({ TELEMETRY_DB: db }), opts())
  assert.equal(missing.status, 404)
  const invalid = await handleFeedback(request("x%20y"), env({ TELEMETRY_DB: db }), opts())
  assert.equal(invalid.status, 400)
  const cross = await handleFeedback(
    request("fixture-ada", { origin: "https://evil.example" }),
    env({ TELEMETRY_DB: db }),
    opts()
  )
  assert.equal(cross.status, 403)
  assert.equal(db.deleted.length, 2)
})

test("delete without credentials touches nothing", async () => {
  const db = fakeDb()
  const response = await handleFeedback(
    new Request("https://strm.dev/_/api/feedback/fixture-ada", { method: "DELETE" }),
    env({ TELEMETRY_DB: db }),
    opts()
  )
  assert.equal(response.status, 401)
  assert.deepEqual(db.deleted, [])
})

test("each note is a compact button row with an expandable body", async () => {
  const response = await handleFeedback(get("/_/feedback/", basic(PASSWORD)), env(), opts())
  const html = await response.text()
  assert.equal(
    html.match(/<button type="button" class="fr-row ui-expand__trigger" aria-controls="/g)?.length,
    20
  )
  assert.ok(html.includes('class="ui-expand__panel" id="note-sub-ada-0001-body"'))
  assert.ok(!html.includes('id="note-sub-ada-0001-body" inert'))
  assert.ok(html.includes('panel.setAttribute("inert", "")'))
  assert.ok(html.includes('classList.add("is-leaving")'))
  assert.ok(html.includes("position:absolute"))
  assert.ok(!html.includes('scroll(notes, "start")'))
  assert.ok(html.includes('behavior: "instant"'))
  assert.ok(html.includes("requestAnimationFrame"))
  assert.ok(html.includes('addEventListener("wheel"'))
  assert.ok(html.includes('addEventListener("touchmove"'))
  assert.ok(html.includes("contextOpen"))
  assert.ok(html.includes("is-kept"))
  assert.ok(html.includes('getPropertyValue("--ease-out")'))
  assert.ok(html.includes('getPropertyValue("--motion-move")'))
  assert.ok(html.includes("fr-scroll-hold"))
  assert.ok(html.includes('card.removeAttribute("id")'))
  assert.ok(html.includes("history.replaceState"))
  assert.ok(html.includes("transition:height var(--motion-move) var(--ease-out)"))
  assert.ok(html.includes("margin-block-end:var(--space-snug)"))
  assert.ok(html.includes('class="fr-context ui-expand"'))
  assert.ok(html.includes('class="ui-expand__trigger" id="silent-h"'))
  assert.ok(html.includes("notes.dataset.dir"))
  assert.ok(html.includes('behavior: motionOn() ? "smooth" : "auto"'))
  assert.ok(!html.includes("body.hidden") && !html.includes("card.hidden"))
  // The row's snippet is the first line of the friction.
  assert.ok(html.includes('<span class="fr-snippet">Line 1: the introduction promises'))
  assert.ok(html.includes('data-mode="one" aria-pressed="false"'))
  assert.ok(html.includes('id="pager"') && html.includes("1 / 20"))
  // The pager sits above a card's content, so the card cannot cover it (#243).
  assert.match(html, /\.fr-pager\{position:sticky;z-index:2;/)
  // A filter that leaves one note: no mode toggle, no pager.
  const one = buildReport(
    ROWS.filter((r) => !/^fixture-(?!ada)/.test(r.session_id) || r.session_id.endsWith("-v1")),
    NOW,
    fixtureConfig
  )
  const single = renderPage(one, { config: fixtureConfig })
  assert.ok(!single.includes('id="pager"') && !single.includes('class="fr-mode"'))
})

test("without JavaScript a note body is open and not inert", () => {
  const html = renderPage(report(), { config: fixtureConfig })
  const boot = html.indexOf('classList.add("js")')
  const fallback = html.indexOf("grid-template-rows:0fr")
  assert.ok(boot !== -1 && fallback !== -1 && boot < fallback)
  assert.match(html, /html:not\(\.js\) \.fr-card>\.ui-expand__panel\{grid-template-rows:1fr\}/)
  assert.ok(!html.includes('id="note-sub-ada-0001-body" inert'))
  assert.match(html, /id="note-sub-ada-0001-body"/)
})

test("the board room marks, and its badge counts, only the request's stage's times (#508)", async () => {
  const at = new Date().toISOString()
  const board = memoryBoard([
    { name: "Prod", ms: 12_000, at, stage: "production", hidden: false },
    { name: "Prev", ms: 11_000, at, stage: "preview", hidden: false },
  ])
  const page = async (host: string) =>
    (
      await handleFeedback(get("/_/game/board/", basic(PASSWORD), host), env(), {
        ...opts(),
        board,
      })
    ).text()
  for (const [host, mine, other] of [
    ["strm.dev", 1, 2],
    ["pr-1-strm-dev.example.workers.dev", 2, 1],
  ] as const) {
    const html = await page(host)
    // Both stages' times are listed; only this stage's can be new.
    assert.match(html, new RegExp(`data-board="${mine}" data-fresh-at=`), host)
    assert.match(html, new RegExp(`data-board="${other}">`), host)
    const data = JSON.parse(/id="pf-fresh">(.*?)<\/script>/.exec(html)?.[1] ?? "null")
    assert.deepEqual(
      data.times.board.map(([, key]: [string, string]) => key),
      [`board:${mine}`],
      host
    )
  }
})
