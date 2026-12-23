import assert from "node:assert/strict"
import { test } from "node:test"
import { memoryBoard } from "./board.ts"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { buildReport } from "./feedback-data.ts"
import { memoryInvites } from "./invites.ts"
import { APP_CSS_PATH } from "../lib/private-rooms.ts"
import { TOO_MANY } from "./feedback-auth.ts"
import { APP_CSS_CACHE, handlePrivate, type PrivateEnv } from "./private.ts"
import { memoryUsage, READ_CAP, type StoredUsageRow } from "./usage.ts"
import { FIXTURE_END, usageFixtureRows } from "./usage-fixture.ts"

const ENV: PrivateEnv = {
  FEEDBACK_PASSWORD: "pw",
  ASSETS: { fetch: async () => new Response("missing", { status: 404 }) },
}
const basic = (path: string, method = "GET") =>
  new Request(`https://pr-1-strm-dev.example.workers.dev${path}`, {
    method,
    headers: { authorization: `Basic ${btoa("jan:pw")}` },
  })

test("the gate is first: no password, no room, not even a placeholder", async () => {
  for (const path of ["/_/", "/_/usage/", "/_/releases/", "/_/nothing/"]) {
    const response = await handlePrivate(
      new Request(`https://pr-1-strm-dev.example.workers.dev${path}`),
      ENV
    )
    assert.equal(response.status, 401, path)
  }
})

test("every soon and planned room under /_/ answers with the frame, after the gate", async () => {
  const { ROOMS } = await import("../lib/private-rooms.ts")
  const rooms = ROOMS.filter((r) => r.status !== "live" && r.path.startsWith("/_/"))
  // Usage is live now (#415): it has a page of its own, not a placeholder.
  assert.ok(rooms.length >= 6)
  for (const room of rooms) {
    const response = await handlePrivate(basic(room.path), ENV)
    assert.equal(response.status, 200, room.path)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    const html = await response.text()
    assert.match(html, new RegExp(`<h1 class="pf-title">${room.title}</h1>`), room.path)
    assert.match(html, /Tracked in/, room.path)
    assert.match(html, /aria-current="page"/, room.path)
  }
})

test("a placeholder links its issue on GitHub", async () => {
  const html = await (await handlePrivate(basic("/_/docs/"), ENV)).text()
  assert.match(html, /href="https:\/\/github.com\/waether-the-strm\/resume\/issues\/486"/)
  const releases = await (await handlePrivate(basic("/_/releases/"), ENV)).text()
  assert.match(
    releases,
    /ADR 0023, <a href="https:\/\/github.com\/waether-the-strm\/resume\/issues\/487"/
  )
})

test("a room without its slash redirects; an unknown address is still a 404; a POST is 405", async () => {
  const redirect = await handlePrivate(basic("/_/usage"), ENV)
  assert.equal(redirect.status, 301)
  assert.equal(
    redirect.headers.get("location"),
    "https://pr-1-strm-dev.example.workers.dev/_/usage/"
  )
  assert.equal((await handlePrivate(basic("/_/nothing-here/"), ENV)).status, 404)
  assert.equal((await handlePrivate(basic("/_/usage/", "POST"), ENV)).status, 405)
  assert.equal((await handlePrivate(basic("/_/", "POST"), ENV)).status, 405)
})

test("the Overview shows the three numbers from the stores, and the planned tiles are marked", async () => {
  const now = new Date()
  const report = buildReport(fixtureRows(), now, fixtureConfig)
  const response = await handlePrivate(basic("/_/"), ENV, {
    report: async () => report,
    invites: memoryInvites(),
    board: memoryBoard([
      { name: "Ada", ms: 12_000, at: now.toISOString(), stage: "preview", hidden: false },
      { name: "Old", ms: 13_000, at: "2020-01-01 00:00:00", stage: "preview", hidden: false },
      { name: "Gone", ms: 14_000, at: now.toISOString(), stage: "preview", hidden: true },
    ]),
  })
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.match(html, /data-count-value="boardWeek">1</)
  assert.match(html, /data-count-value="invitesOpen">0</)
  assert.match(html, /data-count-value="notesWeek">\d+</)
  assert.match(html, /class="ui-stat is-planned" href="\/_\/plan\/"/)
  assert.match(html, /commits on rebuild not yet released/)
  assert.match(html, /<a href="\/lab\/">Lab<\/a>/)
  // The tiles are totals; what is new is the rail's badges, from the times the page carries
  // (#545): the board's one visible time of this week is there, the hidden one is not.
  const data = JSON.parse(/id="pf-fresh">(.*?)<\/script>/.exec(html)?.[1] ?? "null")
  assert.equal(data.room, null)
  assert.equal(data.times.board.length, 2)
})

