import assert from "node:assert/strict"
import { test } from "node:test"
import { countsOf, loadOverview, renderOverview } from "./private-overview.ts"
import { memoryUsage } from "./usage.ts"

const NOW = new Date("2026-12-21T12:00:00Z")

test("the tiles' totals come from the rail's reads; an unread source is null", () => {
  const counts = countsOf(
    {
      noteTimes: ["2026-12-20 10:00:00", "2026-12-01T10:00:00Z"],
      invites: [{ status: "created" }, { status: "opened" }, { status: "revoked" }],
      boardWeek: 4,
    },
    NOW
  )
  assert.deepEqual(counts, { notesWeek: 1, invitesOpen: 2, boardWeek: 4 })
  assert.deepEqual(countsOf({ noteTimes: null, invites: null, boardWeek: null }, NOW), {
    notesWeek: null,
    invitesOpen: null,
    boardWeek: null,
  })
})

const usageTile = (html: string): string =>
  /<a class="ui-stat[^>]*>(?:(?!<\/a>).)*Usage.*?<\/a>/.exec(html)?.[0] ?? ""

test("the Usage tile shows this week's visits, or a dash and 'could not read'", async () => {
  const store = memoryUsage()
  const row = (visit: string) => ({
    stage: "production" as const,
    visit,
    page: "cover",
    type: "visit",
    atMs: 1,
    payload: {},
  })
  await store.add([row("a"), row("a"), row("b")])
  const read = await loadOverview({ tiles: true, usage: store, stage: "production", now: NOW })
  assert.equal(read.visitsWeek, 2)
  const shown = usageTile(renderOverview(read).body)
  assert.match(shown, /ui-stat__value">2</)
  assert.match(shown, /visits this week</)

  const boom = {
    ...store,
    visits: async () => {
      throw new Error("down")
    },
  }
  const failed = await loadOverview({ tiles: true, usage: boom, stage: "production", now: NOW })
  assert.equal(failed.visitsWeek, null)
  const html = usageTile(renderOverview(failed).body)
  assert.match(html, /ui-stat__value">–</)
  assert.match(html, /visits this week: could not read/)
})

test("the visits are read only when the tiles are asked for", async () => {
  const never = {
    ...memoryUsage(),
    visits: async (): Promise<number> => {
      throw new Error("must not be read")
    },
  }
  const rail = await loadOverview({ usage: never, stage: "production", now: NOW })
  assert.equal(rail.visitsWeek, undefined)
  const html = usageTile(renderOverview(rail).body)
  assert.match(html, /ui-stat__value">–</)
  assert.doesNotMatch(html, /could not read/)
})

test("the rail and the board's tile read the request's stage only (#508)", async () => {
  const { memoryBoard } = await import("./board.ts")
  const day = (d: number) => new Date(NOW.getTime() - d * 86_400_000).toISOString()
  const board = memoryBoard([
    // Fifty-five faster old times, then a slow new one: a list of the fifty fastest missed it.
    ...Array.from({ length: 55 }, (_, i) => ({
      name: `F${i}`,
      ms: 9_000 + i,
      at: day(30),
      stage: "production" as const,
      hidden: false,
    })),
    { name: "Slow", ms: 59_000, at: day(1), stage: "production", hidden: false },
    { name: "Hid", ms: 20_000, at: day(1), stage: "production", hidden: true },
    { name: "Prev", ms: 21_000, at: day(1), stage: "preview", hidden: false },
    { name: "Prev2", ms: 22_000, at: day(2), stage: "preview", hidden: false },
  ])
  const production = await loadOverview({ tiles: true, board, stage: "production", now: NOW })
  assert.equal(production.counts.boardWeek, 1)
  assert.equal(production.fresh?.times.board?.length, 56)
  assert.equal(production.fresh?.times.board?.[0]?.[1], "board:56")
  const preview = await loadOverview({ tiles: true, board, stage: "preview", now: NOW })
  assert.equal(preview.counts.boardWeek, 2)
  assert.deepEqual(
    preview.fresh?.times.board?.map(([, key]) => key),
    // Newest first.
    ["board:58", "board:59"]
  )
})

test("a page that is not the Overview reads no count query, only what the badges need", async () => {
  const { memoryBoard } = await import("./board.ts")
  const board = {
    ...memoryBoard(),
    countSince: async (): Promise<number> => {
      throw new Error("must not be read")
    },
    all: async (): Promise<never> => {
      throw new Error("the rail never reads the panel's list")
    },
  }
  const rail = await loadOverview({ board, stage: "production", now: NOW })
  assert.equal(rail.counts.boardWeek, null)
  assert.deepEqual(rail.fresh?.times.board, [])
})
