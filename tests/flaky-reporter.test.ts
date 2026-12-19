import assert from "node:assert/strict"
import { test } from "node:test"
import { flakySummary } from "./flaky-reporter.ts"

test("no test needed its retry: nothing is written", () => {
  assert.equal(flakySummary([]), "")
})

test("each test that passed on its retry is named with where it is and what it failed on", () => {
  const text = flakySummary([
    { where: "user-testing.spec.ts:934", title: "with motion › the sheet", error: "no fill" },
    { where: "blob.spec.ts:10", title: "it opens", error: "Timeout 5000ms exceeded." },
  ])
  assert.match(text, /^## Passed only on a retry: 2\n/)
  assert.ok(text.includes("- `user-testing.spec.ts:934` with motion › the sheet: no fill"))
  assert.ok(text.includes("- `blob.spec.ts:10` it opens: Timeout 5000ms exceeded."))
})
