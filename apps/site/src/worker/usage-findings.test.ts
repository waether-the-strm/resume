import assert from "node:assert/strict"
import { test } from "node:test"
import { FIXTURE_END, usageFixtureRows } from "./usage-fixture.ts"
import {
  CATALOGUE,
  MAX_CARDS,
  MIN_AFFECTED,
  TOO_FEW,
  TREND_WORDS,
  deviceFilter,
  findUsage,
  trendOf,
  usageBrief,
  type DeviceFilter,
} from "./usage-findings.ts"
import { deviceOf } from "./usage-reading.ts"
import type { StoredUsageRow } from "./usage.ts"

const NOW = FIXTURE_END + 3_600_000
const DAY = 86_400_000

// A small builder of visits: each is a list of [type, payload] at rising times, received `ago`
// days before NOW.
type Step = [string, StoredUsageRow["payload"]?]
let nextId = 1
function visit(
  ago: number,
  steps: Step[],
  device: "phone" | "desktop" = "phone"
): StoredUsageRow[] {
  const id = `testvisit${String(nextId++).padStart(8, "0")}`
  const receivedAt = new Date(NOW - ago * DAY).toISOString().slice(0, 19).replace("T", " ")
  const head: Step = [
    "visit",
    device === "phone" ? { pointer: "coarse", width: "360" } : { pointer: "fine", width: "1440" },
  ]
  return [head, ...steps].map(([type, payload = {}], i) => ({
    id: nextId * 100 + i,
    receivedAt,
    stage: "production",
    visit: id,
    page: "cover",
    type,
    atMs: 10 + i * 100,
    payload,
  }))
}
const acted: Step = ["first_input", { kind: "touch" }]
const press: Step = ["pill_press", { seen: "none" }]
const split: Step = ["pill_split", { via: "press" }]
const fold: Step = ["pill_merge", { via: "idle" }]
const fun: Step = ["pill_choice", { choice: "fun" }]
const cv: Step = ["pill_choice", { choice: "cv" }]
const many = (count: number, make: () => StoredUsageRow[]) =>
  Array.from({ length: count }, make).flat()

const find = (rows: StoredUsageRow[], device: DeviceFilter = "all", days = 7) =>
  findUsage(rows, { days, now: NOW, device })
const friction = (f: ReturnType<typeof find>, id: string) => f.frictions.find((x) => x.id === id)!

test("the catalogue: ids are unique, spots and screens are known, one friction is never a card", () => {
  const ids = CATALOGUE.map((c) => c.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const c of CATALOGUE) assert.ok(["cover", "pair", "game", "end"].includes(c.sketch), c.id)
  assert.deepEqual(
    CATALOGUE.filter((c) => c.noCard).map((c) => c.id),
    ["game-cut-short"]
  )
  assert.ok(ids.includes("fun-no-game") && !ids.includes("reduced-motion"))
})

test("cards: ranked by visits affected, one per spot, never under the minimum, at most three", () => {
  const rows = [
    // 6 visits whose pair folded (spot: pair), 5 that pressed again (spot: pair too).
    ...many(6, () => visit(1, [acted, press, split, fold])),
    ...many(5, () => visit(1, [acted, press, split, fold, press, split, cv])),
    // 4 that chose the game and got none (spot: fun).
    ...many(4, () => visit(1, [acted, press, split, fun])),
    // 3 where the hint played and the pill was never pressed (spot: pill).
    ...many(3, () => visit(1, [acted, ["pill_hint", { moment: "twitch" }]])),
    // 2 dead taps: under the minimum.
    ...many(2, () => visit(1, [acted, ["dead_click", { target: "sky" }]])),
  ]
  const f = find(rows)
  assert.equal(f.tooFew, false)
  assert.ok(f.cards.length <= MAX_CARDS)
  assert.deepEqual(
    f.cards.map((c) => c.id),
    ["pair-folded", "fun-no-game", "hint-ignored"]
  )
  // pressed-again (5) lost to pair-folded (11) on the same spot.
  assert.equal(friction(f, "pair-folded").now.x, 11)
  assert.equal(friction(f, "pressed-again").now.x, 5)
  assert.ok(f.cards.every((c) => c.now.x >= MIN_AFFECTED))
  assert.ok(!f.cards.some((c) => c.id === "dead-taps"))
  assert.equal(
    friction(f, "fun-no-game").sentence,
    "In 4 of 4 visits someone chose the game and no game came up."
  )
  assert.equal(
    friction(f, "pair-folded").sentence,
    "In 11 of 15 visits the pair closed by itself before anything was chosen."
  )
})

