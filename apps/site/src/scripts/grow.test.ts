import assert from "node:assert/strict"
import { test } from "node:test"
import { levelsAt, moveBetween, split, type Grow, type StopRef } from "./grow.ts"

const stops: StopRef[] = [
  { id: "start", stage: 0 },
  { id: "words", stage: 1 },
  { id: "structure-title", stage: 2 },
  { id: "structure", stage: 2 },
  { id: "components", stage: 2 },
  { id: "tokens", stage: 2 },
  { id: "look-title", stage: 3 },
]
const grows: Grow[] = [
  { stop: "components", text: "A, b and c.", added: " and c" },
  { stop: "tokens", text: "A, b, c and d.", added: " and d" },
]

test("the state of the title at each stop: first sentence until its stop, whole after the scene", () => {
  assert.deepEqual(levelsAt(stops, grows), [0, 0, 0, 0, 1, 2, 2])
})

test("a title that names no stop of the track never grows", () => {
  assert.deepEqual(
    levelsAt(stops, [{ stop: "nowhere", text: "x", added: "x" }]),
    [0, 0, 0, 0, 0, 0, 1]
  )
})

test("a state splits around its added words", () => {
  assert.deepEqual(split(grows[1]!), { head: "A, b, c", added: " and d", tail: "." })
  assert.deepEqual(split({ stop: "x", text: "Plain.", added: "gone" }), {
    head: "Plain.",
    added: "",
    tail: "",
  })
})

test("one step flaps or melts, a jump lands", () => {
  assert.equal(moveBetween(0, 1), "add")
  assert.equal(moveBetween(2, 1), "melt")
  assert.equal(moveBetween(2, 2), "none")
  assert.equal(moveBetween(0, 2), "set")
  assert.equal(moveBetween(2, 0), "set")
})