test("a failed read is a dash and 'could not read', never a failed page", async () => {
  const boom = async () => {
    throw new Error("down")
  }
  const response = await handlePrivate(basic("/_/"), ENV, {
    report: boom,
    invites: { ...memoryInvites(), list: boom },
    board: { ...memoryBoard(), countSince: boom, recent: boom },
  })
  assert.equal(response.status, 200)
  const html = await response.text()
  assert.match(html, /data-count-value="notesWeek">–</)
  assert.match(html, /notes in the last 7 days: could not read/)
  assert.match(html, /data-count-value="boardWeek">–</)
})

test("the built pages' badges: the same times as a Worker page, without keys, behind the gate (#508)", async () => {
  const now = new Date()
  const report = buildReport(fixtureRows(), now, fixtureConfig)
  const board = memoryBoard([
    { name: "Ada", ms: 12_000, at: now.toISOString(), stage: "preview", hidden: false },
    { name: "Prod", ms: 11_000, at: now.toISOString(), stage: "production", hidden: false },
  ])
  // An invitation a tester has opened: news, keyed by the secret in its link.
  const invites = memoryInvites([
    {
      key: "KEYAB7",
      name: "Tester",
      variant: "a",
      note: "",
      createdAt: "2026-12-01 10:00:00",
      firstSeenAt: now.toISOString(),
      lastSeenAt: now.toISOString(),
      revokedAt: null,
    },
  ])
  const options = { report: async () => report, invites, board }
  const page = await (await handlePrivate(basic("/_/docs/"), ENV, options)).text()
  const inPage = JSON.parse(/id="pf-fresh">(.*?)<\/script>/.exec(page)?.[1] ?? "null")
  // The gated Worker page keeps the keys: it marks the rows of the room it is.
  const keys = JSON.stringify(inPage.times)
  for (const kind of ["invite:", "session:", "note:", "board:"])
    assert.ok(keys.includes(kind), kind)
  assert.ok(keys.includes("invite:KEYAB7"))

  const response = await handlePrivate(basic("/_/api/fresh.json"), ENV, options)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("cache-control"), "private, no-store")
  assert.match(response.headers.get("content-type") ?? "", /application\/json/)
  const text = await response.text()
  const served = JSON.parse(text)
  // The same times, room by room, with every key left out.
  const timesOf = (times: Record<string, [string, string][] | null>) =>
    Object.fromEntries(
      Object.entries(times).map(([id, list]) => [id, list ? list.map(([t]) => t) : null])
    )
  assert.deepEqual(timesOf(served.times), timesOf(inPage.times))
  for (const list of Object.values(served.times) as [string, string][][]) {
    for (const [, key] of list) assert.equal(key, "")
  }
  assert.doesNotMatch(text, /invite:|session:|note:|board:|KEYAB7/)
  // The preview's time only, and never a name.
  assert.equal(served.times.board.length, 1)
  assert.doesNotMatch(text, /Ada|Prod|Tester/)
  assert.ok(served.times.notes.length > 0)
  assert.equal(served.times.invitations.length, 1)

  // Without the password: refused, with no challenge, so a public page's script never opens the
  // browser's password prompt.
  for (const request of [
    new Request("https://pr-1-strm-dev.example.workers.dev/_/api/fresh.json"),
    new Request("https://pr-1-strm-dev.example.workers.dev/_/api/fresh.json", {
      headers: { authorization: `Basic ${btoa("jan:wrong")}` },
    }),
  ]) {
    const refused = await handlePrivate(request, ENV, options)
    assert.equal(refused.status, 401)
    assert.equal(refused.headers.get("www-authenticate"), null)
    assert.equal(await refused.text(), "")
  }
  // A room still challenges.
  const room = await handlePrivate(
    new Request("https://pr-1-strm-dev.example.workers.dev/_/docs/"),
    ENV,
    options
  )
  assert.match(room.headers.get("www-authenticate") ?? "", /Basic/)
  assert.equal((await handlePrivate(basic("/_/api/fresh.json", "POST"), ENV, options)).status, 405)
})

