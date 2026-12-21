import assert from "node:assert/strict"
import { test } from "node:test"
import { countsOf } from "./private-overview.ts"

const NOW = new Date("2026-12-21T12:00:00Z")

test("the rail's numbers come from what a page already read; an unread source is null", () => {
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
  assert.deepEqual(counts, { notesNew: 1, invitesOpen: 2, boardWeek: 1 })
  assert.deepEqual(countsOf({ noteTimes: null, invites: null, board: null }, NOW), {
    notesNew: null,
    invitesOpen: null,
    boardWeek: null,
  })
})
