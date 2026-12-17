import { test } from "node:test"
import assert from "node:assert/strict"
import { COLUMN, DEFAULTS, paramsFor } from "./params.ts"
import { GROUPS, STAGES, stagesOf, withDefaults, type Knob } from "./knobs.ts"
import { bodyPath, joinedPath } from "./shape.ts"
import { unploop } from "./ploop.ts"
import { frameAt, neckShare, simulate, type Geometry } from "./sim.ts"

// The cover's pill and the pair it becomes, as measured in the lab at 1280 wide.
const geometry: Geometry = {
  whole: { x0: -61, x1: 61 },
  left: { x0: -133, x1: -11 },
  right: { x0: 1, x1: 133 },
  height: 40,
}
// One band, nothing bending: the plain tear.
const PLAIN = { ...DEFAULTS, strands: 1, wave: 0, swellPull: 0, swellSnap: 0 }
// A left pill at rest, as a capsule: a straight top, a quarter circle at each end.
const CAPSULE =
  "M -113 -20 L -31 -20 C -19.95 -20 -11 -11.05 -11 0 L -11 0 " +
  "C -11 11.05 -19.95 20 -31 20 L -113 20 " +
  "C -124.05 20 -133 11.05 -133 0 C -133 -11.05 -124.05 -20 -113 -20 Z"
const near = (actual: number, expected: number, message: string) =>
  assert.ok(Math.abs(actual - expected) < 0.01, `${message}: ${actual} is not ${expected}`)

test("the same settings give the same motion", () => {
  assert.deepEqual(simulate(geometry, DEFAULTS), simulate(geometry, DEFAULTS))
})

test("the first frame is the one pill", () => {
  for (const params of [PLAIN, DEFAULTS]) {
    const first = simulate(geometry, params).frames[0]
    assert.ok(first)
    assert.equal(first.joined, 1)
    assert.equal(first.l0, geometry.whole.x0)
    assert.equal(first.r1, geometry.whole.x1)
    assert.equal(first.cl, first.cr)
    assert.deepEqual([first.h, first.n, first.bulge, first.ripple], [20, 20, 0, 0])
    assert.deepEqual([first.one, first.two], [1, 0])
    // Nothing bends it, so it is drawn as it is: one pill, whatever the neck is made of.
    assert.doesNotMatch(joinedPath(first, params), /NaN/)
  }
})

test("the thread snaps once, and the last frame is the two pills at rest", () => {
  for (const params of [PLAIN, DEFAULTS]) {
    const timeline = simulate(geometry, params)
    assert.ok(timeline.snap > 0 && timeline.snap < timeline.frames.length - 1)
    timeline.frames.forEach((frame, index) =>
      assert.equal(frame.joined, index < timeline.snap ? 1 : 0)
    )
    const last = timeline.frames.at(-1)
    assert.ok(last)
    assert.equal(last.l0, geometry.left.x0)
    assert.equal(last.cl + last.dl, geometry.left.x1)
    assert.equal(last.cr - last.dr, geometry.right.x0)
    assert.equal(last.r1, geometry.right.x1)
    assert.deepEqual([last.h, last.rl, last.rr, last.el, last.er], [20, 1, 1, 0, 0])
    assert.deepEqual([last.one, last.two, last.quiet], [0, 1, 1])
    assert.deepEqual([last.bulge, last.ripple, last.wall, last.cap], [0, 0, 0, 1])
    // One band or a sheet of strands, swelling and waving or not: rest is the same capsule.
    assert.equal(bodyPath(last, "left", params), CAPSULE)
  }
})

test("the motion comes to rest by itself, before the limit", () => {
  for (const params of [PLAIN, DEFAULTS]) {
    const timeline = simulate(geometry, params)
    assert.ok(timeline.duration < 3, `it runs for ${timeline.duration} s`)
    const before = timeline.frames.at(-2)
    assert.ok(before)
    // The frame before the last is the last one still moving, a tenth of a pixel from rest at
    // most: the step to the exact capsule shows nothing.
    assert.ok(Math.abs(before.l0 - geometry.left.x0) < 0.1)
    assert.ok(Math.abs(before.h - 20) < 0.1)
  }
})

