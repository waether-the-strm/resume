import { test } from "node:test"
import assert from "node:assert/strict"
import { COLUMN, DEFAULTS, type SplitParams } from "./params.ts"
import {
  GROUPS,
  STAGES_OF,
  strainLength,
  strainStagesOf,
  withDefaults,
  type Knob,
} from "./knobs.ts"
import { creakMoment } from "./creak.ts"
import { simulate, type Geometry, type Timeline } from "./sim.ts"
import { MARGIN_FRAMES, jerks, labelAt, strainAt, strainLimits } from "./strain.ts"

// The same pair as in sim.test.ts: the cover's pill at 1280 wide, and the column of a phone.
const row: Geometry = {
  whole: { x0: -61, x1: 61 },
  left: { x0: -133, x1: -11 },
  right: { x0: 1, x1: 133 },
  height: 40,
}
const column: Geometry = {
  axis: "column",
  whole: { x0: -20, x1: 20 },
  left: { x0: -46, x1: -6 },
  right: { x0: 6, x1: 46 },
  height: 40,
  across: { whole: 61, left: 150, right: 150 },
}

type Strain = SplitParams
const strainKnobs = (): Knob[] =>
  GROUPS.flatMap((group) => group.knobs).filter(
    (knob) => /^strain/.test(knob.key) && knob.key !== "strainReach"
  )

/** The settings to try: the defaults, and each strain slider at each end, for one record. */
function settings(base: Strain): Strain[] {
  const found: Strain[] = [base]
  for (const knob of GROUPS.flatMap((group) => group.knobs)) {
    if (!/^strain/.test(knob.key)) continue
    for (const value of [knob.min, knob.max]) found.push({ ...base, [knob.key]: value })
  }
  // The longest reach and the shortest rise at once: the hardest push at the ceiling.
  found.push({ ...base, strainReach: 1, strainRise: 150, strainSlip: 0.02, strainTremble: 0.06 })
  return found
}

/** Every combination under test: both layouts, one strand and several. */
function cases(): { name: string; timeline: Timeline; params: Strain }[] {
  const found: { name: string; timeline: Timeline; params: Strain }[] = []
  for (const [layout, geometry, base] of [
    ["row", row, DEFAULTS],
    ["column", column, COLUMN],
  ] as const) {
    for (const strands of [1, 2, base.strands]) {
      for (const [index, params] of settings({ ...base, strands }).entries()) {
        found.push({
          name: `${layout}, ${strands} strand(s), set ${index}`,
          timeline: simulate(geometry, params),
          params,
        })
      }
    }
  }
  return found
}

test("the strain's settings are in both records, with the same values", () => {
  for (const key of Object.keys(DEFAULTS) as (keyof SplitParams)[]) {
    if (/^(strain|creak)/.test(key)) assert.equal(COLUMN[key], DEFAULTS[key], key)
  }
  assert.ok(DEFAULTS.strainReach > 0 && DEFAULTS.creakVolume > 0)
})

test("the playhead is 0 at held 0", () => {
  for (const { name, timeline, params } of cases()) {
    if (params.strainReach === 0) continue
    const strain = strainAt(0, strainLimits(timeline, params), params)
    assert.equal(strain.playhead, 0, name)
    assert.equal(strain.speed, 0, name)
  }
})

test("it never reaches the first strand letting go or the snap, held for ten seconds", () => {
  for (const { name, timeline, params } of cases()) {
    const limits = strainLimits(timeline, params)
    const firstLetGo = Math.min(timeline.snap, ...timeline.pops) * timeline.dt
    // A few frames short of it, so not even the blend towards the next frame shows a torn strand.
    assert.ok(limits.ceiling <= firstLetGo - (MARGIN_FRAMES - 0.5) * timeline.dt, name)
    assert.ok(limits.ceiling < timeline.snap * timeline.dt, name)
    let highest = 0
    for (let held = 0; held <= 10_000; held += 1) {
      const { playhead } = strainAt(held, limits, params)
      assert.ok(playhead >= 0, `${name}: ${playhead} at ${held}`)
      assert.ok(playhead <= limits.ceiling, `${name}: ${playhead} at ${held}`)
      highest = Math.max(highest, playhead)
    }
    assert.ok(highest < firstLetGo, name)
    // The reach is a share of the way: a reach of 1 gets right up to the ceiling's neighbourhood.
    if (params.strainReach === 1) assert.ok(highest > limits.ceiling * 0.9, name)
  }
})

