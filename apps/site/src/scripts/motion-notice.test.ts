import assert from "node:assert/strict"
import { test } from "node:test"
import { asksAboutMotion } from "./motion-notice.ts"

const visitor = { systemReduced: true, choice: null, asked: null }

test("it asks a visitor whose system reduces motion and who has not chosen here", () => {
  assert.equal(asksAboutMotion(visitor), true)
})

test("it does not ask without the system's setting, after a choice, or twice", () => {
  assert.equal(asksAboutMotion({ ...visitor, systemReduced: false }), false)
  assert.equal(asksAboutMotion({ ...visitor, choice: "full" }), false)
  assert.equal(asksAboutMotion({ ...visitor, choice: "reduced" }), false)
  assert.equal(asksAboutMotion({ ...visitor, asked: "1" }), false)
})
