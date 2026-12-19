import { test } from "node:test"
import assert from "node:assert/strict"
import { COLUMN, DEFAULTS, type SplitParams } from "./params.ts"
import { GROUPS, STAGES_OF, hintLengthOf, hintStagesOf, withDefaults } from "./knobs.ts"
import { easeOut, hintAt, hintMarks, plan, pulse, twitchLength } from "./hint.ts"
import { simulate, type Geometry } from "./sim.ts"
import { strainAt, strainLimits } from "./strain.ts"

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

const layouts: [string, Geometry, SplitParams][] = [
  ["row", row, DEFAULTS],
  ["column", column, COLUMN],
]

for (const [name, geometry, params] of layouts) {
  const limits = strainLimits(simulate(geometry, params), params)
  const mouse = { holdMe: true }

  test(`${name}: a round is the wait, two twitches, the two words, the way back`, () => {
    const steps = plan(limits, params, mouse)
    assert.equal(steps.wait, 6000)
    assert.equal(steps.twitches.length, 2)
    assert.equal(steps.twitches[1]!.from - steps.twitches[0]!.from, 3000)
    const lastEnd = steps.twitches[1]!.to
    assert.equal(steps.pssst, lastEnd + 2000)
    assert.equal(steps.hold, lastEnd + 4000)
    assert.equal(steps.leave, lastEnd + 8000)
    assert.equal(steps.end, lastEnd + 8000 + 800)
    assert.deepEqual(
      hintMarks(limits, params, mouse).map((mark) => mark.stage),
      ["Wait", "Twitch", "Twitch", "pssst…", "hold me!", "Back"]
    )
  })

  test(`${name}: the pill's own words rest at 1 before the round and after it`, () => {
    const steps = plan(limits, params, mouse)
    for (const time of [0, 5999, steps.end, steps.end + 5000]) {
      const hint = hintAt(time, limits, params, mouse)
      assert.deepEqual([hint.pill, hint.pssst, hint.hold], [1, 0, 0], `at ${time}`)
      assert.equal(hint.twitch, undefined)
      assert.equal(hint.moment, undefined)
    }
  })

  test(`${name}: a twitch is the strain's own path, then let go by its own return`, () => {
    const steps = plan(limits, params, mouse)
    const first = steps.twitches[0]!
    const pulled = strainAt(params.hintTwitch, limits, params)
    for (const held of [1, 100, 230, 450]) {
      const hint = hintAt(first.from + held, limits, params, mouse)
      const strain = strainAt(held, limits, params)
      assert.equal(hint.moment, "twitch")
      assert.equal(hint.twitch?.phase, "pull")
      assert.equal(hint.twitch?.playhead, strain.playhead)
    }
    // It never goes past where the strain would be at that time, so never past the ceiling.
    assert.ok(pulled.playhead > 0 && pulled.playhead < limits.ceiling)
    // Let go, it eases back at the strain's return rate and is gone when the twitch ends.
    const back = hintAt(first.pull + 20, limits, params, mouse)
    assert.equal(back.twitch?.phase, "back")
    assert.ok(back.twitch!.speed < 0)
    assert.ok(
      Math.abs(back.twitch!.playhead - (pulled.playhead - params.strainReturn * 0.02)) < 1e-9
    )
    assert.equal(hintAt(first.to - 1, limits, params, mouse).twitch?.phase, "back")
    assert.equal(hintAt(first.to, limits, params, mouse).twitch, undefined)
    assert.ok(Math.abs(twitchLength(limits, params) - (first.to - first.from)) < 1e-9)
  })

  test(`${name}: the words rise in, one set out as the next comes, never on each other`, () => {
    const steps = plan(limits, params, mouse)
    let sawBoth = 0
    for (let time = steps.pssst!; time <= steps.end; time += 5) {
      const hint = hintAt(time, limits, params, mouse)
      for (const value of [hint.pill, hint.pssst, hint.hold]) {
        assert.ok(value >= 0 && value <= 1, `${value} at ${time}`)
      }
      // The pill's words and "pssst…" are never both more than half in.
      if (hint.pill > 0.5 && hint.pssst > 0.5) sawBoth++
    }
    assert.equal(sawBoth, 0)
    const settled = hintAt(steps.pssst! + steps.rise, limits, params, mouse)
    assert.deepEqual([settled.pill, settled.pssst, settled.hold], [0, 1, 0])
    assert.equal(settled.moment, "pssst")
    const holding = hintAt(steps.hold! + steps.rise, limits, params, mouse)
    assert.deepEqual([holding.pill, holding.pssst, holding.hold], [0, 1, 1])
    assert.equal(holding.moment, "hold")
    const back = hintAt(steps.leave! + steps.rise, limits, params, mouse)
    assert.deepEqual([back.pill, back.pssst, back.hold], [1, 0, 0])
  })

  test(`${name}: with nothing to hold, the round is the twitches and "pssst…" only`, () => {
    const steps = plan(limits, params, { holdMe: false })
    assert.equal(steps.hold, undefined)
    assert.equal(steps.leave, steps.pssst! + 4000)
    const hint = hintAt(steps.pssst! + 3000, limits, params, { holdMe: false })
    assert.equal(hint.hold, 0)
    assert.equal(hint.pssst, 1)
    assert.deepEqual(
      hintMarks(limits, params, { holdMe: false }).map((mark) => mark.stage),
      ["Wait", "Twitch", "Twitch", "pssst…", "Back"]
    )
  })

  test(`${name}: an input cuts the round: what has begun goes on, nothing new starts`, () => {
    const full = plan(limits, params, mouse)
    // In the gap between the twitches: the second never starts, and there are no words.
    const gap = full.twitches[0]!.to + 500
    const early = plan(limits, params, { ...mouse, cut: gap })
    assert.equal(early.twitches.length, 1)
    assert.equal(early.pssst, undefined)
    assert.equal(early.end, full.twitches[0]!.to)
    assert.equal(hintAt(gap, limits, params, { ...mouse, cut: gap }).pill, 1)
    // During "pssst…": "hold me!" never comes, "pssst…" stays its time and leaves by the rise.
    const cut = full.pssst! + 1000
    const during = plan(limits, params, { ...mouse, cut })
    assert.equal(during.hold, undefined)
    assert.equal(during.leave, full.leave)
    const still = hintAt(full.hold! + 100, limits, params, { ...mouse, cut })
    assert.deepEqual([still.pssst, still.hold], [1, 0])
    const leaving = hintAt(full.leave! + 100, limits, params, { ...mouse, cut })
    assert.ok(leaving.pssst < 1 && leaving.pssst > 0 && leaving.hold === 0)
    // During "hold me!": both stay their time.
    const late = { ...mouse, cut: full.hold! + 500 }
    assert.equal(plan(limits, params, late).hold, full.hold)
    assert.equal(hintAt(full.leave! - 1, limits, params, late).hold, 1)
  })

  test(`${name}: the pulse says when the round next moves, and 0 while it does`, () => {
    const steps = plan(limits, params, mouse)
    assert.equal(pulse(0, limits, params, mouse), steps.twitches[0]!.from)
    assert.equal(pulse(steps.twitches[0]!.from + 10, limits, params, mouse), 0)
    assert.equal(
      pulse(steps.twitches[0]!.to + 100, limits, params, mouse),
      steps.twitches[1]!.from - steps.twitches[0]!.to - 100
    )
    assert.equal(pulse(steps.pssst! + 10, limits, params, mouse), 0)
    assert.equal(
      pulse(steps.pssst! + steps.rise + 1, limits, params, mouse),
      steps.hold! - steps.pssst! - steps.rise - 1
    )
    assert.equal(pulse(steps.end, limits, params, mouse), Infinity)
  })

  test(`${name}: a strain that is off has no twitch, and the words follow the wait`, () => {
    const off = { ...params, strainReach: 0 }
    const none = plan(limits, off, mouse)
    assert.equal(none.twitches.length, 0)
    assert.equal(none.pssst, none.wait + 2000)
    const noTwitches = plan(limits, { ...params, hintTwitches: 0 }, mouse)
    assert.equal(noTwitches.twitches.length, 0)
  })

  test(`${name}: every setting within its slider gives a round that ends`, () => {
    for (const knob of GROUPS.flatMap((group) => group.knobs).filter((each) =>
      /^hint/.test(each.key)
    )) {
      for (const value of [knob.min, knob.max]) {
        const set = { ...params, [knob.key]: value }
        const here = strainLimits(simulate(geometry, set), set)
        for (const holdMe of [true, false]) {
          const steps = plan(here, set, { holdMe })
          assert.ok(Number.isFinite(steps.end) && steps.end > steps.wait, `${knob.key} ${value}`)
          for (let time = 0; time <= steps.end + 100; time += 37) {
            const hint = hintAt(time, here, set, { holdMe })
            for (const share of [hint.pill, hint.pssst, hint.hold])
              assert.ok(share >= 0 && share <= 1)
            if (hint.twitch) {
              assert.ok(hint.twitch.playhead >= 0 && hint.twitch.playhead <= here.ceiling + 1e-9)
              assert.ok(hint.twitch.tension >= 0 && hint.twitch.tension <= 1)
            }
          }
          assert.equal(hintAt(steps.end, here, set, { holdMe }).pill, 1)
        }
      }
    }
  })

  test(`${name}: the lab's line is the round, spans in order`, () => {
    const timeline = simulate(geometry, params)
    const marks = hintStagesOf(timeline, params, true)
    assert.equal(marks[0]?.from, 0)
    for (const [index, mark] of marks.entries()) {
      assert.ok(mark.to > mark.from)
      const next = marks[index + 1]
      if (next) assert.ok(next.from >= mark.to - 1)
      assert.ok(STAGES_OF.hint.includes(mark.stage))
    }
    assert.equal(marks[marks.length - 1]?.to, hintLengthOf(timeline, params, true))
    assert.ok(Number.isInteger(hintLengthOf(timeline, params, true)))
  })
}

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
  const given = withDefaults({ hintWait: 100, hintTwitches: 2.6, hintStay: 5000 })
  assert.equal(given.hintWait, 1000)
  assert.equal(given.hintTwitches, 3)
  assert.equal(given.hintStay, 5000)
})