test("the neck only thins while the pill is pulled, down to the thread", () => {
  const { frames, snap } = simulate(geometry, { ...PLAIN, squeeze: 0 })
  for (let index = 1; index < snap; index++) {
    const [before, now] = [frames[index - 1], frames[index]]
    assert.ok(before && now && now.n <= before.n + 1e-9, `the neck grew at frame ${index}`)
  }
  const torn = frames[snap]
  assert.ok(torn)
  near(torn.el, (PLAIN.thread / 2) * (torn.h / 20), "the torn end is the thread")
  assert.equal(neckShare(0, 2, 0.1), 1)
  assert.equal(neckShare(1, 2, 0.1), 0.1)
})

test("the torn ends meet where the thread was", () => {
  const { frames, snap } = simulate(geometry, PLAIN)
  const torn = frames[snap]
  assert.ok(torn)
  near(torn.cl + torn.dl, torn.cr - torn.dr, "the two ends")
  near(torn.cl + torn.dl, torn.tear, "where the wave starts")
})

test("a sheet of strands lets go one strand at a time, the last at the snap", () => {
  const timeline = simulate(geometry, { ...DEFAULTS, strands: 3, edgesFirst: 0 })
  assert.equal(timeline.pops.length, 2)
  const [first, second] = timeline.pops
  assert.ok(first !== undefined && second !== undefined)
  assert.ok(first < second && second < timeline.snap)
  const held = (index: number) => timeline.frames[index]?.strands.map((strand) => strand.joined)
  assert.deepEqual(held(first - 1), [1, 1, 1])
  assert.deepEqual(held(first), [1, 0, 1])
  assert.deepEqual(held(second), [0, 0, 1])
  assert.deepEqual(held(timeline.snap), [0, 0, 0])
  // A stub starts as half the strand it was: its tip is where the neck's middle was.
  const frame = timeline.frames[first]
  const stub = frame?.strands[1]
  assert.ok(frame && stub)
  near(frame.cl - frame.wall + stub.d, (frame.cl + frame.cr) / 2, "the stub's tip")
  // From the edges in, the last thread is the middle one.
  const inward = simulate(geometry, { ...DEFAULTS, strands: 3, edgesFirst: 1 })
  const late = inward.frames[inward.snap - 1]?.strands.map((strand) => strand.joined)
  assert.deepEqual(late, [0, 1, 0])
  // With one strand there is no sheet at all.
  assert.deepEqual(simulate(geometry, PLAIN).pops, [])
  assert.deepEqual(simulate(geometry, PLAIN).frames[0]?.strands, [])
})

test("the wave starts at the snap and dies away; the swell is kicked there and rings out", () => {
  const timeline = simulate(geometry, DEFAULTS)
  const { frames, snap } = timeline
  assert.ok(frames.slice(0, snap).every((frame) => frame.ripple === 0))
  near(frames[snap]?.ripple ?? 0, DEFAULTS.wave, "the wave at the snap")
  for (let index = snap + 1; index < frames.length; index++) {
    assert.ok((frames[index]?.ripple ?? 0) < (frames[index - 1]?.ripple ?? 0))
  }
  const swells = frames.slice(snap).map((frame) => frame.bulge)
  assert.ok(Math.max(...swells) > 0.03, "the snap swells the bodies")
  assert.ok(Math.min(...swells) < 0, "and the jelly swings them back past flat")
  // A bent frame is walked in steps: only lines, and many of them.
  const bent = bodyPath(frames[snap + 6] ?? frames[snap]!, "left", DEFAULTS)
  assert.doesNotMatch(bent, /C/)
  assert.ok(bent.split("L").length > 60)
})

test("every setting within its slider gives a motion that ends, and shapes without holes", () => {
  for (const base of [PLAIN, DEFAULTS]) {
    for (const group of GROUPS) {
      for (const knob of group.knobs) {
        for (const value of [knob.min, knob.max]) {
          const params = { ...base, [knob.key]: value }
          const timeline = simulate(geometry, params)
          assert.ok(timeline.snap > 0, `${knob.key} ${value}: no snap`)
          assert.ok(timeline.duration < 6, `${knob.key} ${value}: it never rests`)
          for (const frame of timeline.frames) {
            const paths =
              frame.joined === 1
                ? [joinedPath(frame, params)]
                : [
                    bodyPath(frame, "left", params),
                    bodyPath(frame, "right", params, params.line / 2),
                  ]
            for (const path of paths) {
              assert.doesNotMatch(path, /NaN|Infinity/, `${knob.key} ${value}`)
            }
          }
        }
      }
    }
  }
})

