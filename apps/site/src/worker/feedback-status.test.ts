import assert from "node:assert/strict"
import { test } from "node:test"
import { buildReport } from "./feedback-data.ts"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { INVITE_WORDS, STATUS_WORDS } from "./feedback-labels.ts"
import { freshLine, inviteCounts, inviteLine, statusLines } from "./feedback-status.ts"

// The status block (#338): the lines are data, counted from the fixture.

const report = buildReport(fixtureRows(), new Date("2026-12-14T09:00:00Z"), fixtureConfig)
const lines = (invites: Parameters<typeof statusLines>[0]["invites"] = []) =>
  statusLines({ notes: report.notes, silent: report.silent, invites, config: fixtureConfig })
const text = (id: string, invites?: Parameters<typeof statusLines>[0]["invites"]): string =>
  lines(invites).find((line) => line.id === id)?.text ?? ""

test("the lines come in order, the first hidden for the script to fill", () => {
  const all = lines()
  assert.deepEqual(
    all.map((line) => line.id),
    ["new", "variants", "people", "devices", "invitations"]
  )
  assert.equal(all[0]?.hidden, true)
  assert.deepEqual(
    all.map((line) => line.href),
    [null, "#variants", "#notes-h", null, "/_/feedback/invites/"]
  )
})

test("the variants line names the favourite and counts the variants with five ratings", () => {
  assert.equal(
    text("variants"),
    "Most favourite votes: B (5 of 20) · 1 of 5 variants have five ratings"
  )
  const none = statusLines({ notes: [], silent: [], invites: [], config: fixtureConfig })
  assert.equal(none.find((line) => line.id === "variants")?.text, "Nobody rated a variant yet")
})

test("the people line counts the flags with their labels", () => {
  assert.equal(
    text("people"),
    "10 of 20 notes carry a flag: Understands but not convinced 5, Feels junior 4, Quick scan 3"
  )
  const none = statusLines({ notes: [], silent: [], invites: [], config: fixtureConfig })
  assert.equal(none.find((line) => line.id === "people")?.text, "No notes yet")
})

test("the devices line counts environments, names the quick scans and the sessions with none", () => {
  assert.equal(
    text("devices"),
    "5 known environments; quick scans on phone · iOS · Safari and phone · Android · Chrome; 15 sessions recorded none"
  )
  const none = statusLines({ notes: [], silent: [], invites: [], config: fixtureConfig })
  assert.equal(none.find((line) => line.id === "devices")?.text, "No sessions yet")
})

test("the invitations line counts each status and leaves out a count of none", () => {
  const counts = { created: 5, opened: 4, feedback: 3, revoked: 2 }
  assert.equal(
    inviteLine(counts, INVITE_WORDS.summary),
    "14 invited: 5 not opened, 4 opened without a note, 3 answered, 2 revoked"
  )
  assert.equal(
    inviteLine({ created: 0, opened: 0, feedback: 1, revoked: 0 }, INVITE_WORDS.summary),
    "1 invited: 1 answered"
  )
  assert.equal(inviteLine(inviteCounts([]), INVITE_WORDS.summary), "No invitations yet")
  assert.equal(text("invitations", null), INVITE_WORDS.unreadable)
})

test("the new line says what is new, nothing, or that it is a first visit", () => {
  const w = STATUS_WORDS.fresh
  const since = "12 Dec 2026, 14:05"
  assert.equal(
    freshLine({ notes: 3, sessions: 1, invites: 2 }, since, w),
    "3 new notes, 1 new session without a note and 2 invitations opened since 12 Dec 2026, 14:05"
  )
  assert.equal(
    freshLine({ notes: 1, sessions: 0, invites: 0 }, since, w),
    "1 new note since 12 Dec 2026, 14:05"
  )
  assert.equal(
    freshLine({ notes: 0, sessions: 0, invites: 0 }, since, w),
    "Nothing new since 12 Dec 2026, 14:05"
  )
  assert.equal(
    freshLine({ notes: 9, sessions: 9, invites: 9 }, null, w),
    "First visit on this device: nothing is marked as new"
  )
})
