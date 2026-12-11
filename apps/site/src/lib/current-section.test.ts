import { test } from "node:test"
import assert from "node:assert/strict"
import { currentSection } from "./current-section.ts"

test("the title is the top of the page until the first section passes the reading line", () => {
  assert.equal(currentSection([900, 1500, 2100], 300), 0)
  assert.equal(currentSection([200, 1500, 2100], 300), 1)
  assert.equal(currentSection([-1200, -300, 250, 900], 300), 3)
  assert.equal(currentSection([100, 600, 900], 300, true), 3)
  assert.equal(currentSection([], 300, true), 0)
})