test("a frame between two frames is between them, and a tear is never blended", () => {
  const timeline = simulate(geometry, DEFAULTS)
  const [a, b] = [timeline.frames[10], timeline.frames[11]]
  assert.ok(a && b)
  near(frameAt(timeline, 10.5 * timeline.dt).l0, (a.l0 + b.l0) / 2, "half way")
  const across = frameAt(timeline, (timeline.snap - 0.5) * timeline.dt)
  assert.deepEqual(across, timeline.frames[timeline.snap - 1])
  const pop = timeline.pops[0]
  assert.ok(pop !== undefined)
  assert.deepEqual(frameAt(timeline, (pop - 0.5) * timeline.dt), timeline.frames[pop - 1])
  assert.deepEqual(frameAt(timeline, 99), timeline.frames.at(-1))
})

test("a pasted set keeps what it knows and drops the rest", () => {
  const params = withDefaults({ pull: 80, gap: 999, strands: 2.6, nonsense: 1, thread: "thick" })
  assert.equal(params.pull, 80)
  assert.equal(params.gap, 48)
  assert.equal(params.strands, 3)
  assert.equal(params.thread, DEFAULTS.thread)
  assert.equal("nonsense" in params, false)
  assert.deepEqual(withDefaults(null), DEFAULTS)
  assert.deepEqual(withDefaults(null, COLUMN), COLUMN)
})

test("every setting has a slider, and every slider says when it shows and what it does", () => {
  const knobs = GROUPS.flatMap((group) => group.knobs)
  assert.deepEqual(knobs.map((knob) => knob.key).sort(), Object.keys(DEFAULTS).sort())
  for (const knob of knobs) {
    assert.ok(knob.hint.length > 40, `${knob.key} explains too little`)
    assert.ok(STAGES.includes(knob.stage), `${knob.key} has no stage`)
    const value = DEFAULTS[knob.key]
    assert.ok(value >= knob.min && value <= knob.max, `${knob.key} starts outside its slider`)
    const column = COLUMN[knob.key]
    assert.ok(
      column >= knob.min && column <= knob.max,
      `${knob.key} of the column starts outside its slider`
    )
    if (knob.options) {
      assert.deepEqual([knob.min, knob.max, knob.step], [0, 1, 1], `${knob.key} is not a toggle`)
    }
  }
})

test("the defaults go out and come back as JSON unchanged", () => {
  assert.deepEqual(withDefaults(JSON.parse(JSON.stringify(DEFAULTS))), DEFAULTS)
  assert.deepEqual(withDefaults(JSON.parse(JSON.stringify(COLUMN)), COLUMN), COLUMN)
})

test("the pair can be pressed once it stands, before the motion has died away", () => {
  for (const params of [DEFAULTS, PLAIN]) {
    const timeline = simulate(geometry, params)
    const { frames, snap, ready } = timeline
    const last = frames.at(-1)!
    assert.ok(ready > snap, "not before the tear")
    assert.ok(ready < frames.length - 1, "before the end")
    for (const frame of frames.slice(ready)) {
      assert.equal(frame.two, 1, "the words are in")
      for (const key of ["l0", "cl", "cr", "r1"] as const) {
        assert.ok(Math.abs(frame[key] - last[key]) < params.readyPx, `${key} stays near`)
      }
    }
  }
  // Nearer means later.
  const strict = simulate(geometry, { ...DEFAULTS, readyPx: 0.3 }).ready
  const loose = simulate(geometry, { ...DEFAULTS, readyPx: 4 }).ready
  assert.ok(
    loose < simulate(geometry, DEFAULTS).ready && strict > simulate(geometry, DEFAULTS).ready
  )
})

test("the merge defaults: 3.6x, idle after 3.5 s on a row, a sound at its own share", () => {
  assert.equal(DEFAULTS.mergeRate, 3.6)
  assert.equal(DEFAULTS.mergeAfter, 3500)
  assert.equal(paramsFor(false).mergeAfter, 3500)
  assert.ok(DEFAULTS.mergeVolume > 0 && DEFAULTS.mergeVolume <= 1)
})

