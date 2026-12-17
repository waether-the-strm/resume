// The sample sessions for the review panel (#330) must stay readable by the schema: every
// payload in scripts/feedback-samples.sql goes through `readStored` and the panel's own data.

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { readStored } from "@strm/feedback"
import { feedbackConfig } from "../testing/config.ts"
import { buildReport, type Row } from "./feedback-data.ts"
import { environmentGroups } from "./feedback-environment.ts"

const SQL = readFileSync(new URL("../../scripts/feedback-samples.sql", import.meta.url), "utf8")
const REMOVE = readFileSync(
  new URL("../../scripts/feedback-samples-remove.sql", import.meta.url),
  "utf8"
)

/** One INSERT per line: ('time', 'event', 'session', 'json'), quotes doubled inside. */
function rows(): Row[] {
  const out: Row[] = []
  for (const line of SQL.split("\n")) {
    const match =
      /^INSERT INTO events .* VALUES \('([^']*)', '([^']*)', '([^']*)', '(.*)'\);$/.exec(line)
    if (!match) continue
    out.push({
      id: out.length + 1,
      received_at: match[1]!,
      event: match[2]!,
      session_id: match[3]!,
      payload: match[4]!.replace(/''/g, "'"),
    })
  }
  return out
}

test("every sample row is a statement the parser found, and clearly a sample", () => {
  const found = rows()
  assert.equal(found.length, SQL.split("\n").filter((l) => l.startsWith("INSERT")).length)
  assert.ok(found.length >= 12)
  for (const row of found) assert.match(row.session_id, /^sample-/)
  assert.ok(REMOVE.includes("LIKE 'sample-%'"))
})

test("every sample payload parses with readStored", () => {
  for (const row of rows()) {
    const stored = readStored(row.payload, feedbackConfig)
    if (row.event === "scroll_milestone") continue
    assert.ok(stored, `${row.session_id} ${row.event} is dropped`)
    assert.equal(stored.version, 2)
    assert.equal(stored.event.type, row.event)
  }
})

test("the panel reads the samples: names, environment, and one that did not share", () => {
  const report = buildReport(rows(), new Date("2026-12-17T12:00:00Z"), feedbackConfig)
  assert.equal(report.notes.length, 4)
  assert.equal(report.silent.length, 2)
  for (const note of report.notes) assert.ok(note.testerName.startsWith("Sample · "))
  const lines = report.notes.map((n) => environmentGroups(n.context.environment).join(" | "))
  assert.ok(
    lines.some((l) => l.startsWith("PL · Kraków · UPC Polska | phone · iOS 18.2 · Safari 18.2"))
  )
  assert.ok(lines.some((l) => l.includes("phone · Android 15 · Pixel 8 · Chrome 131")))
  const off = report.notes.filter((n) => n.context.environment.shared === false)
  assert.equal(off.length, 1)
  assert.deepEqual(environmentGroups(off[0]!.context.environment), [])
})
