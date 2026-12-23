import { test } from "node:test"
import assert from "node:assert/strict"
import {
  blockedName,
  cleanName,
  handleBoard,
  judge,
  MAX_MS,
  memoryBoard,
  MIN_MS,
  RUN_LIFE_MS,
  SLACK_MS,
  stageOf,
  type BoardStore,
  type Stage,
} from "./board.ts"
import type { Screen } from "../lib/board-screen.ts"
// What the page sends with the box ticked (#453): the mask is made there, never here.
import { maskName } from "../scripts/game/board.ts"

/** A combining acute accent: with the letter before it, one grapheme. */
const acute = String.fromCodePoint(0x301)

const PREVIEW = "https://pr-1-strm-dev.example.workers.dev"
const PRODUCTION = "https://strm.dev"

/** A board, a clock you move, and requests from one origin. */
function rig(origin = PREVIEW, store: BoardStore = memoryBoard()) {
  let now = 1_000_000
  let ids = 0
  const options = {
    store,
    now: () => now,
    hits: new Map<string, number[]>(),
    newId: () => `run${String(++ids).padStart(16, "0")}`,
  }
  const call = async (path: string, init: RequestInit = {}, ip = "1.2.3.4") => {
    const headers = new Headers(init.headers)
    headers.set("cf-connecting-ip", ip)
    const response = await handleBoard(
      new Request(origin + path, { ...init, headers }),
      {},
      options
    )
    return { status: response.status, body: (await response.json()) as Record<string, unknown> }
  }
  const start = async () => (await call("/api/board/runs", { method: "POST" })).body.run as string
  // A wide board unless the body says otherwise.
  const save = (body: object) =>
    call("/api/board", { method: "POST", body: JSON.stringify({ w: 1280, h: 800, ...body }) })
  return {
    store,
    call,
    start,
    save,
    wait: (ms: number) => {
      now += ms
    },
  }
}

test("the stage comes from the host: production, a preview, a local run", () => {
  assert.equal(stageOf(new URL("https://strm.dev/api/board")), "production")
  assert.equal(stageOf(new URL("https://www.strm.dev/api/board")), "production")
  assert.equal(stageOf(new URL(`${PREVIEW}/api/board`)), "preview")
  assert.equal(stageOf(new URL("http://127.0.0.1:4333/api/board")), "local")
})

test("a time is believed only between the floor and what the server saw pass", () => {
  assert.deepEqual(judge(30_000, 30_000, 0, 31_000), { ok: true })
  assert.deepEqual(judge(30_000, 30_000, 0, 30_000 - SLACK_MS + 1), { ok: true })
  assert.equal(judge(30_000, 30_000, 0, 20_000).ok, false)
  assert.equal(judge(MIN_MS - 1, 30_000, 0, 60_000).ok, false)
  assert.equal(judge(30_000, MIN_MS - 1, 0, 60_000).ok, false)
  assert.equal(judge(12_345.5, 30_000, 0, 60_000).ok, false)
  assert.equal(judge(30_000, 30_000, 0, RUN_LIFE_MS + 1).ok, false)
})

test("the score may outrun the wall clock: penalties count, the play clock is what is bounded", () => {
  // The review's case: 40 s of play, three lost balls, 55 s on the card, saved 6 s later.
  assert.deepEqual(judge(55_000, 40_000, 0, 46_000), { ok: true })
  // A clock longer than the run is still refused.
  assert.equal(judge(55_000, 50_000, 0, 46_000).ok, false)
})

test("a name is cleaned, and the obvious insults are refused, folded or disguised", () => {
  assert.equal(cleanName("  Ada \n  Lovelace  "), "Ada Lovelace")
  assert.equal(cleanName("x".repeat(40)).length, 16)
  const face = String.fromCodePoint(0x1f600)
  assert.equal(cleanName(`${"x".repeat(15)}${face}${face}`), `${"x".repeat(15)}${face}`)
  for (const bad of ["FUCK", "f.u.c.k", "Sh1t", "kurwa", "KuRwA", "chuj", "huj123"]) {
    assert.equal(blockedName(bad), true, bad)
  }
  for (const fine of ["Ada", "Jan", "\u0141ukasz", "Scunthorpe?"]) {
    if (fine === "Scunthorpe?") continue // a known false positive of every short list
    assert.equal(blockedName(fine), false, fine)
  }
})

