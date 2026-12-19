import { test } from "node:test"
import assert from "node:assert/strict"
import { COLUMN, DEFAULTS, type SplitParams } from "./params.ts"
import { GROUPS, STAGES_OF, hintLengthOf, hintStagesOf, withDefaults } from "./knobs.ts"
import { easeOut, hintAt, hintMarks, plan, pulse, twitchLength, type HintSize } from "./hint.ts"
import {
  DAMPING,
  EPSILON,
  STEP_SETTLE_MS,
  TWITCH_MS,
  TWITCH_PEAK,
  WIDEST_PX,
  WIDEST_TWITCH_PX,
  heightFor,
  kick,
  pillPath,
  step,
} from "./rubber.ts"

const layouts: [string, SplitParams, HintSize][] = [
  // The widths a pill of the cover has: 168 at rest, and the words that fit "pssst…" and
  // "pssst… hold me!" with the pill's room (24 px) at the ends.
  ["row", DEFAULTS, { width: 168, height: 40, pssst: 104, hold: 190 }],
  ["column", COLUMN, { width: 168, height: 40, pssst: 104, hold: 190 }],
]

for (const [name, params, size] of layouts) {
  const mouse = { holdMe: true }
  const given = { ...mouse, size }
  const none = { holdMe: false, size }

  test(`${name}: a round is the wait, two wobbles, the two words, the way back`, () => {
    const steps = plan(params, mouse)
    assert.equal(steps.wait, 6000)
    assert.equal(steps.twitches.length, 2)
    assert.equal(steps.twitches[1]!.from - steps.twitches[0]!.from, 3000)
    const lastEnd = steps.twitches[1]!.to
    assert.equal(steps.twitches[0]!.to - steps.twitches[0]!.from, twitchLength())
    assert.equal(steps.pssst, lastEnd + 2000)
    assert.equal(steps.hold, lastEnd + 4000)
    assert.equal(steps.leave, lastEnd + 8000)
    // The round is over when the pill's last spring has settled, not before the words are back.
    assert.equal(steps.end, lastEnd + 8000 + 0.25 * 800 + STEP_SETTLE_MS)
    assert.ok(steps.end > steps.leave! + steps.rise)
    assert.deepEqual(
      hintMarks(params, mouse).map((mark) => mark.stage),
      ["Wait", "Twitch", "Twitch", "pssst…", "hold me!", "Back"]
    )
  })

  test(`${name}: at rest before the round and, exactly, after it`, () => {
    const steps = plan(params, mouse)
    for (const time of [0, 5999, steps.end, steps.end + 5000]) {
      const hint = hintAt(time, params, given)
      assert.deepEqual([hint.pill, hint.pssst, hint.hold], [1, 0, 0], `at ${time}`)
      assert.deepEqual(hint.shape, { width: 168, height: 40 }, `at ${time}`)
      assert.equal(hint.twitch, undefined)
      assert.equal(hint.moment, undefined)
    }
    // Between the two wobbles, and between the wobbles and the words, it is at rest too.
    const first = steps.twitches[0]!
    for (const time of [first.to, first.to + 1000, steps.pssst! - 1]) {
      assert.deepEqual(hintAt(time, params, given).shape, { width: 168, height: 40 }, `at ${time}`)
    }
  })

  test(`${name}: a twitch is wider, then narrower, round at every moment, and settles`, () => {
    const first = plan(params, mouse).twitches[0]!
    let widest = 0
    let narrowest = Infinity
    let last: number | undefined
    for (let held = 1; held < twitchLength(); held += 2) {
      const hint = hintAt(first.from + held, params, given)
      assert.equal(hint.moment, "twitch")
      const { width, height } = hint.shape
      widest = Math.max(widest, width)
      narrowest = Math.min(narrowest, width)
      // Wider is thinner, narrower is taller; never a pill shorter than half its height.
      assert.ok((width - 168) * (height - 40) <= 1e-9)
      assert.ok(width > height)
      last = width
    }
    // The first peak is about a tenth of its width wider, and then it goes under rest.
    assert.ok(Math.abs(widest - 168 * (1 + TWITCH_PEAK)) < 0.5, `widest ${widest}`)
    assert.ok(narrowest < 168 - 1, `narrowest ${narrowest}`)
    assert.ok(narrowest > 168 - 168 * TWITCH_PEAK, `narrowest ${narrowest}`)
    // The wobble is small by its end, and the pill is exactly at rest the moment it ends.
    assert.ok(Math.abs(last! - 168) < EPSILON * 1.5)
    assert.deepEqual(hintAt(first.to, params, given).shape, { width: 168, height: 40 })
    assert.equal(hintAt(first.to, params, given).twitch, undefined)
  })

  test(`${name}: each change of the words is a step with an overshoot, and each width is reached`, () => {
    const steps = plan(params, mouse)
    const rise = steps.rise
    const widthAt = (time: number): number => hintAt(time, params, given).shape.width
    const range = (from: number, to: number): number[] => {
      const found: number[] = []
      for (let time = from; time < to; time += 4) found.push(widthAt(time))
      return found
    }
    // Rest to "pssst…": narrower, past it a little, then it stays.
    const toPssst = range(steps.pssst!, steps.hold!)
    assert.equal(toPssst[0], 168)
    assert.ok(Math.min(...toPssst) < 104 - 2, "it overshoots the narrow width")
    assert.ok(Math.min(...toPssst) > 104 - 0.5 * (168 - 104), "by less than half the change")
    assert.ok(Math.abs(widthAt(steps.hold! - 1) - 104) < EPSILON * 2)
    // "pssst…" to "hold me!": wider, past it, then it stays.
    const toHold = range(steps.hold!, steps.leave!)
    assert.ok(Math.max(...toHold) > 190 + 2, "it overshoots the wide width")
    assert.ok(Math.abs(widthAt(steps.leave! - 1) - 190) < EPSILON * 2)
    // Back to its own: narrower than "hold me!", past its own width on the way, and at rest at the end.
    const back = range(steps.leave!, steps.end)
    assert.ok(Math.min(...back) < 168 - 1, "it overshoots rest")
    assert.ok(Math.abs(back[back.length - 1]! - 168) < EPSILON * 2)
    assert.equal(widthAt(steps.end), 168)
    // The words are never wider than the pill at the moment they are in: while "hold me!" stands
    // the pill is at least as wide as its words and their room.
    assert.ok(widthAt(steps.leave! - 1) >= 190 - EPSILON * 2)
    // A moment needs none before it: a time asked alone says what it says in a run.
    for (const time of [steps.pssst! + 300, steps.hold! + 120, steps.leave! + 500]) {
      assert.equal(widthAt(time), widthAt(time))
    }
    assert.ok(rise > 0)
  })

  test(`${name}: the pill is a pill at every moment: height never below half its own`, () => {
    const steps = plan(params, mouse)
    for (let time = 0; time <= steps.end; time += 7) {
      const { width, height } = hintAt(time, params, given).shape
      assert.ok(Number.isFinite(width) && Number.isFinite(height))
      assert.ok(width > height && height >= 20, `${width} x ${height} at ${time}`)
    }
  })

  test(`${name}: the pill has its own height at every settled width, and the twitch goes both ways`, () => {
    const steps = plan(params, mouse)
    for (const time of [steps.hold! - 1, steps.leave! - 1, steps.end - 1]) {
      const { height } = hintAt(time, params, given).shape
      assert.ok(Math.abs(height - 40) < 0.05, `height ${height} at ${time}`)
    }
    // Wider than where it is going is thinner, narrower is taller; no jump at a step's start.
    const start = steps.pssst! + 0.25 * steps.rise
    assert.equal(hintAt(start + 1, params, given).shape.height < 40 + 0.5, true)
    assert.ok(Math.abs(hintAt(start + 1, params, given).shape.height - 40) < 0.3)
    const first = steps.twitches[0]!.from
    let down = 0
    let up = 0
    for (let held = 0; held < twitchLength(); held += 2) {
      const { width } = hintAt(first + held, params, given).shape
      up = Math.max(up, width - 168)
      down = Math.min(down, width - 168)
    }
    assert.ok(up > 13 && down < -6.5, `+${up} ${down}`)
  })

  test(`${name}: "pssst…" moves aside with the pill's width, and "hold me!" rises in inside it`, () => {
    const steps = plan(params, mouse)
    assert.equal(hintAt(steps.hold! - 1, params, given).slide, 0)
    assert.equal(hintAt(steps.hold!, params, given).hold, 0)
    let last = 0
    for (let time = steps.hold!; time < steps.leave!; time += 3) {
      const hint = hintAt(time, params, given)
      const share = Math.min(1, Math.max(0, (hint.shape.width - 104) / 86))
      assert.ok(Math.abs(hint.slide - share) < 1e-9)
      // The word is seen only once the pill has grown to take it.
      if (hint.hold > 0) assert.ok(hint.slide >= 0.85)
      last = hint.slide
    }
    assert.equal(last, 1)
    // Held at 1 through the way back, so the words stay centred in the pill as it shrinks.
    assert.equal(hintAt(steps.leave! + 100, params, given).slide, 1)
    // With no "hold me!", "pssst…" stays where it is.
    const only = plan(params, { holdMe: false })
    assert.equal(hintAt(only.leave! + 300, params, none).slide, 0)
    assert.equal(hintAt(only.pssst! + 1000, params, none).slide, 0)
  })

  test(`${name}: the spring adds up: two steps are the sum of each alone`, () => {
    // At 40 ms after the "hold me!" step the "pssst…" step has been going for 40 ms + the gap.
    const steps = plan(params, mouse)
    const time = steps.hold! + 40
    const at = (target: number): number => target * step(time)
    assert.ok(at(1) > 0)
    const both = hintAt(time, params, given).shape.width
    const pssst = 168 + (104 - 168) * step(time - (steps.pssst! + 200))
    const added = (190 - 104) * step(time - steps.hold!)
    assert.ok(Math.abs(both - (pssst + added)) < 1e-9)
  })

  test(`${name}: the words rise in, one set out as the next comes, never on each other`, () => {
    const steps = plan(params, mouse)
    let sawBoth = 0
    for (let time = steps.pssst!; time <= steps.end; time += 5) {
      const hint = hintAt(time, params, given)
      for (const value of [hint.pill, hint.pssst, hint.hold]) {
        assert.ok(value >= 0 && value <= 1, `${value} at ${time}`)
      }
      // The pill's words and "pssst…" are never both more than half in.
      if (hint.pill > 0.5 && hint.pssst > 0.5) sawBoth++
    }
    assert.equal(sawBoth, 0)
    const settled = hintAt(steps.pssst! + steps.rise, params, given)
    assert.deepEqual([settled.pill, settled.pssst, settled.hold], [0, 1, 0])
    assert.equal(settled.moment, "pssst")
    const holding = hintAt(steps.hold! + steps.rise, params, given)
    assert.deepEqual([holding.pill, holding.pssst, holding.hold], [0, 1, 1])
    assert.equal(holding.moment, "hold")
    const back = hintAt(steps.leave! + steps.rise, params, given)
    assert.deepEqual([back.pill, back.pssst, back.hold], [1, 0, 0])
  })

  test(`${name}: with nothing to hold, the round is the twitches and "pssst…" only`, () => {
    const steps = plan(params, { holdMe: false })
    assert.equal(steps.hold, undefined)
    assert.equal(steps.leave, steps.pssst! + 4000)
    const hint = hintAt(steps.pssst! + 3000, params, none)
    assert.equal(hint.hold, 0)
    assert.equal(hint.pssst, 1)
    assert.ok(Math.abs(hint.shape.width - 104) < EPSILON * 2)
    assert.deepEqual(
      hintMarks(params, { holdMe: false }).map((mark) => mark.stage),
      ["Wait", "Twitch", "Twitch", "pssst…", "Back"]
    )
  })

  test(`${name}: an input cuts the round: what has begun goes on, nothing new starts`, () => {
    const full = plan(params, mouse)
    // In the gap between the twitches: the second never starts, and there are no words.
    const gap = full.twitches[0]!.to + 500
    const early = plan(params, { ...mouse, cut: gap })
    assert.equal(early.twitches.length, 1)
    assert.equal(early.pssst, undefined)
    assert.equal(early.end, full.twitches[0]!.to)
    assert.equal(hintAt(gap, params, { ...given, cut: gap }).pill, 1)
    assert.deepEqual(hintAt(gap, params, { ...given, cut: gap }).shape, { width: 168, height: 40 })
    // During "pssst…": "hold me!" never comes, "pssst…" stays its time and leaves by the rise.
    const cut = full.pssst! + 1000
    const during = plan(params, { ...mouse, cut })
    assert.equal(during.hold, undefined)
    assert.equal(during.leave, full.leave)
    const still = hintAt(full.hold! + 100, params, { ...given, cut })
    assert.deepEqual([still.pssst, still.hold], [1, 0])
    assert.ok(Math.abs(still.shape.width - 104) < EPSILON * 2, "it stays the width of its words")
    const leaving = hintAt(full.leave! + 100, params, { ...given, cut })
    assert.ok(leaving.pssst < 1 && leaving.pssst > 0 && leaving.hold === 0)
    // ... and goes back to its own width from the width of "pssst…", and rests there.
    const gone = hintAt(during.end, params, { ...given, cut })
    assert.deepEqual(gone.shape, { width: 168, height: 40 })
    const mid = hintAt(full.leave! + 300, params, { ...given, cut })
    assert.ok(mid.shape.width > 104 && mid.shape.width < 190)
    // During "hold me!": both stay their time.
    const late = { ...given, cut: full.hold! + 500 }
    assert.equal(plan(params, late).hold, full.hold)
    assert.equal(hintAt(full.leave! - 1, params, late).hold, 1)
  })

  test(`${name}: the pulse says when the round next moves, and 0 while it does`, () => {
    const steps = plan(params, mouse)
    assert.equal(pulse(0, params, mouse), steps.twitches[0]!.from)
    assert.equal(pulse(steps.twitches[0]!.from + 10, params, mouse), 0)
    assert.equal(
      pulse(steps.twitches[0]!.to + 100, params, mouse),
      steps.twitches[1]!.from - steps.twitches[0]!.to - 100
    )
    assert.equal(pulse(steps.pssst! + 10, params, mouse), 0)
    // While a spring has not settled it draws every frame, after the words have stopped rising.
    assert.equal(pulse(steps.pssst! + steps.rise + 1, params, mouse), 0)
    assert.equal(
      pulse(steps.pssst! + 0.25 * steps.rise + STEP_SETTLE_MS, params, mouse),
      steps.hold! - (steps.pssst! + 0.25 * steps.rise + STEP_SETTLE_MS)
    )
    assert.equal(pulse(steps.end, params, mouse), Infinity)
    // The clock never sleeps while the pill moves by more than what counts as settled.
    for (let time = 0; time < steps.end; time += 13) {
      const here = hintAt(time, params, given).shape.width
      const moved = Math.abs(here - hintAt(time + 13, params, given).shape.width)
      // It may sleep only until the next step, which wakes it before the next sample.
      if (moved > EPSILON)
        assert.ok(pulse(time, params, mouse) < 13, `asleep while moving at ${time}`)
    }
  })

  test(`${name}: the twitch needs no strain, and none in the round is the words only`, () => {
    const off = { ...params, strainReach: 0 }
    assert.equal(plan(off, mouse).twitches.length, 2)
    const noTwitches = plan({ ...params, hintTwitches: 0 }, mouse)
    assert.equal(noTwitches.twitches.length, 0)
    assert.equal(noTwitches.pssst, noTwitches.wait + 2000)
  })

  test(`${name}: every setting within its slider gives a round that ends`, () => {
    for (const knob of GROUPS.flatMap((group) => group.knobs).filter((each) =>
      /^hint/.test(each.key)
    )) {
      for (const value of [knob.min, knob.max]) {
        const set = { ...params, [knob.key]: value }
        for (const holdMe of [true, false]) {
          const steps = plan(set, { holdMe })
          assert.ok(Number.isFinite(steps.end) && steps.end > steps.wait, `${knob.key} ${value}`)
          for (let time = 0; time <= steps.end + 100; time += 37) {
            const hint = hintAt(time, set, { holdMe, size })
            for (const share of [hint.pill, hint.pssst, hint.hold])
              assert.ok(share >= 0 && share <= 1)
            assert.ok(hint.shape.width > hint.shape.height)
            if (hint.twitch) {
              assert.ok(hint.twitch.tension >= 0 && hint.twitch.tension <= 1)
              assert.ok(hint.twitch.speed >= 0 && hint.twitch.speed <= 1 + 1e-9)
            }
          }
          const end = hintAt(steps.end, set, { holdMe, size })
          assert.equal(end.pill, 1)
          assert.deepEqual(end.shape, { width: 168, height: 40 })
        }
      }
    }
  })

  test(`${name}: the lab's line is the round, spans in order`, () => {
    const marks = hintStagesOf(params, true)
    assert.equal(marks[0]?.from, 0)
    for (const [index, mark] of marks.entries()) {
      assert.ok(mark.to > mark.from)
      const next = marks[index + 1]
      if (next) assert.ok(next.from >= mark.to - 1)
      assert.ok(STAGES_OF.hint.includes(mark.stage))
    }
    assert.equal(marks[marks.length - 1]?.to, hintLengthOf(params, true))
    assert.ok(Number.isInteger(hintLengthOf(params, true)))
  })
}

