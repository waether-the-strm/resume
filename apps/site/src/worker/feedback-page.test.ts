import assert from "node:assert/strict"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { test } from "node:test"
import { buildReport } from "./feedback-data.ts"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { renderPage } from "./feedback-page.ts"
import type { InviteView } from "./feedback.ts"

// The page's HTML, byte for byte, against files rendered from the code before it was split by
// section (#357). A change to the page's markup, style or script shows here as a diff; when the
// change is meant, render the files again with `UPDATE_SNAPSHOTS=1 pnpm test` and review the diff.

const NOW = new Date("2026-12-14T09:00:00Z")
const DIR = new URL("./feedback-page-snapshots/", import.meta.url)

const invite = (over: Partial<InviteView>): InviteView => ({
  key: "7KQ2MX",
  name: "Ada",
  variant: "a",
  note: "",
  createdAt: "2026-12-16 09:00:00",
  firstSeenAt: null,
  lastSeenAt: null,
  revokedAt: null,
  status: "created",
  feedbackAt: null,
  ...over,
})

// One invitation in each state, one of them keyed to a note of the fixture.
const invites: InviteView[] = [
  invite({ key: "AAAAAA", name: "Nina Created", variant: "b", note: "Met at a meetup" }),
  invite({
    key: "BBBBBB",
    name: "Omar Opened",
    variant: "c",
    status: "opened",
    firstSeenAt: "2026-12-15 10:00:00",
    lastSeenAt: "2026-12-15 12:30:00",
  }),
  invite({
    key: "CCCCCC",
    name: "Pia Answered",
    variant: "a",
    status: "feedback",
    firstSeenAt: "2026-12-15 10:00:00",
    lastSeenAt: "2026-12-15 10:00:00",
    feedbackAt: "2026-12-15T10:20:00.000Z",
  }),
  invite({
    key: "DDDDDD",
    name: "Rolf Revoked",
    variant: "d",
    status: "revoked",
    revokedAt: "2026-12-16 11:00:00",
  }),
]

const report = () => buildReport(fixtureRows(), NOW, fixtureConfig)
const first = report().notes[0]?.submissionId ?? null

const cases: Record<string, () => string> = {
  "fixture-no-invites": () => renderPage(report(), { config: fixtureConfig }),
  "fixture-invites": () => renderPage(report(), { config: fixtureConfig, invites }),
  "fixture-persona-stylesheet": () =>
    renderPage(report(), {
      config: fixtureConfig,
      persona: "founder",
      stylesheet: "/assets/strm-ui.css",
      invites: [],
    }),
  "fixture-focus-invites-unreadable": () =>
    renderPage(report(), { config: fixtureConfig, focus: first, invites: null }),
  "empty-report": () =>
    renderPage(buildReport([], NOW, fixtureConfig), { config: fixtureConfig, invites: [] }),
}

for (const [name, render] of Object.entries(cases)) {
  test(`the page is unchanged: ${name}`, () => {
    const html = render()
    const file = new URL(`${name}.html`, DIR)
    if (process.env["UPDATE_SNAPSHOTS"] === "1" || !existsSync(file)) {
      mkdirSync(DIR, { recursive: true })
      writeFileSync(file, html)
    }
    const expected = readFileSync(file, "utf8")
    if (html !== expected) {
      // A line-level hint beats a 200 kB string diff.
      const a = html.split("\n")
      const b = expected.split("\n")
      const at = a.findIndex((line, i) => line !== b[i])
      assert.fail(
        `${name} differs from its snapshot at line ${at + 1}:\n  now:      ${a[at]?.slice(0, 200)}\n  expected: ${b[at]?.slice(0, 200)}`
      )
    }
  })
}