test("the row record simulates as DEFAULTS, the column record is the set the overlay played", () => {
  assert.equal(paramsFor(false), DEFAULTS)
  assert.equal(paramsFor(true), COLUMN)
  assert.deepEqual(simulate(geometry, DEFAULTS), simulate(geometry, paramsFor(false)))
  // Today's column overlay, value for value: DEFAULTS with Jan's 17 Dec set laid over it.
  const played = {
    ...DEFAULTS,
    squeeze: 13.5,
    pullHz: 1.9,
    pullDamping: 1,
    breakAt: 0.88,
    neckCurve: 1.05,
    shoulder: 0.12,
    waist: 0.63,
    spread: 2.15,
    thread: 2.75,
    squash: 0.28,
    swellPull: -0.45,
    strands: 5,
    cheeseFirst: 0.6,
    cheesePinch: 0.59,
    strandWidth: 0.46,
    holeOpen: 0.71,
    holeSpan: 0.76,
    holeRound: 0.46,
    gap: 13,
    mergeAfter: 1500,
    mergeVolume: 0.14,
  }
  assert.deepEqual(COLUMN, played)
  // His JSON said pull 86. That is the row's distance, and the row keeps 94.
  assert.equal(COLUMN.pull, DEFAULTS.pull)
  assert.equal(COLUMN.columnPull, 67)
  assert.equal(COLUMN.columnHang, 1)
  assert.equal(COLUMN.columnBalance, -0.15)
  assert.equal(COLUMN.mergeRate, 3.6)
  // 2000 ms in the pasted set, then the half-second off the return. The row stays at 3.5 s.
  assert.equal(COLUMN.mergeAfter, 1500)
  assert.equal(DEFAULTS.mergeAfter - COLUMN.mergeAfter, 2000)
  assert.equal(COLUMN.windup, DEFAULTS.windup)
  assert.deepEqual(simulate(column, COLUMN), simulate(column, played))
})

test("the merge's sound turns the ploop round: rising body, falling bubble, tear last", () => {
  const sweeps: { from: number; to: number; at: number }[] = []
  const noises: number[] = []
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  })
  const node = () => ({ connect: (next: unknown) => next, gain: param() })
  const fake = {
    currentTime: 10,
    sampleRate: 1000,
    destination: {},
    createGain: node,
    createBiquadFilter: () => ({ ...node(), frequency: {}, Q: {} }),
    createBuffer: (_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => ({ ...node(), start: (at: number) => noises.push(at) }),
    createOscillator: () => {
      const entry = { from: 0, to: 0, at: 0 }
      sweeps.push(entry)
      return {
        type: "",
        connect: (next: unknown) => next,
        frequency: {
          setValueAtTime: (value: number, at: number) => {
            entry.from = value
            entry.at = at
          },
          exponentialRampToValueAtTime: (value: number) => {
            entry.to = value
          },
        },
        start() {},
        stop() {},
      }
    },
  }
  unploop(fake as unknown as AudioContext, DEFAULTS)
  const [bubble, body] = sweeps
  assert.ok(bubble && body)
  assert.ok(bubble.to < bubble.from, "the bubble falls")
  assert.equal(body.from, DEFAULTS.toneTo)
  assert.equal(body.to, DEFAULTS.toneFrom)
  assert.ok(body.to > body.from, "the body rises")
  assert.ok(bubble.at < body.at, "the bubble comes first")
  assert.equal(noises.length, 1)
  assert.ok((noises[0] ?? 0) > body.at, "the tear closes it")
  assert.deepEqual(sweeps.length, 2)
  sweeps.length = 0
  unploop(fake as unknown as AudioContext, { ...DEFAULTS, volume: 0 })
  assert.equal(sweeps.length, 0, "silent at volume 0")
})

// The cover's pill and the pair in a column, as at 390 wide: the pair as wide as the wider.
const column: Geometry = {
  axis: "column",
  whole: { x0: -20, x1: 20 },
  left: { x0: -46, x1: -6 },
  right: { x0: 6, x1: 46 },
  height: 40,
  across: { whole: 61, left: 150, right: 150 },
}
// The upper pill at rest, drawn in the page's frame: 300 wide, 40 high, from y -46 to -6.
const UPPER =
  "M -150 -26 L -150 -26 C -150 -14.95 -141.05 -6 -130 -6 L 130 -6 " +
  "C 141.05 -6 150 -14.95 150 -26 L 150 -26 C 150 -37.05 141.05 -46 130 -46 " +
  "L -130 -46 C -141.05 -46 -150 -37.05 -150 -26 Z"

