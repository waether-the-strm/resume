import assert from "node:assert/strict"
import { test } from "node:test"
import { shakesAtFirst } from "./menu.ts"

test("without a choice of the player's, the shakes follow the reader's motion", () => {
  assert.equal(shakesAtFirst(null, true), true)
  assert.equal(shakesAtFirst(undefined, false), false)
})

test("the player's own choice wins over the motion setting, both ways", () => {
  assert.equal(shakesAtFirst("1", false), true)
  assert.equal(shakesAtFirst("0", true), false)
})