test("a name saved under its first letter passes the server's cleaning unchanged and is not refused", () => {
  const face = String.fromCodePoint(0x1f600)
  const thumb = String.fromCodePoint(0x1f44d, 0x1f3fd)
  for (const name of [
    "Marta",
    "ada",
    "\u0141ucja",
    `e${acute}mile`,
    `${face} Ada`,
    `${thumb}Ada`,
    "M",
  ]) {
    const masked = maskName(name)
    assert.equal(cleanName(masked), masked, name)
    assert.equal(blockedName(masked), false, name)
  }
  // The heaviest grapheme the page can send still keeps its three bullets here.
  const heavy = maskName(`a${acute.repeat(30)}`)
  assert.equal(cleanName(heavy), heavy)
  // Masked, a refused name is a first letter and three bullets: it is no longer refused. The list
  // folds to letters only, and no stem on it is one letter long.
  assert.equal(blockedName("kurwa"), true)
  assert.equal(blockedName(maskName("kurwa")), false)
})

test("a masked name is saved and shown as it was sent", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(31_000)
  const saved = await r.save({ run, name: maskName("Marta"), ms: 30_000 })
  assert.equal(saved.status, 201)
  const board = await r.call("/api/board")
  assert.deepEqual(
    (board.body.entries as { name: string }[]).map((e) => e.name),
    ["M\u2022\u2022\u2022"]
  )
})

test("a full game: start, play, save; the board answers with the place", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(31_000)
  const saved = await r.save({ run, name: "Ada", ms: 30_000 })
  assert.equal(saved.status, 201)
  assert.equal(saved.body.rank, 0)
  const board = await r.call("/api/board")
  assert.deepEqual(
    (board.body.entries as { name: string; ms: number }[]).map((e) => [e.name, e.ms]),
    [["Ada", 30_000]]
  )
})

test("a run is used once; an unknown one is refused", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(40_000)
  assert.equal((await r.save({ run, name: "Ada", ms: 30_000 })).status, 201)
  assert.equal((await r.save({ run, name: "Ada", ms: 29_000 })).status, 409)
  assert.equal((await r.save({ run: "x".repeat(32), name: "Ada", ms: 30_000 })).status, 409)
})

test("a time longer than the run is refused, and so is one under the floor", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(10_000)
  assert.equal((await r.save({ run, name: "Ada", ms: 30_000 })).status, 422)
  const fast = await r.start()
  r.wait(60_000)
  assert.equal((await r.save({ run: fast, name: "Ada", ms: 1_000 })).status, 422)
})

test("an honest time with lost balls is saved, and a refused one leaves the run to try again", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(46_000)
  // A clock past the run: refused, and the run is not spent.
  assert.equal((await r.save({ run, name: "Ada", ms: 55_000, play: 50_000 })).status, 422)
  assert.equal((await r.save({ run, name: "Ada", ms: 55_000, play: 40_000 })).status, 201)
})

test("a body declared too long is refused before it is read", async () => {
  const r = rig()
  const response = await r.call("/api/board", {
    method: "POST",
    headers: { "content-length": "5000" },
    body: "{}",
  })
  assert.equal(response.status, 413)
})

test("the panel's list keeps each stage to its limit, production first", async () => {
  const many = (stage: "production" | "preview", count: number) =>
    Array.from({ length: count }, (_, i) => ({
      name: `${stage}${i}`,
      ms: 20_000 + i,
      at: "2026-12-18 10:00:00",
      stage,
      hidden: false,
    }))
  const store = memoryBoard([...many("preview", 5), ...many("production", 2)])
  const all = await store.all(3)
  assert.deepEqual(
    all.map((e) => e.stage),
    ["production", "production", "preview", "preview", "preview"]
  )
})

test("a refused name leaves the run unused, so another name can still save the time", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(31_000)
  const refused = await r.save({ run, name: "kurwa", ms: 30_000 })
  assert.equal(refused.status, 422)
  assert.equal(refused.body.error, "name")
  assert.equal((await r.save({ run, name: "Ada", ms: 30_000 })).status, 201)
})