test("in a column the one pill tears up and down, and lands as the two pills at rest", () => {
  for (const params of [DEFAULTS, { ...PLAIN, strands: 1 }]) {
    const timeline = simulate(column, params)
    const [first, last] = [timeline.frames[0], timeline.frames.at(-1)]
    assert.ok(first && last)
    assert.equal(first.column, 1)
    assert.deepEqual([first.l0, first.r1, first.cl, first.cr], [-20, 20, 0, 0])
    assert.deepEqual([first.h, first.h2], [61, 61])
    assert.ok(timeline.snap > 0 && timeline.snap < timeline.frames.length - 1)
    assert.ok(timeline.frames.length * timeline.dt < 6, "it comes to rest before the limit")
    assert.deepEqual([last.l0, last.cl, last.cr, last.r1], [-46, -6, 6, 46])
    assert.deepEqual([last.h, last.h2, last.cap, last.wall], [150, 150, 1, 0])
    // A column's neck is a sheet, even of one strand.
    assert.equal(last.strands.length, Math.max(1, params.strands))
    for (const frame of timeline.frames) {
      assert.doesNotMatch(
        frame.joined ? joinedPath(frame, params) : bodyPath(frame, "left", params),
        /NaN/
      )
    }
  }
})

test("in a column the first frame is the one pill and the last the upper pill, exactly", () => {
  const timeline = simulate(column, DEFAULTS)
  const first = timeline.frames[0]
  const last = timeline.frames.at(-1)
  assert.ok(first && last)
  // The one pill: 122 wide, 40 high, as two halves of a capsule meeting at its middle.
  const start = joinedPath(first, DEFAULTS)
  assert.ok(start.includes("C 61 -11.05 52.05 -20 41 -20 L -41 -20 C -52.05 -20 -61 -11.05 -61 0"))
  assert.ok(start.includes("C -61 11.05 -52.05 20 -41 20 L 41 20 C 52.05 20 61 11.05 61 0"))
  assert.equal(bodyPath(last, "left", DEFAULTS), UPPER)
})

test("in a column the bodies get wider as they leave, and can be pressed before they rest", () => {
  const timeline = simulate(column, DEFAULTS)
  const snap = timeline.frames[timeline.snap]
  assert.ok(snap && snap.h > 61 && snap.h2 > 61)
  assert.ok(timeline.ready > timeline.snap && timeline.ready < timeline.frames.length - 1)
  // The pull is the column's own, shorter than the row's.
  const furthest = Math.min(...timeline.frames.map((frame) => frame.l0))
  assert.ok(furthest > -46 - DEFAULTS.columnPull - 1 && furthest < -46)
})

// The same pair, with the pill hanging from the top: it rests where the upper pill does.
const hanging: Geometry = {
  ...column,
  whole: { x0: -20, x1: 20 },
  left: { x0: -20, x1: 20 },
  right: { x0: 32, x1: 72 },
}
// Hang on its own, without the shipped balance, which drags the upper half down.
const HANG = { ...DEFAULTS, columnHang: 1, columnBalance: 0 }
/** The highest and lowest the upper pill's top edge goes before the snap. */
const upperTop = (params: typeof DEFAULTS): { up: number; down: number; snap: number } => {
  const timeline = simulate(hanging, params)
  const pulled = timeline.frames.slice(0, timeline.snap)
  const tops = pulled.map((frame) => frame.l0)
  return { up: Math.min(...tops), down: Math.max(...tops), snap: timeline.snap }
}

test("hanging from the top, the upper half stays and the lower one drops away", () => {
  const timeline = simulate(hanging, HANG)
  const [first, last] = [timeline.frames[0], timeline.frames.at(-1)]
  assert.ok(first && last)
  // It tears across its middle, into two halves.
  assert.deepEqual([first.l0, first.cl, first.cr, first.r1], [-20, 0, 0, 20])
  assert.deepEqual([last.l0, last.cl, last.cr, last.r1], [-20, 20, 32, 72])
  const { up, down } = upperTop(HANG)
  // Only the wind-up presses the top in; the pull leaves it where it is.
  near(up, -20, "the upper pill's top does not rise")
  assert.ok(down <= -20 + DEFAULTS.squeeze * 0.25 + 0.5, "nor sink more than the wind-up")
  const lowest = Math.max(...timeline.frames.map((frame) => frame.r1))
  assert.ok(lowest > 72 + DEFAULTS.columnPull / 2, "the lower half drops past its rest")
})

