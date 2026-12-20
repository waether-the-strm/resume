import { test } from "node:test"
import assert from "node:assert/strict"
import { PARAMS } from "./params.ts"
import {
  cleanName,
  insert,
  localBoard,
  MASK,
  maskName,
  NAME_MAX,
  placeOf,
  remoteBoard,
  type Entry,
  type NewEntry,
} from "./board.ts"
import {
  aim,
  ballRadius,
  create,
  rescale,
  seeded,
  speedOf,
  step,
  timeOf,
  type BrickSpec,
  type GameEvent,
  type Input,
  type State,
} from "./sim.ts"

const W = 1280
const H = 800
const idle: Input = { dir: 0, launch: false }

// A row of words across the top, like the cover's line.
const row = (n: number, y = 200, h = 30): BrickSpec[] =>
  Array.from({ length: n }, (_, i) => ({
    rect: { x: 100 + i * 110, y, w: 100, h },
    letters: 4,
  }))

const game = (bricks: BrickSpec[], seed = 1): State =>
  create({ width: W, height: H, bricks, paddle: { w: 220, h: 44 }, random: seeded(seed) })

/** Plays with a paddle that never misses, for at most `seconds`. */
function autoplay(s: State, seconds: number): GameEvent[] {
  const events: GameEvent[] = []
  const dt = 1 / 60
  for (let t = 0; t < seconds && !s.done; t += dt) {
    events.push(...step(s, dt, { dir: 0, launch: true, target: aim(s) }))
  }
  return events
}

test("the ball waits on the paddle and the clock waits with it", () => {
  const s = game(row(3))
  for (let i = 0; i < 120; i++) step(s, 1 / 60, idle)
  assert.equal(s.ball.stuck, true)
  assert.equal(s.clock, 0)
  assert.ok(Math.abs(s.ball.x - s.paddle.x) < 1e-9)
  assert.ok(s.ball.y < s.paddle.y - s.paddle.h / 2)
})

test("a launch starts the clock and sends the ball up at its speed", () => {
  const s = game(row(3))
  const events = step(s, 1 / 60, { dir: 0, launch: true })
  assert.deepEqual(events[0], { type: "launch" })
  assert.ok(s.ball.vy < 0)
  assert.ok(Math.abs(Math.hypot(s.ball.vx, s.ball.vy) - speedOf(s)) < 1e-6)
  assert.ok(s.clock > 0)
})

test("the same seed plays the same game", () => {
  const a = game(row(8), 7)
  const b = game(row(8), 7)
  autoplay(a, 30)
  autoplay(b, 30)
  assert.equal(a.clock, b.clock)
  assert.deepEqual(a.bricks, b.bricks)
})

test("a perfect player frees every letter and the win names the time", () => {
  const s = game(row(10))
  const events = autoplay(s, 300)
  assert.equal(s.done, true)
  assert.equal(s.freed, s.letters)
  assert.equal(s.freed, 40)
  const win = events.find((e) => e.type === "win")
  assert.ok(win && win.type === "win")
  assert.equal(win.time, timeOf(s))
  assert.equal(events.filter((e) => e.type === "break").length, 10)
  assert.equal(events.filter((e) => e.type === "miss").length, 0)
})

test("the time on the card is the score that stays: nothing is caught after the win", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = game(row(10), seed)
    const events = autoplay(s, 300)
    const win = events.find((e) => e.type === "win")
    assert.ok(win && win.type === "win")
    assert.equal(win.time, timeOf(s), `seed ${seed}`)
  }
})

test("each bounce off the paddle says where it was struck, for the rubber and the boing", () => {
  const s = game(row(10))
  const events = autoplay(s, 300)
  const bounces = events.filter((e) => e.type === "paddle")
  assert.ok(bounces.length > 0)
  for (const e of bounces) {
    assert.ok(e.type === "paddle" && e.off >= -1 && e.off <= 1)
  }
})