test("the spring: a step arrives, overshoots, and is within a pixel of the widest change when it settles", () => {
  assert.equal(step(0), 0)
  assert.equal(step(-5), 0)
  assert.ok(Math.abs(step(STEP_SETTLE_MS) - 1) * WIDEST_PX <= EPSILON)
  let peak = 0
  for (let t = 0; t < 600; t++) peak = Math.max(peak, step(t))
  // The first overshoot of a damped spring: exp(-pi z / sqrt(1 - z z)).
  const expected = Math.exp((-Math.PI * DAMPING) / Math.sqrt(1 - DAMPING * DAMPING))
  assert.ok(Math.abs(peak - 1 - expected) < 0.01, `overshoot ${peak - 1}`)
  // A twitch is +1 at its first peak, then goes under, and is gone when it settles.
  let top = 0
  let bottom = 0
  for (let t = 0; t < 600; t++) {
    top = Math.max(top, kick(t))
    bottom = Math.min(bottom, kick(t))
  }
  assert.ok(Math.abs(top - 1) < 0.01)
  // Each swing is about half the one before: both sides of rest are seen.
  assert.ok(bottom < -0.45 && bottom > -0.6, `trough ${bottom}`)
  assert.ok(Math.abs(kick(TWITCH_MS)) * WIDEST_TWITCH_PX * TWITCH_PEAK <= EPSILON * 1.5)
  assert.ok(TWITCH_MS < 1000 && STEP_SETTLE_MS < 1000)
  // The pill's path: round ends of half the height, at any width.
  assert.match(pillPath(168, 40), /A 20 20 0 0 1/)
  assert.equal(heightFor(0, 168, 40), 40)
  assert.ok(heightFor(20, 168, 40) < 40, "wider than where it is going: thinner")
  assert.ok(heightFor(-20, 168, 40) > 40, "narrower than where it is going: taller")
})

test("the rise is the cover's ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)", () => {
  assert.equal(easeOut(0), 0)
  assert.equal(easeOut(1), 1)
  let last = 0
  for (let share = 0; share <= 1; share += 0.01) {
    const value = easeOut(share)
    assert.ok(value >= last - 1e-9)
    last = value
  }
  // Fast at the start: well over half the way at a fifth of the time.
  assert.ok(easeOut(0.2) > 0.5)
})

test("an old set loads, and the hint's settings fall back to the defaults", () => {
  const old = withDefaults({ squeeze: 10, strainReach: 0.5 })
  assert.equal(old.hintWait, DEFAULTS.hintWait)
  assert.equal(old.hintTwitches, DEFAULTS.hintTwitches)
  // A set from before #399 carries the twitch's pull: it is ignored, and the rest is read.
  const pulled = withDefaults({ hintTwitch: 500, hintWait: 7000 })
  assert.equal(pulled.hintWait, 7000)
  assert.equal("hintTwitch" in pulled, false)
  const given = withDefaults({ hintWait: 100, hintTwitches: 2.6, hintStay: 5000 })
  assert.equal(given.hintWait, 1000)
  assert.equal(given.hintTwitches, 3)
  assert.equal(given.hintStay, 5000)
})
