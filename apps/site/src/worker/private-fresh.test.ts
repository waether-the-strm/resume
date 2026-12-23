import assert from "node:assert/strict"
import { test } from "node:test"
import { freshAttr, freshOf, inviteFreshAt } from "./private-fresh.ts"

const NOW = new Date("2026-12-22T12:00:00Z")
const invite = (over: Partial<Parameters<typeof inviteFreshAt>[0]> = {}) => ({
  key: "AAAAAA",
  firstSeenAt: null,
  feedbackAt: null,
  revokedAt: null,
  ...over,
})

test("an invitation's news is its tester's latest step; Jan's own steps are none", () => {
  assert.equal(inviteFreshAt(invite()), null, "made, not opened: nothing new")
  assert.equal(
    inviteFreshAt(invite({ firstSeenAt: "2026-12-20 10:00:00" })),
    "2026-12-20T10:00:00.000Z"
  )
  assert.equal(
    inviteFreshAt(
      invite({ firstSeenAt: "2026-12-20 10:00:00", feedbackAt: "2026-12-21T09:00:00.000Z" })
    ),
    "2026-12-21T09:00:00.000Z",
    "the first note is the later change"
  )
  assert.equal(
    inviteFreshAt(invite({ firstSeenAt: "2026-12-20 10:00:00", revokedAt: "2026-12-21 10:00:00" })),
    null
  )
  assert.equal(
    inviteFreshAt(invite({ firstSeenAt: "2026-12-20 10:00:00", deletedAt: "2026-12-21 10:00:00" })),
    null
  )
})

test("the badges' data: notes and sessions without a note, testers' steps, visible times", () => {
  const fresh = freshOf(
    {
      report: {
        notes: [{ receivedAt: "2026-12-21T10:00:00.000Z", submissionId: "n1" }],
        silent: [{ startedAt: "2026-12-21 11:00:00", sessionId: "s1" }],
      },
      invites: [invite({ firstSeenAt: "2026-12-20 10:00:00" }), invite({ key: "BBBBBB" })],
      // The board's visible times of this stage: the query leaves the hidden ones out (#508).
      board: [{ at: "2026-12-19 10:00:00", id: 7 }],
    },
    NOW
  )
  assert.deepEqual(fresh, {
    at: "2026-12-22T12:00:00.000Z",
    keep: true,
    times: {
      // Each with its row's key, so a cleared row is taken off the badge only while it is here.
      notes: [
        ["2026-12-21T10:00:00.000Z", "note:n1"],
        ["2026-12-21T11:00:00.000Z", "session:s1"],
      ],
      invitations: [["2026-12-20T10:00:00.000Z", "invite:AAAAAA"]],
      board: [["2026-12-19T10:00:00.000Z", "board:7"]],
    },
  })
  const unread = freshOf({ report: null, invites: null, board: null }, NOW, false)
  assert.deepEqual(unread.times, { notes: null, invitations: null, board: null })
  assert.equal(unread.keep, false)
})

test("a row's mark attribute carries the same time as the badge's data", () => {
  assert.equal(
    freshAttr("2026-12-19 10:00:00", "board:7"),
    ' data-fresh-at="2026-12-19T10:00:00.000Z" data-fresh-key="board:7"'
  )
  assert.equal(freshAttr(null, "x"), "")
  assert.equal(freshAttr("not a time", "x"), "")
})