test("a tall word takes two hits, a short one one", () => {
  const s = game([
    { rect: { x: 600, y: 100, w: 100, h: PARAMS.bigHeight }, letters: 3 },
    { rect: { x: 100, y: 300, w: 100, h: 20 }, letters: 2 },
  ])
  assert.deepEqual(
    s.bricks.map((b) => b.hits),
    [2, 1]
  )
})

test("a lost ball costs the penalty and comes back to the paddle", () => {
  const s = game(row(3))
  step(s, 1 / 60, { dir: 0, launch: true })
  // Move the paddle away from wherever the ball will come down, and wait.
  let missed = false
  for (let i = 0; i < 60 * 20 && !missed; i++) {
    const far = s.ball.x < W / 2 ? W : 0
    missed = step(s, 1 / 60, { dir: 0, launch: false, target: far }).some((e) => e.type === "miss")
  }
  assert.ok(missed)
  assert.equal(s.penalty, PARAMS.missPenalty)
  assert.equal(s.ball.stuck, true)
  assert.ok(timeOf(s) >= PARAMS.missPenalty)
})

test("the ball never leaves the board and never goes flat", () => {
  const s = game(row(10), 3)
  const r = ballRadius(s)
  step(s, 1 / 60, { dir: 0, launch: true })
  for (let i = 0; i < 60 * 60 && !s.done; i++) {
    step(s, 1 / 60, { dir: 0, launch: true, target: aim(s) })
    assert.ok(s.ball.x >= r - 1e-6 && s.ball.x <= W - r + 1e-6)
    assert.ok(s.ball.y >= r - 1e-6)
    if (!s.ball.stuck) {
      assert.ok(Math.abs(s.ball.vy) >= PARAMS.minRise * speedOf(s) - 1e-6)
    }
  }
})

test("crumbs: a caught time crumb takes seconds off, a wide one widens the paddle", () => {
  const s = game(row(1))
  s.started = true
  s.clock = 10
  s.crumbs.push({ x: s.paddle.x, y: s.paddle.y - 30, kind: "time", alive: true })
  s.crumbs.push({ x: s.paddle.x, y: s.paddle.y - 30, kind: "wide", alive: true })
  const events = step(s, 0.1, idle)
  assert.deepEqual(
    events.filter((e) => e.type === "catch"),
    [
      { type: "catch", kind: "time" },
      { type: "catch", kind: "wide" },
    ]
  )
  assert.equal(s.bonus, PARAMS.timeBonus)
  assert.ok(s.wideUntil > s.clock)
})

test("the paddle stays on the board", () => {
  const s = game(row(1))
  step(s, 1 / 60, { dir: 0, launch: false, target: -500 })
  assert.equal(s.paddle.x, s.paddle.w / 2)
  for (let i = 0; i < 300; i++) step(s, 1 / 60, { dir: 1, launch: false })
  assert.equal(s.paddle.x, W - s.paddle.w / 2)
})

test("a resize moves the bricks and keeps the paddle at the bottom", () => {
  const s = game(row(2))
  rescale(s, 390, 844)
  const first = s.bricks[0]
  assert.ok(first)
  assert.ok(Math.abs(first.rect.x - (100 * 390) / W) < 1e-9)
  assert.ok(Math.abs(first.rect.y - (200 * 844) / H) < 1e-9)
  assert.ok(s.paddle.y > 844 * 0.8)
})

test("no words is a game already won", () => {
  assert.equal(game([]).done, true)
})

/** A combining acute accent: with the letter before it, one grapheme. */
const acute = String.fromCodePoint(0x301)
const entry = (name: string, ms: number, w = 1280): NewEntry => ({
  name,
  ms,
  at: "2026-12-18T12:00:00Z",
  w,
  h: 800,
})

test("the board keeps the ten fastest, and a tie goes to the first", () => {
  let entries: Entry[] = []
  for (let i = 0; i < 12; i++) entries = insert(entries, entry(`p${i}`, 1000 * (12 - i))).entries
  assert.equal(entries.length, 10)
  assert.equal(entries[0]?.ms, 1000)
  const tie = insert(entries, entry("late", 1000))
  assert.equal(tie.rank, 1)
  assert.equal(insert(entries, entry("slow", 99_000)).rank, -1)
})

