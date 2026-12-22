import assert from "node:assert/strict"
import { test } from "node:test"
import { TOO_FEW } from "./usage-findings.ts"
import { STANDARD, countTrend, judge, measureOf, rule, shareTrend } from "./usage-standard.ts"

const step = measureOf("path-step")
const folded = measureOf("pair-folded")
const errors = measureOf("script-errors")

test("each measure has an id once, a direction and thresholds in the right order", () => {
  assert.equal(new Set(STANDARD.map((m) => m.id)).size, STANDARD.length)
  for (const m of STANDARD) {
    if (m.direction === "less-is-better") assert.ok(m.good < m.bad, m.id)
    else assert.ok(m.good > m.bad, m.id)
  }
  assert.throws(() => measureOf("countries"))
})

test("less is better: good up to its value, bad from its value, between with no mark", () => {
  assert.equal(judge(folded, 1, 10), "good")
  assert.equal(judge(folded, 2, 10), "between")
  assert.equal(judge(folded, 3, 10), "bad")
  assert.equal(judge(folded, 0, 10), "good")
})

test("more is better: good from its value, bad under its value", () => {
  assert.equal(judge(step, 8, 10), "good")
  assert.equal(judge(step, 7, 10), "between")
  assert.equal(judge(step, 5, 10), "between")
  assert.equal(judge(step, 4, 10), "bad")
})

test("a share with fewer than TOO_FEW visits in its base is not judged", () => {
  assert.equal(judge(folded, TOO_FEW - 1, TOO_FEW - 1), "too-few")
  assert.equal(judge(step, 0, TOO_FEW - 1), "too-few")
  assert.equal(judge(folded, TOO_FEW, TOO_FEW), "bad")
})

test("script errors: a count with no base minimum, bad from one visit", () => {
  assert.equal(judge(errors, 0, 0), "good")
  assert.equal(judge(errors, 1, 1), "bad")
  assert.equal(judge(errors, 1, 1000), "bad")
})

test("a share's trend: points, the margin, and a colour by the measure's direction", () => {
  assert.deepEqual(shareTrend(folded, { x: 5, y: 10 }, { x: 2, y: 10 }), {
    arrow: "↑",
    by: 30,
    tone: "bad",
  })
  assert.deepEqual(shareTrend(folded, { x: 1, y: 10 }, { x: 4, y: 10 }), {
    arrow: "↓",
    by: 30,
    tone: "good",
  })
  assert.deepEqual(shareTrend(step, { x: 9, y: 10 }, { x: 6, y: 10 }), {
    arrow: "↑",
    by: 30,
    tone: "good",
  })
  assert.deepEqual(shareTrend(step, { x: 6, y: 10 }, { x: 9, y: 10 })?.tone, "bad")
  // Under the margin: no mark.
  assert.equal(shareTrend(folded, { x: 3, y: 10 }, { x: 2, y: 10 }), null)
  assert.equal(shareTrend(null, { x: 9, y: 10 }, { x: 1, y: 10 })?.tone, "ink")
})

test("no trend with no period before or a base too small on either side", () => {
  assert.equal(shareTrend(folded, { x: 5, y: 10 }, null), null)
  assert.equal(shareTrend(folded, { x: 5, y: 7 }, { x: 1, y: 10 }), null)
  assert.equal(shareTrend(folded, { x: 5, y: 10 }, { x: 1, y: 7 }), null)
  assert.equal(countTrend(null, 5, null), null)
})

test("a count's trend: the difference, in ink with no direction; none from 0 or unmoved", () => {
  assert.deepEqual(countTrend(null, 12, 5), { arrow: "↑", by: 7, tone: "ink" })
  assert.equal(countTrend(null, 5, 5), null)
  // A plain count from nothing: no mark; a judged count from nothing moves.
  assert.equal(countTrend(null, 57, 0), null)
  assert.deepEqual(countTrend(errors, 0, 2), { arrow: "↓", by: 2, tone: "good" })
  assert.deepEqual(countTrend(errors, 2, 0), { arrow: "↑", by: 2, tone: "bad" })
})

test("the rule in words", () => {
  assert.deepEqual(rule(step), { good: "80% or more", bad: "under 50%" })
  assert.deepEqual(rule(folded), { good: "up to 10%", bad: "30% or more" })
  assert.deepEqual(rule(measureOf("under-30-fps")), { good: "up to 5%", bad: "20% or more" })
  assert.deepEqual(rule(errors), { good: "none", bad: "one or more (judged even with few visits)" })
})
