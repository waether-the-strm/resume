import assert from "node:assert/strict"
import { test } from "node:test"
import { buildReport } from "./feedback-data.ts"
import { environmentFields, environmentGroups, NO_ENVIRONMENT } from "./feedback-environment.ts"
import { fixtureConfig, fixtureRows } from "./feedback-fixture.ts"
import { renderPage } from "./feedback-page.ts"

const NOW = new Date("2026-12-11T12:00:00Z")
const report = () => buildReport(fixtureRows(), NOW, fixtureConfig)
const note = (name: string) => report().notes.find((n) => n.testerName === name)!

test("a phone's line reads place, device, screen, where", () => {
  assert.deepEqual(environmentGroups(note("Cy").context.environment), [
    "PL · Kraków · UPC Polska",
    "phone · iOS 18.2 · Safari 18.2",
    "390×844 @3x · touch",
    "strm.dev/t/",
  ])
})

test("an Android phone adds its model; a desktop says mouse", () => {
  assert.equal(
    environmentGroups(note("Eli").context.environment)[1],
    "phone · Android 15 · Pixel 8 · Chrome 131"
  )
  assert.equal(environmentGroups(note("Bo").context.environment)[2], "1920×1080 @1x · mouse")
})

test("a session from before the setting shows nothing; one that said no shows a quiet note", () => {
  const older = note("Ada").context.environment
  assert.equal(older.shared, null)
  assert.deepEqual(environmentGroups(older), [])
  assert.deepEqual(environmentGroups(NO_ENVIRONMENT), [])
  const html = renderPage(report(), { config: fixtureConfig })
  // The note is the device icon's tooltip now (#362): one icon says it, once.
  assert.equal((html.match(/aria-label="device not shared"/g) ?? []).length, 1)
  assert.ok(html.includes("PL · Kraków · UPC Polska"))
})

test("the detail lists the full fields, and the silent row has a line", () => {
  const fields = Object.fromEntries(environmentFields(note("Eli").context.environment))
  assert.equal(fields.Region, "Berlin")
  assert.equal(fields.Network, "Deutsche Telekom")
  assert.equal(fields["Pixel ratio"], "2.63x")
  assert.equal(fields.Pointer, "touch")
  assert.ok(fields.Browsers?.startsWith("Google Chrome"))
  const silent = report().silent.find((s) => s.sessionId === "fixture-silent-one")!
  assert.equal(environmentGroups(silent.environment)[0], "PL · Kraków · UPC Polska")
})

test("tester strings in the environment are escaped", () => {
  const rows = fixtureRows().map((r) =>
    r.session_id === "fixture-cy" && r.event === "session_start"
      ? { ...r, payload: r.payload.replace("UPC Polska", "<img src=x>") }
      : r
  )
  const html = renderPage(buildReport(rows, NOW, fixtureConfig), { config: fixtureConfig })
  assert.ok(!html.includes("<img src=x>"))
  assert.ok(html.includes("&lt;img src=x&gt;"))
})
