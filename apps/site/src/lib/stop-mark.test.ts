import { test } from "node:test"
import assert from "node:assert/strict"
import { stopMark } from "./stop-mark.ts"

// The track of content/track/main.yaml, as far as the marks need it.
const defaultStops = [
  { id: "start", stage: 0 },
  { id: "how-title", stage: 0, arrival: true },
  { id: "what", stage: 0 },
  { id: "why", stage: 0 },
  { id: "who", stage: 0 },
  { id: "equation", stage: 0 },
  { id: "answer", stage: 0 },
  { id: "words-title", stage: 1, arrival: true },
  { id: "words", stage: 1 },
  { id: "structure-title", stage: 2, arrival: true },
  { id: "structure", stage: 2 },
  { id: "components", stage: 2 },
  { id: "tokens", stage: 2 },
  { id: "look-title", stage: 3, arrival: true },
  { id: "tiles", stage: 3 },
  { id: "look", stage: 3 },
]

const mark = (id: string) =>
  stopMark(
    defaultStops,
    defaultStops.findIndex((stop) => stop.id === id)
  )

test("the marks of the sixteen stops are the table of ADR 0011", () => {
  assert.deepEqual(
    defaultStops.map((stop) => [stop.id, mark(stop.id)]),
    [
      ["start", "0"],
      ["how-title", "0.1"],
      ["what", "+"],
      ["why", "+"],
      ["who", "+"],
      ["equation", "="],
      ["answer", "="],
      ["words-title", "1.1"],
      ["words", "1.2"],
      ["structure-title", "2.1"],
      ["structure", "2.2"],
      ["components", "2.3"],
      ["tokens", "2.4"],
      ["look-title", "3.1"],
      ["tiles", "3.2"],
      ["look", "3.3"],
    ]
  )
})

test("the terms and the result of the sum carry no number", () => {
  const marks = defaultStops
    .filter((stop) => stop.stage === 0 && !stop.arrival)
    .map((stop) => mark(stop.id))
  assert.equal(
    marks.some((value) => /[1-9]/.test(value)),
    false
  )
})

test("a scene with one stop is its number alone; with several, the place follows", () => {
  const track = [{ stage: 0 }, { stage: 1 }, { stage: 2 }, { stage: 2 }]
  assert.deepEqual(
    track.map((_, index) => stopMark(track, index)),
    ["0", "1", "2.1", "2.2"]
  )
})

test("scene 0 without an equation stop is the start and its terms", () => {
  const track = [{ stage: 0 }, { stage: 0 }, { stage: 0 }]
  assert.deepEqual(
    track.map((_, index) => stopMark(track, index)),
    ["0", "+", "+"]
  )
})

test("an index outside the track is refused", () => {
  assert.throws(() => stopMark(defaultStops, -1), /No stop at index -1/)
  assert.throws(() => stopMark(defaultStops, defaultStops.length), /No stop at index 16/)
})