test("a name is trimmed and cut", () => {
  assert.equal(cleanName("  Ada   Lovelace  "), "Ada Lovelace")
  assert.equal(cleanName("x".repeat(40)).length, 16)
})

test("a name loses control and format characters, and is cut between code points", () => {
  const zeroWidth = String.fromCodePoint(0x200b)
  const override = String.fromCodePoint(0x202e)
  const face = String.fromCodePoint(0x1f600)
  assert.equal(cleanName(zeroWidth + zeroWidth), "")
  assert.equal(cleanName(`${override}Ada`), "Ada")
  assert.equal(cleanName(`${"x".repeat(15)}${face}${face}`), `${"x".repeat(15)}${face}`)
})

test("a name saved under its first letter: the first grapheme as typed, then three bullets", () => {
  const face = String.fromCodePoint(0x1f600)
  const thumb = String.fromCodePoint(0x1f44d, 0x1f3fd) // a thumb with a skin tone: one grapheme
  assert.equal(MASK, "\u2022\u2022\u2022")
  assert.equal(maskName("Marta"), "M\u2022\u2022\u2022")
  assert.equal(maskName("ada"), "a\u2022\u2022\u2022", "no change of case")
  assert.equal(maskName("\u0141ucja"), "\u0141\u2022\u2022\u2022")
  // A letter with a combining accent is one grapheme: kept whole.
  assert.equal(maskName(`e${acute}mile`), `e${acute}\u2022\u2022\u2022`)
  assert.equal(maskName(`${face} Ada`), `${face}\u2022\u2022\u2022`)
  assert.equal(maskName(`${thumb}Ada`), `${thumb}\u2022\u2022\u2022`)
  assert.equal(maskName("M"), "M\u2022\u2022\u2022", "three bullets, whatever the length")
  assert.equal(maskName("x".repeat(40)), "x\u2022\u2022\u2022")
  assert.equal(maskName("   Marta   Ada  "), "M\u2022\u2022\u2022", "spaces first are cleaned")
  assert.equal(maskName("   "), "", "a name that cleans to nothing is nothing")
  assert.equal(maskName(String.fromCodePoint(0x200b)), "")
  // A masked name is kept as it is by the page's own cleaning.
  assert.equal(cleanName(maskName("Marta")), maskName("Marta"))
})

test("a masked name never grows past the longest name, so nothing cuts its bullets", () => {
  // One grapheme of many marks: cut so the bullets still fit.
  const heavy = `a${acute.repeat(30)}`
  const masked = maskName(heavy)
  assert.ok(masked.endsWith(MASK))
  assert.ok([...masked].length <= NAME_MAX)
})

test("the local board keeps a masked name as it is", async () => {
  const board = localBoard(undefined)
  const { entries, rank } = await board.add(entry(maskName("Marta"), 30_000))
  assert.equal(rank, 0)
  assert.equal(entries[0]?.name, "M\u2022\u2022\u2022")
})

test("the local board keeps a time this visit when the storage will not write", async () => {
  const store = {
    getItem: () => null,
    setItem: () => {
      throw new Error("full")
    },
  }
  const board = localBoard(store)
  await board.add(entry("Ada", 30_000))
  assert.equal((await board.top("wide")).length, 1)
  const { entries } = await board.add(entry("Jan", 20_000))
  assert.deepEqual(
    entries.map((e) => e.name),
    ["Jan", "Ada"]
  )
})

test("the local board survives bad storage", async () => {
  const items = new Map<string, string>([["strm-play-board-wide", "{not json"]])
  const store = {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
  }
  const board = localBoard(store)
  assert.deepEqual(await board.top("wide"), [])
  const { rank } = await board.add(entry("Jan", 4200))
  assert.equal(rank, 0)
  assert.equal((await localBoard(store).top("wide"))[0]?.name, "Jan")
  const none = localBoard(undefined)
  await none.add(entry("Ada", 1))
  assert.equal((await none.top("wide")).length, 1)
})