test("a reach of 0 is a strain that is off: the playhead stays at 0", () => {
  for (const base of [DEFAULTS, COLUMN]) {
    const params = { ...base, strainReach: 0 }
    const timeline = simulate(base === DEFAULTS ? row : column, params)
    const limits = strainLimits(timeline, params)
    for (let held = 0; held <= 3000; held += 7) {
      assert.deepEqual(strainAt(held, limits, params), { playhead: 0, tension: 0, speed: 0 })
    }
    assert.deepEqual(jerks(10_000, limits, params), [])
  }
})

test("the same input gives the same output", () => {
  const timeline = simulate(row, DEFAULTS)
  const limits = strainLimits(timeline, DEFAULTS)
  for (const held of [0, 100, 231, 640, 1234.5, 5000, 9999]) {
    assert.deepEqual(strainAt(held, limits, DEFAULTS), strainAt(held, limits, DEFAULTS))
  }
  assert.deepEqual(jerks(8000, limits, DEFAULTS), jerks(8000, limits, DEFAULTS))
  assert.deepEqual(strainLimits(timeline, DEFAULTS), strainLimits(timeline, DEFAULTS))
})

test("the tension stays between 0 and 1, and rises with the pull", () => {
  for (const { name, timeline, params } of cases()) {
    const limits = strainLimits(timeline, params)
    for (let held = 0; held <= 4000; held += 3) {
      const { tension } = strainAt(held, limits, params)
      assert.ok(tension >= 0 && tension <= 1, `${name}: ${tension} at ${held}`)
    }
  }
  const timeline = simulate(row, DEFAULTS)
  const limits = strainLimits(timeline, DEFAULTS)
  assert.ok(
    strainAt(1500, limits, DEFAULTS).tension > strainAt(60, limits, DEFAULTS).tension,
    "held longer, tighter"
  )
})

test("the playhead passes through the wind-up, then rises to its reach", () => {
  const timeline = simulate(row, DEFAULTS)
  const limits = strainLimits(timeline, DEFAULTS)
  // The wind-up runs with the clock.
  assert.ok(Math.abs(strainAt(100, limits, DEFAULTS).playhead - 0.1) < 1e-9)
  assert.ok(Math.abs(limits.windup - DEFAULTS.windup / 1000) < 1e-9)
  // The target is the reach's share of the way from the wind-up to the ceiling.
  const expected = limits.windup + DEFAULTS.strainReach * (limits.ceiling - limits.windup)
  assert.ok(Math.abs(limits.target - expected) < 1e-9)
  // The rise ends at the target, and then the playhead is at or just under it, never over.
  const after = DEFAULTS.windup + DEFAULTS.strainRise
  assert.ok(Math.abs(strainAt(after, limits, DEFAULTS).playhead - limits.target) < 0.01)
  for (let held = after; held < after + 5000; held += 2) {
    assert.ok(strainAt(held, limits, DEFAULTS).playhead <= limits.target + 0.0151 * limits.target)
  }
  // No wind-up: the rise starts at once.
  const noSqueeze = { ...DEFAULTS, squeeze: 0 }
  const plain = strainLimits(simulate(row, noSqueeze), noSqueeze)
  assert.equal(plain.windup, 0)
})