test("the endpoint counts against the limit like any page: a wrong password does, none does not", async () => {
  const hits = new Map<string, number[]>()
  const options = { hits, limit: 2, now: () => 1_000_000 }
  const at = (path: string, authorization?: string) =>
    new Request(`https://pr-1-strm-dev.example.workers.dev${path}`, {
      headers: { "cf-connecting-ip": "9.9.9.9", ...(authorization ? { authorization } : {}) },
    })
  const counted = () => hits.get("feedback:9.9.9.9")?.length ?? 0
  const wrong = `Basic ${btoa("jan:wrong")}`

  // No credentials: the browser asking, or a public page's script. Never counted.
  for (let i = 0; i < 5; i++) {
    assert.equal((await handlePrivate(at("/_/api/fresh.json"), ENV, options)).status, 401)
  }
  assert.equal(counted(), 0)
  // A wrong password is counted, on the endpoint as on a room.
  assert.equal((await handlePrivate(at("/_/api/fresh.json", wrong), ENV, options)).status, 401)
  assert.equal(counted(), 1)
  assert.equal((await handlePrivate(at("/_/docs/", wrong), ENV, options)).status, 401)
  assert.equal(counted(), 2)
  // Over the limit: the endpoint answers 429 too, the password not even compared.
  const over = await handlePrivate(at("/_/api/fresh.json", `Basic ${btoa("jan:pw")}`), ENV, options)
  assert.equal(over.status, 429)
})

const usageStore = (rows: StoredUsageRow[]) => {
  const store = memoryUsage()
  store.rows.push(...rows)
  return store
}

test("Usage reads this stage's rows only, over the chosen period", async () => {
  // A preview host reads `preview`; the production rows beside them are never read here.
  const preview = usageFixtureRows("preview").slice(0, 40)
  const rows = [...usageFixtureRows("production"), ...preview]
  const now = () => FIXTURE_END + 3_600_000
  const realNow = Date.now
  // The memory store's window is measured from the clock; hold it at the fixture's end.
  Date.now = now
  try {
    const html = await (
      await handlePrivate(basic("/_/usage/?days=all&view=numbers"), ENV, {
        usage: usageStore(rows),
        now,
      })
    ).text()
    assert.match(html, /<h1 class="pf-title">Usage<\/h1>/)
    assert.match(html, /stage preview/)
    // The preview rows' visits, not the production ones.
    const visits =
      /<span class="ui-stat__value">(\d+)<\/span><span class="ui-stat__line">visits</.exec(html)
    assert.equal(Number(visits?.[1]), new Set(preview.map((r) => r.visit)).size)
    assert.match(html, /href="\?days=all&amp;view=numbers" aria-current="page"/)

    // The default view reads twice the period (never past the store's window), this stage only.
    const asked: number[] = []
    const store = usageStore([...usageFixtureRows("production"), ...usageFixtureRows("preview")])
    const read = store.read.bind(store)
    store.read = async (query) => {
      asked.push(query.days)
      assert.equal(query.stage, "preview")
      return read(query)
    }
    const simple = await (
      await handlePrivate(basic("/_/usage/?device=phone"), ENV, { usage: store, now })
    ).text()
    assert.match(simple, /[1-9]\d* phone visits in the last 7 days · stage preview/)
    assert.match(
      simple,
      /<nav class="ui-segs ui-segs--m ui-segs--secondary us-seg" aria-label="Device">/
    )
    assert.match(simple, /<pre id="us-brief"/)
    await handlePrivate(basic("/_/usage/?days=all"), ENV, { usage: store, now })
    assert.deepEqual(asked, [14, 180])

    // Every count: the tab and the device from the address; the period before for the moves.
    const tabbed = await (
      await handlePrivate(basic("/_/usage/?view=numbers&tab=game&device=desktop"), ENV, {
        usage: store,
        now,
      })
    ).text()
    assert.match(tabbed, /[1-9]\d* desktop visits in the last 7 days · stage preview/)
    assert.match(tabbed, /aria-current="page">Game</)
    assert.match(tabbed, /aria-current="page" aria-label="Desktop"/)
    assert.match(tabbed, /Where the game catches/)
    assert.deepEqual(asked, [14, 180, 14])
  } finally {
    Date.now = realNow
  }
})

