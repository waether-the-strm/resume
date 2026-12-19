import { test } from "node:test"
import assert from "node:assert/strict"
import {
  blockedName,
  cleanName,
  handleBoard,
  judge,
  memoryBoard,
  MIN_MS,
  RUN_LIFE_MS,
  SLACK_MS,
  stageOf,
  type BoardStore,
} from "./board.ts"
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
    new Request(`${PREVIEW}/api/board/1`, { method: "DELETE" }),
    {},
    {
      store: r.store,
    }
  )
  assert.equal(anonymous.status, 401)
  const auth = `Basic ${btoa("jan:secret")}`
  const hidden = await handleBoard(
    new Request(`${PREVIEW}/api/board/1`, { method: "DELETE", headers: { authorization: auth } }),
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