test("it jerks: it slips back and creeps on, unevenly, and never stands still", () => {
  for (const { name, timeline, params } of cases()) {
    if (params.strainReach === 0 || params.strands !== DEFAULTS.strands) continue
    const limits = strainLimits(timeline, params)
    const after = params.windup + params.strainRise
    // Never a dead still frame: in any 80 ms after the rise the playhead moves.
    for (let from = after; from < after + 4000; from += 80) {
      const seen = [0, 20, 40, 60, 80].map((at) => strainAt(from + at, limits, params).playhead)
      assert.ok(Math.max(...seen) - Math.min(...seen) > 0, `${name}: still at ${from}`)
    }
    // It never jumps by more than a slip's worth in one millisecond.
    let last = strainAt(0, limits, params).playhead
    for (let held = 1; held <= 4000; held += 1) {
      const next = strainAt(held, limits, params).playhead
      assert.ok(Math.abs(next - last) < 0.012, `${name}: jumps at ${held}`)
      last = next
    }
  }
  // At the defaults it really slips back: some of the time the speed is negative.
  const timeline = simulate(row, DEFAULTS)
  const limits = strainLimits(timeline, DEFAULTS)
  let backwards = 0
  let forwards = 0
  for (let held = 1200; held < 6000; held += 5) {
    const { speed } = strainAt(held, limits, DEFAULTS)
    if (speed < 0) backwards++
    if (speed > 0) forwards++
  }
  assert.ok(backwards > 20 && forwards > backwards, `${backwards} back, ${forwards} forth`)
})

test("the jerks come at uneven times, in order, with a slip of the set depth", () => {
  const timeline = simulate(row, DEFAULTS)
  const limits = strainLimits(timeline, DEFAULTS)
  const found = jerks(10_000, limits, DEFAULTS)
  assert.ok(found.length > 15, `${found.length} jerks in ten seconds at ${DEFAULTS.strainPace}/s`)
  const gaps = found.slice(1).map((jerk, index) => jerk.at - (found[index]?.at ?? 0))
  assert.ok(gaps.every((gap) => gap >= 120))
  assert.ok(new Set(gaps.map((gap) => Math.round(gap))).size > gaps.length / 2, "not even")
  assert.ok(found.every((jerk) => jerk.depth > 0 && jerk.depth <= 0.9))
  // The first one is where the rise ends.
  assert.equal(found[0]?.at, DEFAULTS.windup + DEFAULTS.strainRise)
  // `from` leaves out those before it.
  assert.deepEqual(
    jerks(10_000, limits, DEFAULTS, 5000),
    found.filter((jerk) => jerk.at > 5000)
  )
  // A faster pace gives more of them; a deeper slip, deeper ones.
  assert.ok(jerks(10_000, limits, { ...DEFAULTS, strainPace: 8 }).length > found.length)
  const deeper = jerks(10_000, limits, { ...DEFAULTS, strainSlip: 0.5 })
  assert.ok((deeper[0]?.depth ?? 0) > (found[0]?.depth ?? 1))
})

test("a layout whose first strand lets go sooner is held shorter", () => {
  const early = { ...DEFAULTS, cheeseFirst: 0.3 }
  const sooner = strainLimits(simulate(row, early), early)
  const later = strainLimits(simulate(row, DEFAULTS), DEFAULTS)
  assert.ok(sooner.ceiling < later.ceiling)
})

test("an old stored set loads with the strain's settings from the defaults", () => {
  const old = { squeeze: 10, pull: 80 }
  const loaded = withDefaults(old)
  assert.equal(loaded.squeeze, 10)
  for (const key of Object.keys(DEFAULTS) as (keyof SplitParams)[]) {
    if (/^(strain|creak)/.test(key)) assert.equal(loaded[key], DEFAULTS[key], key)
  }
  assert.equal(withDefaults(old, COLUMN).strainDelay, COLUMN.strainDelay)
  // And a value outside its slider is held to it.
  assert.equal(withDefaults({ strainReach: 3 }).strainReach, 1)
  assert.equal(withDefaults({ strainDelay: -5 }).strainDelay, 60)
})

test("the panel hides the strain's settings at a reach of 0, and the creak's at no volume", () => {
  const knob = (key: string): Knob => {
    const found = GROUPS.flatMap((group) => group.knobs).find((each) => each.key === key)
    if (!found) throw new Error(key)
    return found
  }
  const shows = (key: string, params: SplitParams): boolean =>
    knob(key).shows?.({ params, column: false }) ?? true
  const off = { ...DEFAULTS, strainReach: 0 }
  assert.ok(shows("strainReach", off), "the reach itself stays, to turn it on")
  for (const each of strainKnobs()) assert.ok(!shows(each.key, off), each.key)
  for (const key of ["creakVolume", "creakPitch", "creakRough"]) assert.ok(!shows(key, off), key)
  const silent = { ...DEFAULTS, creakVolume: 0 }
  assert.ok(shows("creakVolume", silent))
  assert.ok(!shows("creakPitch", silent) && !shows("creakRough", silent))
  for (const each of strainKnobs()) assert.ok(shows(each.key, DEFAULTS), each.key)
  for (const key of ["creakVolume", "creakPitch", "creakRough"]) assert.ok(shows(key, DEFAULTS))
})

