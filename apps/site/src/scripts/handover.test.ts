import assert from "node:assert/strict"
import { test } from "node:test"
import { layout, place } from "@strm/narrative"
import { handOverPx, notchArrive } from "./handover.ts"

// The structure title's hold, then its travel, at the desktop height the hand-over spec uses.
const track = layout([
  { id: "structure-title", stage: 2, t: 0, travel: 0.22, hold: 0.25, arrival: true },
  { id: "structure", stage: 2, t: 0.12, travel: 0.35, hold: 0.18 },
])
const screen = 820
const atHold = track.stops[0]!.to

test("the hand-over is the first share of the travel after the arrival", () => {
  assert.equal(handOverPx(track, atHold, screen), 0.4 * 0.35 * screen)
  assert.equal(handOverPx(track, 0, screen), 0)
})

test("a 100px notch is a cut and a 12px trackpad step is not", () => {
  assert.equal(notchArrive(track, atHold, 12, screen), null)
  // Five steps, as the scroll-linked spec sends them: each event is still under the share.
  let position = atHold
  for (let step = 0; step < 5; step++) {
    assert.equal(notchArrive(track, position, 12, screen), null)
    position += 12 / screen
  }
  const arrive = notchArrive(track, atHold, 100, screen)
  assert.equal(arrive, place(track, atHold + 100 / screen).arrive)
  assert.ok(arrive !== null && arrive < 0.2)
})