test("the balance: below 0 the lower half drags the upper down, above 0 it tears upward", () => {
  const still = upperTop(HANG)
  const dragged = upperTop({ ...HANG, columnBalance: -0.5 })
  const torn = upperTop({ ...HANG, columnBalance: 0.5 })
  assert.ok(dragged.down > still.down + 5, "dragged, the top sinks before the snap")
  assert.ok(torn.up < still.up - 5, "torn, the top rises before the snap")
  // Dragged, the lower half goes as much further, so the neck stretches as far as before.
  assert.ok(Math.abs(dragged.snap - still.snap) < still.snap * 0.25)
  // With energy of its own the neck is longer sooner, and snaps sooner.
  assert.ok(torn.snap < still.snap)
  // From the middle, the balance shifts the upper half's pull the same way.
  const middle = (balance: number): number =>
    Math.min(
      ...simulate(column, { ...DEFAULTS, columnHang: 0, columnBalance: balance }).frames.map(
        (frame) => frame.l0
      )
    )
  assert.ok(middle(-0.5) > middle(0) && middle(0.5) < middle(0))
  for (const balance of [-1, 1]) {
    const timeline = simulate(hanging, { ...HANG, columnBalance: balance })
    assert.ok(timeline.snap > 0, `balance ${balance} snaps`)
    assert.deepEqual(timeline.frames.at(-1)?.l0, -20)
  }
})

test("on a row the column's settings change nothing", () => {
  const changed = { ...DEFAULTS, columnHang: 1, columnBalance: 0.7 }
  assert.deepEqual(simulate(geometry, changed), simulate(geometry, DEFAULTS))
})

test("the stages of a split: spans and moments, in order, on its clock", () => {
  const timeline = simulate(geometry, DEFAULTS)
  const marks = stagesOf(timeline, DEFAULTS)
  const end = Math.round(timeline.duration * 1000)
  const snap = Math.round(timeline.snap * timeline.dt * 1000)
  const one = (stage: string) => marks.find((mark) => mark.stage === stage)
  assert.deepEqual(one("Wind-up"), { stage: "Wind-up", from: 0, to: DEFAULTS.windup })
  assert.deepEqual(one("Pull"), { stage: "Pull", from: DEFAULTS.windup, to: snap })
  assert.deepEqual(one("Snap"), { stage: "Snap", from: snap, to: snap })
  assert.deepEqual(one("After the snap"), { stage: "After the snap", from: snap, to: end })
  assert.deepEqual(one("Rest"), { stage: "Rest", from: end, to: end })
  const pressable = one("Pressable")
  assert.ok(pressable && pressable.from > snap && pressable.from < end)
  const pops = marks.filter((mark) => mark.stage === "Strands let go")
  assert.equal(pops.length, timeline.pops.length)
  assert.ok(
    pops.every((mark) => mark.from === mark.to && mark.from > DEFAULTS.windup && mark.from <= snap)
  )
  // Every stage on the clock is one some setting has, and the merge is not on it.
  const used = new Set(GROUPS.flatMap((group) => group.knobs.map((knob) => knob.stage)))
  for (const mark of marks) assert.ok(used.has(mark.stage), mark.stage)
  assert.ok(!marks.some((mark) => mark.stage === "Merge"))
  // No wind-up, one strand: those stages are left out.
  const plain = stagesOf(simulate(geometry, PLAIN), { ...PLAIN, squeeze: 0 })
  assert.ok(!plain.some((mark) => mark.stage === "Wind-up" || mark.stage === "Strands let go"))
})

test("the panel shows a setting only where it does something", () => {
  const knob = (key: string): Knob => {
    const found = GROUPS.flatMap((group) => group.knobs).find((each) => each.key === key)
    if (!found) throw new Error(key)
    return found
  }
  const shows = (key: string, params = DEFAULTS, column = false) =>
    knob(key).shows?.({ params, column }) ?? true
  assert.ok(shows("pull") && !shows("columnPull") && !shows("columnHang"))
  assert.ok(!shows("pull", DEFAULTS, true) && shows("columnBalance", DEFAULTS, true))
  assert.ok(!shows("windup", { ...DEFAULTS, squeeze: 0 }))
  // One strand: no order of letting go; in a column it is still a sheet.
  const oneStrand = { ...DEFAULTS, strands: 1 }
  assert.ok(!shows("edgesFirst", oneStrand) && !shows("holeOpen", oneStrand))
  assert.ok(shows("holeOpen", oneStrand, true) && !shows("edgesFirst", oneStrand, true))
  assert.ok(!shows("waveSway", { ...DEFAULTS, wave: 0 }) && shows("wave", { ...DEFAULTS, wave: 0 }))
  // The defaults show every setting of their layout.
  for (const group of GROUPS) {
    for (const each of group.knobs) {
      if (/^column/.test(each.key)) assert.ok(shows(each.key, DEFAULTS, true), each.key)
      else if (each.key !== "pull" && each.key !== "spread") assert.ok(shows(each.key), each.key)
    }
  }
})
