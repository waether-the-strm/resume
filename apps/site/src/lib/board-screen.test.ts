import { test } from "node:test"
import assert from "node:assert/strict"
import { asksOnResize, screenOf } from "./board-screen.ts"

test("the line between narrow and wide is 760 px of the board's width", () => {
  assert.equal(screenOf(759), "narrow")
  assert.equal(screenOf(760), "wide")
})

test("a small resize is fitted quietly; a large one, or one across the line, asks", () => {
  const board = { w: 1280, h: 720 }
  // A browser's bar slides in: quiet.
  assert.equal(asksOnResize(board, { w: 1280, h: 660 }), false)
  assert.equal(asksOnResize(board, { w: 1180, h: 720 }), false)
  // A real change of shape: asks.
  assert.equal(asksOnResize(board, { w: 900, h: 900 }), true)
  assert.equal(asksOnResize(board, { w: 1280, h: 560 }), true)
  // A step of a few pixels across the line always asks.
  assert.equal(asksOnResize({ w: 780, h: 720 }, { w: 750, h: 720 }), true)
  assert.equal(asksOnResize({ w: 750, h: 720 }, { w: 770, h: 720 }), true)
  assert.equal(asksOnResize({ w: 780, h: 720 }, { w: 765, h: 720 }), false)
})
