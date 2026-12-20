import { test } from "node:test"
import assert from "node:assert/strict"
import { controlOf, controls, countFrame, fpsClass, noFrames, wholeSecondsMs } from "./report.ts"

const framesOf = (ms: number, n: number, frames = noFrames()) => {
  for (let i = 0; i < n; i++) countFrame(frames, ms)
  return frames
}

test("a frame is counted in its class; a frame of no time is not one", () => {
  const frames = noFrames()
  countFrame(frames, 0)
  countFrame(frames, Number.NaN)
  assert.deepEqual(frames, [0, 0, 0])
  countFrame(frames, 16.7) // 60 a second
  countFrame(frames, 8.3) // 120
  countFrame(frames, 20) // 50 exactly: counted with the fast ones
  countFrame(frames, 25) // 40
  countFrame(frames, 1000 / 30) // 30 exactly
  countFrame(frames, 50) // 20
  assert.deepEqual(frames, [1, 2, 3])
})

test("the typical frame rate is the class of the middle frame", () => {
  assert.equal(fpsClass(noFrames()), undefined)
  assert.equal(fpsClass(framesOf(16.7, 600)), "over50")
  assert.equal(fpsClass(framesOf(25, 600)), "30to50")
  assert.equal(fpsClass(framesOf(60, 600)), "under30")
  // A few long frames (a hit-stop, a tab that came back) do not make a smooth game slow.
  assert.equal(fpsClass(framesOf(200, 5, framesOf(16.7, 600))), "over50")
  // Mostly slow is slow, though most frames are not the slowest class.
  assert.equal(fpsClass([40, 30, 30]), "30to50")
  assert.equal(fpsClass([60, 10, 30]), "under30")
  assert.equal(fpsClass([10, 10, 80]), "over50")
})

test("a pointer is a control; a pointer the browser does not name is none", () => {
  assert.equal(controlOf("mouse"), "mouse")
  assert.equal(controlOf("touch"), "touch")
  assert.equal(controlOf("pen"), "pen")
  assert.equal(controlOf(""), undefined)
})

test("the first control, the switches, and the one used for the longest time", () => {
  const c = controls()
  assert.equal(c.current, undefined)
  assert.equal(c.most(0), undefined)
  assert.equal(c.take("mouse", 1_000), "first")
  assert.equal(c.take("mouse", 1_500), "same")
  assert.equal(c.most(1_500), "mouse")
  // The keys for a short while, then the mouse again, then the keys to the end.
  assert.equal(c.take("keys", 3_000), "switch")
  assert.equal(c.take("mouse", 4_000), "switch")
  assert.equal(c.take("keys", 5_000), "switch")
  assert.equal(c.switches, 3)
  assert.equal(c.current, "keys")
  // Mouse 2 s + 1 s, keys 1 s + what runs on.
  assert.equal(c.most(6_000), "mouse")
  assert.equal(c.most(9_000), "keys")
})

test("a control taken up only at the end is still the one used, if it is the only one", () => {
  const c = controls()
  c.take("touch", 2_000)
  assert.equal(c.most(2_000), "touch")
  assert.equal(c.switches, 0)
})

test("a game's time is said in whole seconds, in milliseconds", () => {
  assert.equal(wholeSecondsMs(43.012), 43_000)
  assert.equal(wholeSecondsMs(43.5), 44_000)
  assert.equal(wholeSecondsMs(42.499), 42_000)
  assert.equal(wholeSecondsMs(0.2), 0)
  assert.equal(wholeSecondsMs(0), 0)
})