test("chose the game and got none: reduced motion is said when it is at least half", () => {
  const reduced: Step[] = [acted, fun]
  const rows = [
    ...many(3, () => {
      const v = visit(1, reduced)
      v[0]!.payload.motion = "reduced"
      return v
    }),
    ...many(2, () => visit(1, [acted, press, split, fun])),
    ...many(5, () =>
      visit(1, [acted, press, split, fun, ["game_start", { game: 1, loadMs: 300 }]])
    ),
  ]
  assert.equal(
    friction(find(rows), "fun-no-game").sentence,
    "In 5 of 10 visits someone chose the game and no game came up. 3 of them had reduced motion."
  )
  // One of three: under half, not said.
  const some = [
    ...many(1, () => {
      const v = visit(1, reduced)
      v[0]!.payload.motion = "reduced"
      return v
    }),
    ...many(2, () => visit(1, [acted, press, split, fun])),
  ]
  assert.equal(
    friction(find(some), "fun-no-game").sentence,
    "In 3 of 3 visits someone chose the game and no game came up."
  )
})

test("never touched and a game cut short are counted, never cards", () => {
  const rows = [
    ...many(10, () => visit(1, [])),
    ...many(10, () =>
      visit(1, [
        acted,
        press,
        split,
        fun,
        ["game_start", { game: 1 }],
        ["game_launch", { game: 1 }],
      ])
    ),
  ]
  const f = find(rows)
  assert.equal(friction(f, "never-touched").now.x, 10)
  assert.equal(friction(f, "game-cut-short").now.x, 10)
  assert.ok(!f.cards.some((c) => c.id === "never-touched" || c.id === "game-cut-short"))
})

test("this period's affected visits are counted by device", () => {
  const rows = [
    ...many(5, () => visit(1, [acted, press, split, fold], "phone")),
    ...many(2, () => visit(1, [acted, press, split, fold], "desktop")),
    ...many(3, () => visit(1, [acted, press, split, cv], "desktop")),
  ]
  const folded = friction(find(rows), "pair-folded")
  assert.deepEqual(folded.now, { x: 7, y: 10, byDevice: { phone: 5, desktop: 2, other: 0 } })
  const desktop = friction(find(rows, "desktop"), "pair-folded")
  assert.deepEqual(desktop.now.byDevice, { phone: 0, desktop: 2, other: 0 })
})

test("the trend word: too early, the same, better, worse", () => {
  assert.equal(trendOf({ x: 4, y: 10 }, null), "too early to say")
  assert.equal(trendOf({ x: 4, y: 10 }, { x: 1, y: 7 }), "too early to say")
  assert.equal(trendOf({ x: 4, y: 7 }, { x: 1, y: 10 }), "too early to say")
  assert.equal(trendOf({ x: 4, y: 10 }, { x: 3, y: 10 }), "the same")
  // Fifteen points exactly is a move.
  assert.equal(trendOf({ x: 35, y: 100 }, { x: 20, y: 100 }), "worse")
  assert.equal(trendOf({ x: 2, y: 10 }, { x: 6, y: 10 }), "better")
  assert.equal(trendOf({ x: 8, y: 10 }, { x: 2, y: 10 }), "worse")

  // From rows: this week against the week before.
  const rows = [
    ...many(8, () => visit(10, [acted, press, split, cv])),
    ...many(8, () => visit(2, [acted, press, split, fold])),
  ]
  const f = find(rows)
  const folded = friction(f, "pair-folded")
  assert.deepEqual(folded.before, { x: 0, y: 8 })
  assert.deepEqual(folded.now, { x: 8, y: 8, byDevice: { phone: 8, desktop: 0, other: 0 } })
  assert.equal(folded.trend, "worse")
  for (const x of f.frictions) assert.ok(TREND_WORDS.includes(x.trend), x.trend)
  // No period before: too early.
  const alone = findUsage(rows, { days: 7, now: NOW, device: "all", compare: false })
  assert.equal(friction(alone, "pair-folded").before, null)
  assert.equal(friction(alone, "pair-folded").trend, "too early to say")
})

test("the device filter keeps the visits of one device", () => {
  const rows = [
    ...many(9, () => visit(1, [acted, press, split, fold], "phone")),
    ...many(9, () => visit(1, [acted, ["dead_click", { target: "title" }]], "desktop")),
  ]
  const phone = find(rows, "phone")
  const desktop = find(rows, "desktop")
  assert.equal(phone.visits, 9)
  assert.equal(desktop.visits, 9)
  assert.deepEqual(
    phone.cards.map((c) => c.id),
    ["pair-folded"]
  )
  assert.deepEqual(
    desktop.cards.map((c) => c.id),
    ["dead-taps"]
  )
  assert.equal(
    friction(desktop, "dead-taps").sentence,
    "9 of 9 visits clicked something that does nothing, on the title."
  )
  assert.equal(find(rows).visits, 18)
  assert.equal(deviceFilter(new URL("https://strm.dev/_/usage/?device=phone")), "phone")
  assert.equal(deviceFilter(new URL("https://strm.dev/_/usage/?device=tablet")), "all")

  // The fixture: phone and desktop together are at most all (the rest is "other").
  const all = find(usageFixtureRows())
  const p = find(usageFixtureRows(), "phone")
  const d = find(usageFixtureRows(), "desktop")
  assert.ok(p.visits > 0 && d.visits > 0 && p.visits + d.visits <= all.visits)
  assert.notDeepEqual(
    p.cards.map((c) => c.id),
    d.cards.map((c) => c.id)
  )
})