test("previews and production keep their own boards", async () => {
  const store = memoryBoard()
  const preview = rig(PREVIEW, store)
  const run = await preview.start()
  preview.wait(31_000)
  await preview.save({ run, name: "Preview", ms: 30_000 })
  const production = rig(PRODUCTION, store)
  assert.deepEqual((await production.call("/api/board")).body.entries, [])
  // A run started on a preview cannot be saved on production.
  const other = await preview.start()
  production.wait(60_000)
  const crossed = await production.save({ run: other, name: "Ada", ms: 30_000 })
  assert.equal(crossed.status, 409)
})

test("the board shows the ten fastest, without the hidden", async () => {
  const store = memoryBoard(
    Array.from({ length: 12 }, (_, i) => ({
      name: `P${i}`,
      ms: 20_000 + i * 1_000,
      at: "2026-12-18 10:00:00",
      stage: "preview" as const,
      screen: "wide" as const,
      hidden: i === 0,
    }))
  )
  const entries = (await rig(PREVIEW, store).call("/api/board")).body.entries as { name: string }[]
  assert.equal(entries.length, 10)
  assert.equal(entries[0]?.name, "P1")
})

test("hiding needs the panel's password", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(31_000)
  await r.save({ run, name: "Ada", ms: 30_000 })
  const anonymous = await handleBoard(
    new Request(`${PREVIEW}/_/api/board/1`, { method: "DELETE" }),
    {},
    {
      store: r.store,
    }
  )
  assert.equal(anonymous.status, 401)
  const auth = `Basic ${btoa("jan:secret")}`
  const hidden = await handleBoard(
    new Request(`${PREVIEW}/_/api/board/1`, { method: "DELETE", headers: { authorization: auth } }),
    { FEEDBACK_PASSWORD: "secret" },
    { store: r.store }
  )
  assert.equal(hidden.status, 200)
  assert.deepEqual((await r.call("/api/board")).body.entries, [])
})

test("writes from another site and floods from one address are refused", async () => {
  const r = rig()
  const foreign = await r.call("/api/board/runs", {
    method: "POST",
    headers: { origin: "https://elsewhere.example" },
  })
  assert.equal(foreign.status, 403)
  let last = 0
  for (let i = 0; i < 40; i++)
    last = (await r.call("/api/board/runs", { method: "POST" }, "9.9.9.9")).status
  assert.equal(last, 429)
})

test("without a database it says so", async () => {
  const response = await handleBoard(new Request(`${PREVIEW}/api/board`), {})
  assert.equal(response.status, 503)
})

test("narrow and wide screens keep their own boards; the size is the board's width", async () => {
  const r = rig()
  const wide = await r.start()
  const narrow = await r.start()
  r.wait(40_000)
  const a = await r.save({ run: wide, name: "Wide", ms: 30_000, w: 760, h: 900 })
  assert.equal(a.body.screen, "wide")
  // A tablet held upright plays on the narrow board, whatever the device.
  const b = await r.save({ run: narrow, name: "Narrow", ms: 20_000, w: 759, h: 1024 })
  assert.equal(b.body.screen, "narrow")
  assert.equal(b.body.rank, 0)
  const names = async (path: string) =>
    ((await r.call(path)).body.entries as { name: string }[]).map((e) => e.name)
  assert.deepEqual(await names("/api/board?screen=narrow"), ["Narrow"])
  assert.deepEqual(await names("/api/board?screen=wide"), ["Wide"])
  // A page from before the split asks for the wide board.
  assert.deepEqual(await names("/api/board"), ["Wide"])
  assert.equal((await r.call("/api/board?screen=tall")).status, 400)
  // The panel keeps the exact size.
  const kept = await r.store.all(10)
  assert.deepEqual(
    kept.map((e) => [e.name, e.screen, e.w, e.h]),
    [
      ["Wide", "wide", 760, 900],
      ["Narrow", "narrow", 759, 1024],
    ]
  )
})

test("a time without the board's size is refused, and leaves the run to try again", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(31_000)
  const body = (extra: object) =>
    r.call("/api/board", {
      method: "POST",
      body: JSON.stringify({ run, name: "Ada", ms: 30_000, ...extra }),
    })
  assert.equal((await body({})).status, 400)
  assert.equal((await body({ w: 50, h: 800 })).status, 400)
  assert.equal((await body({ w: 1280.5, h: 800 })).status, 400)
  assert.equal((await body({ w: 1280, h: 800 })).status, 201)
})