test("this browser keeps a board for narrow screens and one for wide", async () => {
  const items = new Map<string, string>()
  const store = {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
  }
  const board = localBoard(store)
  await board.add(entry("Phone", 9_000, 390))
  await board.add(entry("Desk", 30_000, 1440))
  assert.deepEqual(
    (await board.top("narrow")).map((e) => e.name),
    ["Phone"]
  )
  assert.deepEqual(
    (await board.top("wide")).map((e) => e.name),
    ["Desk"]
  )
  assert.deepEqual([...items.keys()].sort(), ["strm-play-board-narrow", "strm-play-board-wide"])
})

test("this browser's times from before the split are on its narrow board", async () => {
  const before = [{ name: "Old", ms: 9_000, at: "2026-12-19T10:00:00Z" }]
  const items = new Map<string, string>([["strm-play-board", JSON.stringify(before)]])
  const store = {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
  }
  const board = localBoard(store)
  assert.deepEqual(
    (await board.top("narrow")).map((e) => e.name),
    ["Old"]
  )
  assert.deepEqual(await board.top("wide"), [])
  await board.add(entry("New", 12_000, 390))
  assert.deepEqual(
    (await localBoard(store).top("narrow")).map((e) => e.name),
    ["Old", "New"]
  )
})

// The shared board's client (board.ts, remoteBoard): it talks to the Worker and falls back to
// this browser's board.
const shared = (routes: Record<string, (init?: RequestInit) => Response>) => {
  const calls: string[] = []
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url}`)
    const route = routes[`${init?.method ?? "GET"} ${url}`]
    if (!route) throw new Error("offline")
    return route(init)
  }
  return { calls, fetcher }
}
const reply = (status: number, body: unknown) => () =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
const scored = (name: string, ms: number): NewEntry => ({
  name,
  ms,
  at: "2026-12-18 10:00:00",
  w: 1280,
  h: 800,
})

test("the shared board: a started game is saved with its run and comes back with its place", async () => {
  const { calls, fetcher } = shared({
    "POST /api/board/runs": reply(201, { run: "r".repeat(32) }),
    "GET /api/board?screen=wide": reply(200, { entries: [] }),
    "POST /api/board": (init) => {
      assert.equal(JSON.parse(String(init?.body)).run, "r".repeat(32))
      return reply(201, { entries: [scored("Ada", 30_000)], rank: 0 })()
    },
  })
  const board = remoteBoard(fetcher, localBoard(undefined))
  board.start?.()
  assert.deepEqual(await board.top("wide"), [])
  const added = await board.add(scored("Ada", 30_000))
  assert.equal(added.rank, 0)
  assert.equal(board.shared?.(), true)
  assert.deepEqual(calls, ["POST /api/board/runs", "GET /api/board?screen=wide", "POST /api/board"])
})

test("the shared board: offline, this browser keeps the time", async () => {
  const { fetcher } = shared({})
  const board = remoteBoard(fetcher, localBoard(undefined))
  board.start?.()
  assert.deepEqual(await board.top("wide"), [])
  assert.equal(board.shared?.(), false)
  const added = await board.add(scored("Ada", 30_000))
  assert.deepEqual(
    added.entries.map((e) => e.name),
    ["Ada"]
  )
})

test("the shared board: a refused name asks for another; a refused time is kept here", async () => {
  const names = shared({
    "POST /api/board/runs": reply(201, { run: "r".repeat(32) }),
    "GET /api/board?screen=wide": reply(200, { entries: [] }),
    "POST /api/board": reply(422, { error: "name" }),
  })
  const a = remoteBoard(names.fetcher, localBoard(undefined))
  a.start?.()
  assert.equal((await a.add(scored("x", 30_000))).refused, "name")
  assert.equal(a.shared?.(), true)
  const times = shared({
    "POST /api/board/runs": reply(201, { run: "r".repeat(32) }),
    "POST /api/board": reply(422, { error: "time" }),
  })
  const b = remoteBoard(times.fetcher, localBoard(undefined))
  b.start?.()
  const kept = await b.add(scored("Ada", 30_000))
  assert.equal(kept.refused, "time")
  assert.deepEqual(
    kept.entries.map((e) => e.name),
    ["Ada"]
  )
  assert.equal(b.shared?.(), false)
})

test("the shared board: a failed read falls back for that read only; the save still goes to the server", async () => {
  let reads = 0
  const { calls, fetcher } = shared({
    "POST /api/board/runs": reply(201, { run: "r".repeat(32) }),
    "GET /api/board?screen=wide": () => {
      reads += 1
      if (reads === 1) throw new Error("timed out")
      return reply(200, { entries: [scored("Grace", 20_000)] })()
    },
    "POST /api/board": reply(201, { entries: [scored("Ada", 30_000)], rank: 0 }),
  })
  const board = remoteBoard(fetcher, localBoard(undefined))
  board.start?.()
  assert.deepEqual(await board.top("wide"), [])
  assert.equal(board.shared?.(), false)
  const added = await board.add(scored("Ada", 30_000))
  assert.equal(added.refused, undefined)
  assert.equal(added.rank, 0)
  assert.equal(board.shared?.(), true)
  assert.deepEqual(
    (await board.top("wide")).map((e) => e.name),
    ["Grace"]
  )
  assert.deepEqual(calls, [
    "POST /api/board/runs",
    "GET /api/board?screen=wide",
    "POST /api/board",
    "GET /api/board?screen=wide",
  ])
})

test("the shared board: a failed save hands the rest of the visit to this browser", async () => {
  const { calls, fetcher } = shared({
    "POST /api/board/runs": reply(201, { run: "r".repeat(32) }),
    "GET /api/board?screen=wide": reply(200, { entries: [] }),
    "POST /api/board": reply(503, {}),
  })
  const board = remoteBoard(fetcher, localBoard(undefined))
  board.start?.()
  await board.add(scored("Ada", 30_000))
  assert.equal(board.shared?.(), false)
  board.start?.()
  assert.deepEqual(
    (await board.top("wide")).map((e) => e.name),
    ["Ada"]
  )
  assert.deepEqual(calls, ["POST /api/board/runs", "POST /api/board"])
})

test("the shared board: the size goes with the time, and a narrow board is read for narrow", async () => {
  const { calls, fetcher } = shared({
    "POST /api/board/runs": reply(201, { run: "r".repeat(32) }),
    "GET /api/board?screen=narrow": reply(200, { entries: [] }),
    "POST /api/board": (init) => {
      const body = JSON.parse(String(init?.body))
      assert.deepEqual([body.w, body.h], [390, 800])
      return reply(422, { error: "name" })()
    },
  })
  const board = remoteBoard(fetcher, localBoard(undefined))
  board.start?.()
  assert.equal((await board.add(entry("x", 30_000, 390))).refused, "name")
  assert.deepEqual(calls, [
    "POST /api/board/runs",
    "POST /api/board",
    "GET /api/board?screen=narrow",
  ])
})

test("the place a time would take: by the rule of insert, a tie to the first, -1 after the ten", () => {
  const board = (n: number): Entry[] =>
    Array.from({ length: n }, (_, i) => entry(`p${i}`, 20_000 + i * 1_000))
  assert.equal(placeOf([], 30_000), 0)
  assert.equal(placeOf(board(2), 10_000), 0)
  assert.equal(placeOf(board(2), 20_500), 1)
  assert.equal(placeOf(board(2), 21_000), 2, "a tie goes to the time set first")
  assert.equal(placeOf(board(2), 90_000), 2)
  assert.equal(placeOf(board(10), 28_500), 9)
  assert.equal(placeOf(board(10), 29_000), -1)
})

// Removing (#466): the page takes off the time it saved last in this game.
test("this browser's board takes off the entry it added last, and only that one", async () => {
  const board = localBoard(undefined)
  await board.add(entry("Ada", 30_000))
  await board.add(entry("Marta", 30_000))
  const after = await board.remove?.()
  assert.deepEqual(
    after?.entries.map((e) => e.name),
    ["Ada"]
  )
  assert.equal(after?.place, undefined, "this browser keeps only the ten: no place")
  assert.deepEqual(
    (await board.top("wide")).map((e) => e.name),
    ["Ada"]
  )
  // Nothing more of this page's to take off.
  assert.equal(await board.remove?.(), null)
})

test("the shared board: the card's read carries the time and its place; without the server, no place", async () => {
  const { calls, fetcher } = shared({
    "GET /api/board?screen=wide&ms=42400": reply(200, { entries: [], place: 127 }),
  })
  const board = remoteBoard(fetcher, localBoard(undefined))
  assert.deepEqual(await board.around?.("wide", 42_400), { entries: [], place: 127 })
  assert.deepEqual(calls, ["GET /api/board?screen=wide&ms=42400"])
  const offline = remoteBoard(shared({}).fetcher, localBoard(undefined))
  assert.deepEqual(await offline.around?.("wide", 42_400), { entries: [] })
})

test("the shared board: a save carries its place; removing sends the run alone and answers the board", async () => {
  const run = "r".repeat(32)
  const bodies: string[] = []
  const { calls, fetcher } = shared({
    "POST /api/board/runs": reply(201, { run }),
    "POST /api/board": reply(201, { entries: [scored("Ada", 20_000)], rank: -1, place: 12 }),
    "DELETE /api/board": (init) => {
      bodies.push(String(init?.body))
      return reply(200, { entries: [scored("Ada", 20_000)], place: 12 })()
    },
  })
  const board = remoteBoard(fetcher, localBoard(undefined))
  board.start?.()
  const added = await board.add(scored("Marta", 30_000))
  assert.equal(added.place, 12)
  const after = await board.remove?.()
  assert.deepEqual(after?.place, 12)
  assert.deepEqual(bodies, [JSON.stringify({ run })])
  // Taken off: nothing left to remove until the next save.
  assert.equal(await board.remove?.(), null)
  await board.add(scored("Marta", 30_000))
  assert.ok(await board.remove?.())
  // A new game forgets the last save.
  await board.add(scored("Marta", 30_000))
  board.start?.()
  assert.equal(await board.remove?.(), null)
  assert.equal(calls.filter((c) => c === "DELETE /api/board").length, 2)
})

test("the shared board: a failed removal answers null and keeps the time to try again", async () => {
  let fail = true
  const { fetcher } = shared({
    "POST /api/board/runs": reply(201, { run: "r".repeat(32) }),
    "POST /api/board": reply(201, { entries: [scored("Marta", 30_000)], rank: 0 }),
    "DELETE /api/board": () => {
      if (fail) throw new Error("offline")
      return reply(200, { entries: [] })()
    },
  })
  const board = remoteBoard(fetcher, localBoard(undefined))
  board.start?.()
  await board.add(scored("Marta", 30_000))
  assert.equal(await board.remove?.(), null)
  fail = false
  assert.deepEqual(await board.remove?.(), { entries: [] })
})

test("the shared board: a time kept in this browser is removed from this browser", async () => {
  const { calls, fetcher } = shared({
    "POST /api/board/runs": reply(201, { run: "r".repeat(32) }),
    "POST /api/board": reply(422, { error: "time" }),
  })
  const board = remoteBoard(fetcher, localBoard(undefined))
  board.start?.()
  const kept = await board.add(scored("Marta", 30_000))
  assert.equal(kept.refused, "time")
  assert.deepEqual(await board.remove?.(), { entries: [] })
  assert.ok(!calls.some((c) => c.startsWith("DELETE")))
})