test("the path: five steps, each visit once, and the biggest loss", () => {
  const rows = [
    ...many(10, () => visit(1, [acted])),
    ...many(4, () => visit(1, [acted, press, press])),
    ...many(3, () => visit(1, [acted, press, split, cv])),
    ...many(2, () =>
      visit(1, [
        acted,
        press,
        split,
        fun,
        ["game_start", { game: 1 }],
        ["game_move", { game: 1 }],
        ["game_end", { game: 1, outcome: "won" }],
      ])
    ),
  ]
  const f = find(rows)
  assert.deepEqual(
    f.path.map((p) => [p.id, p.count]),
    [
      ["arrived", 19],
      ["pressed", 9],
      ["chose", 5],
      ["played", 2],
      ["finished", 2],
    ]
  )
  assert.equal(f.lossAt, 1)
  // A visit whose later end says won is finished; one whose last end says left is not.
  const later = visit(1, [
    acted,
    ["game_start", { game: 1 }],
    ["game_end", { game: 1, outcome: "won" }],
    ["game_end", { game: 1, outcome: "left" }],
  ])
  assert.equal(find(later).path[4]!.count, 0)
})

test("too few: no cards and a flag; an empty period", () => {
  const rows = many(TOO_FEW - 1, () => visit(1, [acted, press, split, fold]))
  const f = find(rows)
  assert.equal(f.tooFew, true)
  assert.deepEqual(f.cards, [])
  assert.equal(f.path[0]!.count, TOO_FEW - 1)
  const empty = find([])
  assert.equal(empty.visits, 0)
  assert.equal(empty.tooFew, true)
  assert.deepEqual(empty.cards, [])
  assert.equal(empty.lossAt, null)
  assert.equal(empty.perDay.length, 8)
  assert.ok(empty.frictions.every((x) => x.now.y === 0 && x.trend === "too early to say"))
})

test("the fixture: a week's findings, every number from the rows", () => {
  const f = find(usageFixtureRows())
  assert.equal(f.tooFew, false)
  assert.ok(f.cards.length > 0 && f.cards.length <= MAX_CARDS)
  assert.equal(new Set(f.cards.map((c) => c.spot)).size, f.cards.length)
  assert.equal(
    f.perDay.reduce((a, d) => a + d.count, 0),
    f.visits
  )
  // Every catalogue friction has visits in the fixture's base.
  for (const x of f.frictions) assert.ok(x.now.y > 0, x.id)
  for (const id of ["hint-ignored", "pressed-again", "fun-no-game", "dead-taps"]) {
    assert.ok(friction(f, id).now.x > 0, id)
  }
  const visits = new Set(usageFixtureRows().map((r) => r.visit))
  assert.ok(f.visits < visits.size)
  assert.equal(deviceOf(undefined), "other")
})

test("the text for an AI: aggregates only, no visit id", () => {
  const rows = usageFixtureRows()
  for (const device of ["all", "phone", "desktop"] as const) {
    const brief = usageBrief(find(rows, device), "production")
    assert.match(brief, /front-end developer and UI designer/)
    assert.match(brief, /three most useful observations/)
    assert.match(brief, /PATH/)
    assert.match(brief, /VISITS PER UTC DAY/)
    assert.match(brief, /chose the game and did not get one: \d+ of \d+; before: \d+ of \d+; /)
    assert.match(brief, /never touched the page/)
    for (const id of new Set(rows.map((r) => r.visit))) {
      assert.ok(!brief.includes(id), id)
      assert.ok(!brief.includes(id.slice(0, 8)), id.slice(0, 8))
    }
  }
  assert.match(usageBrief(find(rows, "phone")), /Device filter: phones only/)
  assert.doesNotMatch(JSON.stringify(find(rows)), /samplevisit/)
})

test("visits by tagged link: source and campaign, with what they did", () => {
  const f = findUsage(usageFixtureRows(), { days: 30, now: NOW, device: "all" })
  assert.ok(f.campaigns.length > 0)
  const tagged = usageFixtureRows().filter(
    (r) =>
      r.type === "visit" && (r.payload.source !== undefined || r.payload.campaign !== undefined)
  )
  assert.equal(
    f.campaigns.reduce((a, c) => a + c.visits, 0),
    new Set(tagged.map((r) => r.visit)).size
  )
  for (const c of f.campaigns) {
    assert.ok(c.pressed <= c.visits && c.played <= c.visits)
    assert.ok(c.source === "none" || c.source.length > 0)
  }
  assert.ok(f.campaigns.some((c) => c.campaign === "premiere-2027-01"))
  assert.ok(f.campaigns.some((c) => c.campaign === "none"))
  assert.match(usageBrief(f), /VISITS BY TAGGED LINK/)
  // No tagged visit: no lines.
  const plain = usageFixtureRows().map((r) => {
    if (r.type !== "visit") return r
    const { source: _s, medium: _m, campaign: _c, ...payload } = r.payload
    return { ...r, payload }
  })
  const none = findUsage(plain, { days: 30, now: NOW, device: "all" })
  assert.deepEqual(none.campaigns, [])
  assert.doesNotMatch(usageBrief(none), /TAGGED LINK/)
})