test("the creak follows the gum: louder when it moves, higher when it is tight, silent at 0", () => {
  const still = creakMoment(0.5, 0, DEFAULTS)
  assert.equal(still.gain, 0, "quiet where the gum holds")
  const slow = creakMoment(0.5, 0.1, DEFAULTS)
  const fast = creakMoment(0.5, 0.6, DEFAULTS)
  assert.ok(slow.gain > 0 && fast.gain > slow.gain)
  assert.ok(fast.gain <= DEFAULTS.creakVolume, "never above the volume")
  // A slip, backwards, is as loud as the same speed forwards.
  assert.equal(creakMoment(0.5, -0.3, DEFAULTS).gain, creakMoment(0.5, 0.3, DEFAULTS).gain)
  const slack = creakMoment(0, 0.3, DEFAULTS)
  const tight = creakMoment(1, 0.3, DEFAULTS)
  assert.ok(tight.pulseHz > slack.pulseHz)
  slack.bands.forEach((band, index) => {
    const other = tight.bands[index]
    assert.ok(other && other.hz > band.hz, "every resonance rises with the tension")
  })
  const hz = slack.bands.map((band) => band.hz)
  assert.ok(hz.length === 3 && hz[0] === DEFAULTS.creakPitch)
  assert.ok(hz[0]! < hz[1]! && hz[1]! < hz[2]!)
  assert.ok(Math.max(...tight.bands.map((band) => band.hz)) <= 4200)
  // The pitch and the roughness do what they say; the volume 0 is silence.
  assert.ok(
    creakMoment(0.5, 0.3, { ...DEFAULTS, creakPitch: 800 }).bands[0]!.hz >
      creakMoment(0.5, 0.3, DEFAULTS).bands[0]!.hz
  )
  assert.ok(
    creakMoment(0.5, 0.3, { ...DEFAULTS, creakRough: 1 }).noise >
      creakMoment(0.5, 0.3, { ...DEFAULTS, creakRough: 0 }).noise
  )
  assert.equal(creakMoment(1, 1, { ...DEFAULTS, creakVolume: 0 }).gain, 0)
  assert.deepEqual(creakMoment(0.4, 0.2, DEFAULTS), creakMoment(0.4, 0.2, DEFAULTS))
})

test("the label stays through the wind-up and leaves at the split's own pace", () => {
  const limits = strainLimits(simulate(row, DEFAULTS), DEFAULTS)
  const windup = limits.windup * 1000
  assert.equal(labelAt(0, limits, DEFAULTS), 1)
  assert.equal(labelAt(windup, limits, DEFAULTS), 1)
  assert.equal(labelAt(windup + DEFAULTS.labelOut, limits, DEFAULTS), 0)
  assert.ok(Math.abs(labelAt(windup + DEFAULTS.labelOut / 2, limits, DEFAULTS) - 0.5) < 1e-9)
  // Held, it does not come back in a slip: it is a function of the time, which only grows.
  let last = 1
  for (let held = 0; held < 5000; held += 10) {
    const label = labelAt(held, limits, DEFAULTS)
    assert.ok(label <= last)
    last = label
  }
  assert.equal(last, 0)
})

