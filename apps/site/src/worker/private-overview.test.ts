import assert from "node:assert/strict"
import { test } from "node:test"
import { countsOf, loadOverview, renderOverview } from "./private-overview.ts"
import { memoryUsage } from "./usage.ts"

const NOW = new Date("2026-12-21T12:00:00Z")

test("the tiles' totals come from what a page already read; an unread source is null", () => {
  const counts = countsOf(
    {
      noteTimes: ["2026-12-20 10:00:00", "2026-12-01T10:00:00Z"],
      invites: [{ status: "created" }, { status: "opened" }, { status: "revoked" }],
      board: [
        { hidden: false, at: "2026-12-19 10:00:00" },
        { hidden: true, at: "2026-12-19 11:00:00" },
        { hidden: false, at: "2026-11-01 10:00:00" },
      ],
    },
    NOW
  )
  assert.deepEqual(counts, { notesWeek: 1, invitesOpen: 2, boardWeek: 1 })
  assert.deepEqual(countsOf({ noteTimes: null, invites: null, board: null }, NOW), {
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
