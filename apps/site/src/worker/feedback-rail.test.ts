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

test("the rail agrees with the whole report on the rare shapes of a session", async () => {
  const base = fixtureRows()
  const note = base.find(
    (r) => r.event === "feedback_submitted" && /"schemaVersion":2/.test(r.payload)
  )!
  let id = base.at(-1)!.id
  const row = (at: string, event: string, session: string, payload: string): Row => ({
    id: ++id,
    received_at: at,
    event,
    session_id: session,
    payload,
  })
  const notePayload = (session: string, submission: string) => {
    const p = JSON.parse(note.payload) as Record<string, unknown>
    return JSON.stringify({ ...p, sessionId: session, submissionId: submission })
  }
  const scroll = JSON.stringify({ type: "scroll_milestone", milestone: "words", depth: 0.2 })
  const start = (session: string) =>
    JSON.stringify({
      ...JSON.parse(base.find((r) => r.event === "session_start")!.payload),
      sessionId: session,
    })
  const extra: Row[] = [
    // A note with no start row.
    row("2026-12-20 09:00:00", "scroll_milestone", "edge-nostart-note", scroll),
    row(
      "2026-12-20 09:05:00",
      "feedback_submitted",
      "edge-nostart-note",
      notePayload("edge-nostart-note", "edge-sub-1")
    ),
    // A start that is not the session's first row, and no note.
    row("2026-12-20 10:00:00", "scroll_milestone", "edge-late-start", scroll),
    row("2026-12-20 10:01:00", "session_start", "edge-late-start", start("edge-late-start")),
    // A note that is neither v1 nor v2: neither a note nor a session without one.
    row("2026-12-20 11:00:00", "session_start", "edge-v3", start("edge-v3")),
    row(
      "2026-12-20 11:01:00",
      "feedback_submitted",
      "edge-v3",
      JSON.stringify({ schemaVersion: 3 })
    ),
    // A first row that cannot be read, nor can a JSON array: the session's time is its first
    // row that can.
    row("2026-12-20 12:00:00", "scroll_milestone", "edge-bad-first", "not json"),
    row("2026-12-20 12:00:30", "scroll_milestone", "edge-bad-first", "[1, 2]"),
    row("2026-12-20 12:01:00", "scroll_milestone", "edge-bad-first", scroll),
  ]
  const all = [...base, ...extra]
  const db = sqliteD1()
  const insert = db.raw.prepare(
    "INSERT INTO events (id, received_at, event, session_id, payload) VALUES (?, ?, ?, ?, ?)"
  )
  for (const r of all) insert.run(r.id, r.received_at, r.event, r.session_id, r.payload)
  const whole = buildReport(all, new Date(), fixtureConfig)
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
  // Each case is really in the data, so the equality above is not empty.
  assert.ok(rail.notes.some((n) => n.submissionId === "edge-sub-1"))
  const silent = new Map(rail.silent.map((s) => [s.sessionId, s.startedAt]))
  assert.equal(silent.get("edge-late-start"), "2026-12-20T10:01:00.000Z")
  assert.equal(silent.get("edge-bad-first"), "2026-12-20T12:01:00.000Z")
  assert.ok(!silent.has("edge-v3") && !silent.has("edge-nostart-note"))
})