test("the stages of a strain: the wait, the wind-up, the pull in, the hold, and a tick per jerk", () => {
  const timeline = simulate(row, DEFAULTS)
  const marks = strainStagesOf(timeline, DEFAULTS)
  const end = strainLength(timeline, DEFAULTS)
  const limits = strainLimits(timeline, DEFAULTS)
  const windup = DEFAULTS.strainDelay + Math.round(limits.windup * 1000)
  const rise = windup + DEFAULTS.strainRise
  const spans = marks.filter((mark) => mark.to > mark.from)
  // In the order they happen, edge to edge.
  assert.deepEqual(
    spans.map((mark) => mark.stage),
    ["Wait", "Wind-up", "Pull in", "Hold"]
  )
  assert.deepEqual(spans[0], { stage: "Wait", from: 0, to: DEFAULTS.strainDelay })
  assert.deepEqual(spans[1], { stage: "Wind-up", from: DEFAULTS.strainDelay, to: windup })
  assert.deepEqual(spans[2], { stage: "Pull in", from: windup, to: rise })
  assert.deepEqual(spans[3], { stage: "Hold", from: rise, to: end })
  // The line is the wait, the wind-up, the pull in and two seconds, rounded up to a round number.
  assert.ok(end >= rise + 2000 && end < rise + 2000 + 500)
  assert.equal(end % 500, 0)
  // The ticks are the jerks inside the line, in the hold.
  const ticks = marks.filter((mark) => mark.to === mark.from)
  const expected = jerks(end - DEFAULTS.strainDelay, limits, DEFAULTS).map((jerk) =>
    Math.round(jerk.at + DEFAULTS.strainDelay)
  )
  assert.ok(ticks.length > 0)
  assert.deepEqual(
    ticks.map((mark) => mark.from),
    expected
  )
  assert.ok(ticks.every((mark) => mark.stage === "Hold" && mark.from >= rise && mark.from <= end))
  // A reach of 0 is a strain that is off: no jerks.
  const off = { ...DEFAULTS, strainReach: 0 }
  assert.equal(strainStagesOf(timeline, off).filter((mark) => mark.to === mark.from).length, 0)
  // No wind-up: the stage is left out, and the pull in starts at the end of the wait.
  const plain = { ...DEFAULTS, squeeze: 0 }
  const flat = strainStagesOf(simulate(row, plain), plain)
  assert.ok(!flat.some((mark) => mark.stage === "Wind-up"))
  assert.equal(flat.find((mark) => mark.stage === "Pull in")?.from, plain.strainDelay)
  // A slower pull in lengthens the line, and the stages are all the strain's.
  const slow = { ...DEFAULTS, strainRise: 2000 }
  assert.ok(strainLength(simulate(row, slow), slow) > end)
  for (const mark of marks) assert.ok(STAGES_OF.strain.includes(mark.stage), mark.stage)
})

test("every setting belongs to one motion and to one stage of that motion", () => {
  const keys = new Set<string>()
  for (const group of GROUPS) {
    for (const knob of group.knobs) {
      assert.ok(!keys.has(knob.key), `${knob.key} is in two groups`)
      keys.add(knob.key)
      assert.ok(
        STAGES_OF[group.motion].includes(knob.stage),
        `${knob.key} is the ${group.motion}'s, and its stage ${knob.stage} is not`
      )
      const other = group.motion === "split" ? "strain" : "split"
      // The wind-up is the one stage the two share: the split's own settings are in it.
      if (knob.stage !== "Wind-up") assert.ok(!STAGES_OF[other].includes(knob.stage), knob.key)
    }
  }
  // The strain's settings, and the creak, are the strain's; the ploop and the merge the split's.
  const motionOf = (key: string) =>
    GROUPS.find((group) => group.knobs.some((knob) => knob.key === key))?.motion
  for (const key of ["strainReach", "strainReturn", "creakVolume", "creakPitch", "creakRough"]) {
    assert.equal(motionOf(key), "strain", key)
  }
  for (const key of ["squeeze", "windup", "volume", "mergeRate"])
    assert.equal(motionOf(key), "split")
  // Each motion has a stage for every setting, and every one of its stages has a setting or a mark.
  for (const motion of ["split", "strain"] as const) {
    const used = new Set(
      GROUPS.filter((group) => group.motion === motion).flatMap((g) => g.knobs.map((k) => k.stage))
    )
    assert.ok(used.size > 0)
    for (const stage of used) assert.ok(STAGES_OF[motion].includes(stage))
  }
})