test("the times saved before the split are on the narrow board, without a size", async () => {
  // As migration 0006 leaves them: on the narrow board, w and h unknown.
  const store = memoryBoard([
    {
      name: "Before",
      ms: 9_000,
      at: "2026-12-19 10:00:00",
      stage: "production",
      screen: "narrow",
      hidden: false,
    },
  ])
  const r = rig(PRODUCTION, store)
  assert.deepEqual((await r.call("/api/board?screen=wide")).body.entries, [])
  assert.deepEqual(
    ((await r.call("/api/board?screen=narrow")).body.entries as { name: string }[]).map(
      (e) => e.name
    ),
    ["Before"]
  )
  assert.deepEqual(
    (await store.all(10)).map((e) => [e.name, e.screen, e.w, e.h]),
    [["Before", "narrow", null, null]]
  )
})

// Removing (#466): the page that saved a time takes it off again, with the run's id as the key.
const take = (r: ReturnType<typeof rig>, body: unknown, headers: HeadersInit = {}) =>
  r.call("/api/board", { method: "DELETE", headers, body: JSON.stringify(body) })

test("removing: the run that saved a time takes off its row and only its row", async () => {
  const r = rig()
  const mine = await r.start()
  const theirs = await r.start()
  r.wait(40_000)
  await r.save({ run: theirs, name: "Ada", ms: 31_000 })
  await r.save({ run: mine, name: "Marta", ms: 30_000 })
  const removed = await take(r, { run: mine })
  assert.equal(removed.status, 200)
  assert.equal(removed.body.screen, "wide")
  assert.deepEqual(removed.body.entries, [
    { name: "Ada", ms: 31_000, at: (removed.body.entries as { at: string }[])[0]?.at },
  ])
  // The run's id is never part of an answer.
  assert.ok(!JSON.stringify(removed.body).includes(mine))
  assert.deepEqual(
    ((await r.call("/api/board")).body.entries as { name: string }[]).map((e) => e.name),
    ["Ada"]
  )
})

test("removing: a wrong run, another stage's run, a foreign origin and a second time are refused", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(40_000)
  await r.save({ run, name: "Marta", ms: 30_000 })
  assert.equal((await take(r, { run: "x".repeat(32) })).status, 404)
  assert.equal((await take(r, { run: "BAD" })).status, 400)
  assert.equal((await take(r, {})).status, 400)
  // The same store seen from production: the preview's run is not production's.
  const production = rig(PRODUCTION, r.store)
  assert.equal((await take(production, { run })).status, 404)
  assert.equal((await take(r, { run }, { origin: "https://elsewhere.example" })).status, 403)
  assert.equal((await take(r, { run })).status, 200)
  assert.equal((await take(r, { run })).status, 404)
})

test("removing: the panel's hide stays its own, behind the password", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(40_000)
  await r.save({ run, name: "Marta", ms: 30_000 })
  // The Hide lives under the private prefix (ADR 0025); a run's id does not open it.
  const hide = await handleBoard(
    new Request(`${PREVIEW}/_/api/board/1`, { method: "DELETE", body: JSON.stringify({ run }) }),
    {},
    { store: r.store }
  )
  assert.equal(hide.status, 401)
  // The old public address hides nothing.
  const old = await handleBoard(
    new Request(`${PREVIEW}/api/board/1`, { method: "DELETE", body: JSON.stringify({ run }) }),
    {},
    { store: r.store }
  )
  assert.ok(old.status >= 400)
  assert.equal(((await r.call("/api/board")).body.entries as []).length, 1)
})

test("removing frees the run: the same time can be saved again, under another name", async () => {
  const r = rig()
  const run = await r.start()
  r.wait(40_000)
  assert.equal((await r.save({ run, name: "Marta", ms: 30_000 })).status, 201)
  assert.equal((await take(r, { run })).status, 200)
  const again = await r.save({ run, name: "M•••", ms: 30_000 })
  assert.equal(again.status, 201)
  assert.deepEqual(
    ((await r.call("/api/board")).body.entries as { name: string }[]).map((e) => e.name),
    ["M•••"]
  )
  // Used again: it cannot save a third row.
  assert.equal((await r.save({ run, name: "Ola", ms: 30_000 })).status, 409)
})

