import { test } from "node:test"
import assert from "node:assert/strict"
import { oracle, prototypeStops } from "./fixtures/prototype-v016.ts"
import { arrive, HANDOVER_SHARE, holdAt, nearest, place, reached, stopFor } from "./map.ts"
import { defaultStops, layout, type Stage, type Track } from "./stops.ts"

const track = layout(defaultStops)
// The oracle was generated from the prototype's twelve stops, so it checks that table.
const prototype = layout(prototypeStops)
const close = (a: number, b: number) => Math.abs(a - b) < 1e-6

test("the track is as long as the prototype's, with the same holds", () => {
  assert.ok(close(prototype.length, oracle.length))
  prototype.stops.forEach((stop, index) => {
    const [from, to] = oracle.bounds[index]!
    assert.ok(close(stop.from, from) && close(stop.to, to), `stop ${stop.id}`)
  })
})

test("every sampled position maps as the prototype maps it", () => {
  for (const [position, stage, t, hold, reach, near] of oracle.rows) {
    const at = place(prototype, position)
    assert.equal(at.stage, stage, `stage at ${position}`)
    assert.ok(close(at.t, t), `t at ${position}: ${at.t} vs ${t}`)
    assert.equal(holdAt(prototype, position), hold, `holdAt ${position}`)
    assert.equal(reached(prototype, position), reach, `reached ${position}`)
    assert.equal(nearest(prototype, position), near, `nearest ${position}`)
  }
})

test("a frozen state resolves to the stop the prototype picks", () => {
  for (const [stage, t, stop] of oracle.frozen) {
    assert.equal(stopFor(prototype, stage as Stage, t), stop, `stage ${stage} t ${t}`)
  }
})

test("inside a hold nothing changes: the stop's own state at both edges and the middle", () => {
  track.stops.forEach((stop, index) => {
    for (const position of [stop.from, (stop.from + stop.to) / 2, stop.to]) {
      assert.deepEqual(place(track, position), { stage: stop.stage, t: stop.t })
      assert.equal(holdAt(track, position), index)
    }
  })
})

test("every seam between scenes lies inside a travel", () => {
  for (let index = 1; index < track.stops.length; index++) {
    const prev = track.stops[index - 1]!
    const next = track.stops[index]!
    if (prev.stage === next.stage) continue
    assert.ok(next.travel > 0)
    assert.equal(holdAt(track, (prev.to + next.from) / 2), -1)
  }
})

test("the story never runs backwards as the position grows", () => {
  let last = -1
  for (let position = 0; position <= track.length; position += 0.005) {
    const { stage, t } = place(track, position)
    const order = stage + t / 2
    assert.ok(order >= last - 1e-9, `went back at ${position}`)
    last = order
  }
})

test("positions outside the track clamp to its ends", () => {
  assert.deepEqual(place(track, -1), { stage: 0, t: 0 })
  assert.deepEqual(place(track, track.length + 3), { stage: 3, t: 1 })
  assert.equal(nearest(track, track.length + 3), track.stops.length - 1)
})

test("the table is data: another table gives another track", () => {
  const short = layout([
    { id: "a", stage: 0, t: 0, travel: 0, hold: 0.1 },
    { id: "b", stage: 0, t: 1, travel: 0.4, hold: 0.2 },
  ])
  assert.ok(close(short.length, 0.7))
  assert.ok(close(place(short, 0.3).t, 0.5))
})

// `arrive` takes the scene `place` gave, as the store passes it.
const arriveAt = (of: Track, position: number) => arrive(of, position, place(of, position).stage)
const at = (id: string) => track.stops.find((stop) => stop.id === id)!

test("each scene opens with an arrival, at t 0, before any other stop of the scene", () => {
  for (const stage of [1, 2, 3] as const) {
    const first = track.stops.find((stop) => stop.stage === stage)!
    assert.equal(first.arrival, true)
    assert.equal(first.t, 0)
    assert.equal(track.stops.filter((stop) => stop.stage === stage && stop.arrival).length, 1)
  }
})

test("the arrival: the title alone in the hold, and the lead-in to it", () => {
  for (const id of ["words-title", "structure-title", "look-title"]) {
    const stop = at(id)
    for (const position of [stop.from, (stop.from + stop.to) / 2, stop.to]) {
      assert.equal(arriveAt(track, position), 1, `${id} at ${position}`)
    }
    // the new scene's title is on before the hold starts: the seam is not at the rest
    const before = stop.from - stop.travel * 0.2
    assert.equal(place(track, before).stage, stop.stage, `${id} lead-in`)
    assert.equal(arriveAt(track, before), 1)
  }
})

test("the hand-over takes the first share of the travel after the arrival, and t waits", () => {
  const title = at("words-title")
  const words = at("words")
  const over = words.travel * HANDOVER_SHARE
  const start = title.to
  assert.equal(arriveAt(track, start), 1)
  assert.ok(arriveAt(track, start + over * 0.5) > 0.4 && arriveAt(track, start + over * 0.5) < 0.6)
  assert.equal(arriveAt(track, start + over), 0)
  assert.equal(arriveAt(track, words.from), 0)
  // t does not move until the title has gone
  assert.equal(place(track, start + over * 0.9).t, 0)
  assert.ok(place(track, start + over + 0.05).t > 0)
  assert.ok(close(place(track, words.from).t, 1))
})

test("arrive only falls as the reader goes on and rises back, and the equation has none", () => {
  assert.equal(arriveAt(track, 0), 0)
  assert.equal(arriveAt(track, at("answer").to), 0)
  for (const stage of [1, 2, 3]) {
    const stops = track.stops.filter((stop) => stop.stage === stage)
    let last = 1
    for (let p = stops[0]!.to; p <= stops[1]!.from; p += 0.005) {
      const value = arriveAt(track, p)
      assert.ok(value <= last + 1e-9, `stage ${stage} rose at ${p}`)
      last = value
    }
    assert.equal(last, 0)
  }
})

test("the seam into an arrival is inside the travel, and leaves the end of it to the new title", () => {
  for (const id of ["words-title", "structure-title", "look-title"]) {
    const stop = at(id)
    const prev = track.stops[track.stops.indexOf(stop) - 1]!
    const seam = [...Array(200).keys()]
      .map((n) => prev.to + (stop.from - prev.to) * (n / 200))
      .find((p) => place(track, p).stage === stop.stage)!
    assert.ok(seam > prev.to && seam < stop.from, `${id} seam`)
    assert.ok((stop.from - seam) / stop.travel >= 0.39, `${id}: share left for the title`)
  }
})
