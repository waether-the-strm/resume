// The rail's read of the notes (#508): fewer rows than the whole report, the same notes and
// sessions, on the real SQL against the migrations.

import assert from "node:assert/strict"
import { test } from "node:test"
import { RAIL_SELECT, buildReport, loadRailNotes, type Row } from "./feedback-data.ts"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { sqliteD1 } from "./sqlite-d1.ts"

/** The fixture, plus a session with no start and no note: its first row is its time. */
function rows(): Row[] {
  const all = fixtureRows()
  const last = all.at(-1)!.id
  all.push({
    id: last + 1,
    received_at: "2026-12-20 08:00:00",
    event: "scroll_milestone",
    session_id: "fixture-nostart",
    payload: JSON.stringify({ type: "scroll_milestone", milestone: "words", depth: 0.2 }),
  })
  all.push({
    id: last + 2,
    received_at: "2026-12-20 08:01:00",
    event: "scroll_milestone",
    session_id: "fixture-nostart",
    payload: JSON.stringify({ type: "scroll_milestone", milestone: "look", depth: 0.5 }),
  })
  return all
}

function seeded() {
  const db = sqliteD1()
  const insert = db.raw.prepare(
    "INSERT INTO events (id, received_at, event, session_id, payload) VALUES (?, ?, ?, ?, ?)"
  )
  for (const r of rows()) insert.run(r.id, r.received_at, r.event, r.session_id, r.payload)
  return db
}

test("the rail reads the same notes and sessions as the whole report, from fewer rows", async () => {
  const db = seeded()
  const whole = buildReport(rows(), new Date(), fixtureConfig)
  const rail = await loadRailNotes(db, fixtureConfig)
  assert.deepEqual(
    rail.notes,
    whole.notes.map((n) => ({
      submissionId: n.submissionId,
      receivedAt: n.receivedAt,
      inviteKey: n.inviteKey,
    }))
  )
  assert.deepEqual(
    rail.silent,
    whole.silent.map((s) => ({ sessionId: s.sessionId, startedAt: s.startedAt }))
  )
  assert.ok(rail.notes.length >= 20)
  // The session with no start is there, at its first row's time.
  assert.ok(
    rail.silent.some(
      (s) => s.sessionId === "fixture-nostart" && s.startedAt === "2026-12-20T08:00:00.000Z"
    )
  )
  const read = db.raw.prepare(`SELECT COUNT(*) AS n FROM (${RAIL_SELECT})`).get() as { n: number }
  assert.ok(Number(read.n) < rows().length, `${read.n} of ${rows().length} rows`)
  // A note is a row the rail reads: one per v2 note and per v1 note in the fixture.
  const sent = db.raw
    .prepare("SELECT COUNT(*) AS n FROM events WHERE event = 'feedback_submitted'")
    .get() as { n: number }
  assert.equal(Number(sent.n), whole.notes.length + whole.legacy.length)
})
