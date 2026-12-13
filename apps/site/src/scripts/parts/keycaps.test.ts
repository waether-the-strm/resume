import assert from "node:assert/strict"
import { test } from "node:test"
import {
  CALL_ABOVE,
  CALL_BELOW,
  callsAt,
  cssMilliseconds,
  pressedDirection,
  wheelDirection,
} from "./keycaps.ts"

const plain = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false }

test("the keys the engine steps with light the matching key", () => {
  assert.equal(pressedDirection({ ...plain, key: "ArrowDown" }), 1)
  assert.equal(pressedDirection({ ...plain, key: "PageDown" }), 1)
  assert.equal(pressedDirection({ ...plain, key: " " }), 1)
  assert.equal(pressedDirection({ ...plain, key: "ArrowUp" }), -1)
  assert.equal(pressedDirection({ ...plain, key: "PageUp" }), -1)
  assert.equal(pressedDirection({ ...plain, key: " ", shiftKey: true }), -1)
})

test("a key that steps nowhere, or a chord, lights nothing", () => {
  assert.equal(pressedDirection({ ...plain, key: "a" }), 0)
  assert.equal(pressedDirection({ ...plain, key: "Home" }), 0)
  assert.equal(pressedDirection({ ...plain, key: "ArrowDown", metaKey: true }), 0)
  assert.equal(pressedDirection({ ...plain, key: "ArrowUp", ctrlKey: true }), 0)
})

test("a wheel tick of a resting hand lights nothing; a turn lights its direction", () => {
  assert.equal(wheelDirection(3), 0)
  assert.equal(wheelDirection(-3), 0)
  assert.equal(wheelDirection(40), 1)
  assert.equal(wheelDirection(-40), -1)
})

test("the call starts below one line and stops above another, so it does not flicker", () => {
  assert.equal(callsAt(0, false), true)
  assert.equal(callsAt(CALL_BELOW + 0.001, false), false)
  assert.equal(callsAt(CALL_BELOW + 0.001, true), true)
  assert.equal(callsAt(CALL_ABOVE + 0.001, true), false)
})

test("a computed time reads as milliseconds, and nonsense as 0", () => {
  assert.equal(cssMilliseconds("1.4s"), 1400)
  assert.equal(cssMilliseconds("1400ms"), 1400)
  assert.equal(cssMilliseconds("0s"), 0)
  assert.equal(cssMilliseconds("auto"), 0)
})