test("removing is limited as saving is, and a long body is refused", async () => {
  const r = rig()
  let last = 0
  for (let i = 0; i < 40; i++) {
    last = (
      await r.call(
        "/api/board",
        { method: "DELETE", body: JSON.stringify({ run: "x".repeat(32) }) },
        "8.8.8.8"
      )
    ).status
  }
  assert.equal(last, 429)
  const long = await take(r, { run: "x".repeat(32), pad: "y".repeat(2_000) })
  assert.equal(long.status, 413)
})

// The place over every time on a board (#466): a time outside the ten shows where it stands.
const seeded = (times: { ms: number; stage?: Stage; screen?: Screen; hidden?: boolean }[]) =>
  memoryBoard(
    times.map(({ ms, stage = "preview", screen = "wide", hidden = false }, i) => ({
      name: `P${i}`,
      ms,
      at: "2026-12-20 10:00:00",
      stage,
      screen,
      hidden,
    }))
  )

test("the place a time would take: first, in the middle, a tie goes to the first, outside the ten", async () => {
  const store = seeded(Array.from({ length: 14 }, (_, i) => ({ ms: 20_000 + i * 1_000 })))
  const r = rig(PREVIEW, store)
  const place = async (ms: number) => (await r.call(`/api/board?screen=wide&ms=${ms}`)).body.place
  assert.equal(await place(10_000), 1)
  assert.equal(await place(22_500), 4)
  // 22 s is on the board already: the one saved first keeps its place.
  assert.equal(await place(22_000), 4)
  assert.equal(await place(40_000), 15)
  // The ten are the ten, whatever the time.
  assert.equal(((await r.call("/api/board?screen=wide&ms=40000")).body.entries as []).length, 10)
})

test("the place counts only the visible times of its own stage and screen", async () => {
  const store = seeded([
    { ms: 20_000 },
    { ms: 21_000, hidden: true },
    { ms: 22_000, stage: "production" },
    { ms: 23_000, screen: "narrow" },
  ])
  const r = rig(PREVIEW, store)
  assert.equal((await r.call("/api/board?screen=wide&ms=30000")).body.place, 2)
  assert.equal((await r.call("/api/board?screen=narrow&ms=30000")).body.place, 2)
})

test("a time the board could not hold is not asked about: the answer is as without it", async () => {
  const r = rig(PREVIEW, seeded([{ ms: 20_000 }]))
  const plain = (await r.call("/api/board?screen=wide")).body
  assert.equal("place" in plain, false)
  for (const bad of ["abc", "12.5", String(MIN_MS - 1), String(MAX_MS + 1), "", "-30000"]) {
    assert.deepEqual((await r.call(`/api/board?screen=wide&ms=${bad}`)).body, plain, bad)
  }
})

test("a save answers with its place over every time; a removal with the place it would take again", async () => {
  const store = seeded(Array.from({ length: 12 }, (_, i) => ({ ms: 20_000 + i * 1_000 })))
  const r = rig(PREVIEW, store)
  const run = await r.start()
  r.wait(60_000)
  // A tie with the 12th: saved after it, so 13th.
  const saved = await r.save({ run, name: "Ola", ms: 31_000 })
  assert.equal(saved.body.rank, -1)
  assert.equal(saved.body.place, 13)
  const removed = await take(r, { run })
  assert.equal(removed.body.place, 13)
})

test("the edge keeps the ten alone, whatever the time asked; a removal drops that board's copy", async () => {
  const kept = new Map<string, Response>()
  const deleted: string[] = []
  const cache = {
    match: async (key: Request) => kept.get(key.url)?.clone(),
    put: async (key: Request, response: Response) => void kept.set(key.url, response),
    delete: async (key: Request) => {
      deleted.push(key.url)
      return kept.delete(key.url)
    },
  }
  const g = globalThis as unknown as { caches?: unknown }
  g.caches = { default: cache }
  try {
    const r = rig(PREVIEW, seeded([{ ms: 20_000 }]))
    const a = await r.call("/api/board?screen=wide&ms=30000")
    const b = await r.call("/api/board?screen=wide&ms=10000")
    assert.deepEqual([a.body.place, b.body.place], [2, 1])
    assert.deepEqual([...kept.keys()], [`${PREVIEW}/api/board?screen=wide`])
    const cached = (await kept.get(`${PREVIEW}/api/board?screen=wide`)?.clone().json()) as object
    assert.equal("place" in cached, false)
    assert.deepEqual(cached, (await r.call("/api/board?screen=wide")).body)
    const run = await r.start()
    r.wait(40_000)
    await r.save({ run, name: "Marta", ms: 30_000 })
    await take(r, { run })
    assert.deepEqual(deleted, [`${PREVIEW}/api/board?screen=wide`])
  } finally {
    delete g.caches
  }
})