test("Usage: no store or a failed read is 'could not read'; an empty period says so", async () => {
  const none = await (await handlePrivate(basic("/_/usage/"), ENV)).text()
  assert.match(none, /could not read/)
  const failing = { ...memoryUsage(), read: async () => Promise.reject(new Error("down")) }
  const failed = await handlePrivate(basic("/_/usage/"), ENV, { usage: failing })
  assert.equal(failed.status, 200)
  assert.match(await failed.text(), /could not read/)
  const empty = await (
    await handlePrivate(basic("/_/usage/"), ENV, { usage: memoryUsage() })
  ).text()
  assert.match(empty, /No visits in this period\./)
  assert.ok(READ_CAP > 0)
})

test("the Overview's Usage tile counts this stage's visits of the week", async () => {
  const store = memoryUsage()
  const at = new Date().toISOString().slice(0, 19).replace("T", " ")
  const row = (stage: "preview" | "production", visit: string, id: number): StoredUsageRow => ({
    id,
    receivedAt: at,
    stage,
    visit,
    page: "cover",
    type: "visit",
    atMs: 1,
    payload: {},
  })
  store.rows.push(
    row("preview", "a", 1),
    row("preview", "a", 2),
    row("preview", "b", 3),
    row("production", "c", 4)
  )
  const html = await (await handlePrivate(basic("/_/"), ENV, { usage: store })).text()
  assert.match(html, /ui-stat__value">2<\/span><span class="ui-stat__line">visits this week</)
  // A room page does not read it.
  const never = {
    ...store,
    visits: async (): Promise<number> => {
      throw new Error("read")
    },
  }
  assert.equal((await handlePrivate(basic("/_/usage/"), ENV, { usage: never })).status, 200)
})

test("the app stylesheet answers before the gate and is cached a minute; the room does not", async () => {
  const served: string[] = []
  const env: PrivateEnv = {
    FEEDBACK_PASSWORD: "pw",
    ASSETS: {
      fetch: async (request: Request | string) => {
        served.push(new URL(typeof request === "string" ? request : request.url).pathname)
        return new Response(".ui-segs{}", { headers: { "content-type": "text/css" } })
      },
    },
  }
  const hits = new Map<string, number[]>()
  const bare = (path: string) => new Request(`https://pr-1-strm-dev.example.workers.dev${path}`)
  const css = await handlePrivate(bare(APP_CSS_PATH), env, { hits, limit: 1 })
  assert.equal(css.status, 200)
  assert.equal(css.headers.get("cache-control"), APP_CSS_CACHE)
  assert.equal(await css.text(), ".ui-segs{}")
  assert.deepEqual(served, [APP_CSS_PATH])
  // Not counted: with a limit of one, the stylesheet many times and then the room still pass.
  for (let i = 0; i < 5; i++) await handlePrivate(basic(APP_CSS_PATH), env, { hits, limit: 1 })
  assert.equal((await handlePrivate(bare("/_/usage/"), env, { hits, limit: 1 })).status, 401)
  assert.equal((await handlePrivate(basic("/_/usage/"), env, { hits, limit: 1 })).status, 200)
  // One page load is one count: the next is over a limit of one.
  const over = await handlePrivate(basic("/_/usage/"), env, { hits, limit: 1 })
  assert.equal(over.status, 429)
  assert.equal(over.headers.get("retry-after"), "60")
  assert.equal(await over.text(), TOO_MANY)
  // Anything else under /_/ is still behind the gate.
  assert.equal((await handlePrivate(bare("/_/app.css.map"), env)).status, 401)
  assert.equal(
    (
      await handlePrivate(
        new Request(`https://pr-1-strm-dev.example.workers.dev${APP_CSS_PATH}`, { method: "POST" }),
        env
      )
    ).status,
    401
  )
})
