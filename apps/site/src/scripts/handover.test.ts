import assert from "node:assert/strict"
import { test } from "node:test"
import { handOverPx, isNotch, lay } from "./handover.ts"

// The structure title's hold, then its travel, at the desktop height the hand-over spec uses.
const track = lay([
  { stage: 2, travel: 0.22, hold: 0.25, arrival: true },
  { stage: 2, travel: 0.35, hold: 0.18 },
])
const screen = 820
const atHold = track.stops[0]!.to

test("the hand-over is the first share of the travel after the arrival", () => {
  assert.equal(handOverPx(track, atHold, screen), 0.4 * 0.35 * screen)
  assert.equal(handOverPx(track, 0, screen), 0)
})

test("a 100px notch is a cut and a 12px trackpad step is not", () => {
  assert.equal(isNotch(track, atHold, 12, screen), false)
  // Five steps, as the scroll-linked spec sends them: each event is still under the share.
  let position = atHold
  for (let step = 0; step < 5; step++) {
    assert.equal(isNotch(track, position, 12, screen), false)
    position += 12 / screen
  }
  assert.equal(isNotch(track, atHold, 100, screen), true)
})