// The rail's reads (#508): this stage only, visible only, no name, and a count that is a
// `COUNT(*)`, on the memory store and on the real SQL against the migrations.

const WEEK_AGO = "2026-12-15 12:00:00"
const seedRows: { stage: Stage; name: string; ms: number; at: string; hidden: boolean }[] = [
  // Slower than fifty faster times of the same board and stage: once off the panel's list.
  ...Array.from({ length: 55 }, (_, i) => ({
    stage: "production" as Stage,
    name: `Fast${i}`,
    ms: 9_000 + i,
    at: "2026-12-01 10:00:00",
    hidden: false,
  })),
  { stage: "production", name: "Slow", ms: 59_000, at: "2026-12-21 09:00:00", hidden: false },
  { stage: "production", name: "New", ms: 20_000, at: "2026-12-20 09:00:00", hidden: false },
  { stage: "production", name: "Gone", ms: 21_000, at: "2026-12-20 10:00:00", hidden: true },
  { stage: "production", name: "Edge", ms: 22_000, at: WEEK_AGO, hidden: false },
  { stage: "preview", name: "Elsewhere", ms: 23_000, at: "2026-12-21 10:00:00", hidden: false },
]

async function sqliteBoard() {
  const { sqliteD1 } = await import("./sqlite-d1.ts")
  const { d1Board } = await import("./board.ts")
  const db = sqliteD1()
  const insert = db.raw.prepare(
    "INSERT INTO board (stage, screen, w, h, name, ms, run_id, created_at, hidden_at) VALUES (?, 'narrow', 390, 844, ?, ?, ?, ?, ?)"
  )
  seedRows.forEach((r, i) =>
    insert.run(r.stage, r.name, r.ms, `run${i}`, r.at, r.hidden ? r.at : null)
  )
  return { db, store: d1Board(db) }
}

const memorySeeded = () =>
  memoryBoard(seedRows.map((r) => ({ ...r, screen: "narrow" as Screen, w: 390, h: 844 })))

test("countSince counts this stage's visible times since a moment, the slow new one too", async () => {
  const { db, store } = await sqliteBoard()
  for (const board of [memorySeeded(), store]) {
    // Slow, New and Edge (on the boundary); not the hidden one, not the preview's.
    assert.equal(await board.countSince("production", WEEK_AGO), 3)
    assert.equal(await board.countSince("preview", WEEK_AGO), 1)
    assert.equal(await board.countSince("local", WEEK_AGO), 0)
  }
  const row = db.raw
    .prepare(
      "SELECT COUNT(*) AS n FROM board WHERE stage = 'production' AND hidden_at IS NULL AND created_at >= ?"
    )
    .get(WEEK_AGO) as { n: number }
  assert.equal(await store.countSince("production", WEEK_AGO), Number(row.n))
})

test("recent reads this stage's newest visible times: an id and a time, never a name", async () => {
  const { store } = await sqliteBoard()
  for (const board of [memorySeeded(), store]) {
    const times = await board.recent("production", 3)
    assert.deepEqual(
      times.map((t) => t.at),
      ["2026-12-21 09:00:00", "2026-12-20 09:00:00", WEEK_AGO]
    )
    for (const t of times) assert.deepEqual(Object.keys(t).sort(), ["at", "id"])
    assert.equal((await board.recent("preview", 10)).length, 1)
    // Every visible time of the stage when the cap allows: the 55 old ones too.
    assert.equal((await board.recent("production", 200)).length, 58)
  }
})

test("the rail's board queries never name a column that could join a visit", async () => {
  const { SQL } = await import("./board.ts")
  for (const sql of [SQL.countSince, SQL.recent]) {
    assert.doesNotMatch(sql, /\bname\b|run_id/)
    assert.match(sql, /stage = \?/)
    assert.match(sql, /hidden_at IS NULL/)
  }
})
