// The standard of the Usage room's "Every count" (#415): which numbers are good, which want a
// look, and how a move since the period before reads. Pure: no page, no store.
//
// These are starting values. Jan changes them here; the page's "How this is judged" is drawn
// from this table, so the page and the rule never disagree.
//
// A measure is a share of a base (`unit: "share"`): `good` and `bad` are fractions of that base.
// With fewer than TOO_FEW visits in the base it is not judged ("too-few").
// The one exception is script errors (`unit: "count"`): judged on the count itself, with no
// base minimum, because a single visit with an error is already worth a look.
//
// Measures with no direction (countries, pages, controls, fun against cv, the device mix) are
// not here on purpose: they are drawn without a colour.

import { TOO_FEW, TREND_MARGIN, TREND_MIN_BASE } from "./usage-findings.ts"

export type Direction = "more-is-better" | "less-is-better"

export interface Measure {
  id: string
  /** Plain words, as the page's "How this is judged" names it. */
  label: string
  direction: Direction
  unit: "share" | "count"
  /** more-is-better: good from this share; less-is-better: good up to it. */
  good: number
  /** more-is-better: bad under this share; less-is-better: bad from it. */
  bad: number
}

const friction = (id: string, label: string): Measure => ({
  id,
  label,
  direction: "less-is-better",
  unit: "share",
  good: 0.1,
  bad: 0.3,
})

/** The table. Order: as the tabs show them. */
export const STANDARD: readonly Measure[] = [
  {
    id: "path-step",
    label: "a step of the path: of the step before, the share that went on",
    direction: "more-is-better",
    unit: "share",
    good: 0.8,
    bad: 0.5,
  },
  friction("pair-folded", "the pair closed by itself before anything was chosen"),
  friction("pressed-again", "the pill pressed more than once before a choice"),
  friction("dead-taps", "a visit with a press on something that does nothing"),
  friction("never-launched", "a visit with a game whose ball was never launched"),
  friction("never-moved", "a game in which nothing was ever moved"),
  friction("left-during-play", "a game left during play"),
  friction("slow-load", "a game that took over a second to come up"),
  friction("drawn-without-stones", "a game drawn without the stones"),
  {
    id: "under-30-fps",
    label: "a game that ended under 30 frames a second",
    direction: "less-is-better",
    unit: "share",
    good: 0.05,
    bad: 0.2,
  },
  {
    id: "script-errors",
    label: "visits with a script error",
    direction: "less-is-better",
    unit: "count",
    good: 0,
    bad: 1,
  },
]

export function measureOf(id: string): Measure {
  const m = STANDARD.find((s) => s.id === id)
  if (!m) throw new Error(`No measure "${id}" in the standard`)
  return m
}

/** A value's state. "between": neither good nor bad, drawn with no mark. */
export type Judgement = "good" | "bad" | "between" | "too-few"

/** `x` of `y`. A count measure reads `x` alone and has no base minimum. */
export function judge(measure: Measure, x: number, y: number): Judgement {
  if (measure.unit === "count") return grade(measure, x)
  if (y < TOO_FEW) return "too-few"
  return grade(measure, x / y)
}

function grade(m: Measure, value: number): Judgement {
  if (m.direction === "less-is-better") {
    if (value <= m.good) return "good"
    if (value >= m.bad) return "bad"
    return "between"
  }
  if (value >= m.good) return "good"
  if (value < m.bad) return "bad"
  return "between"
}

export interface TrendMark {
  arrow: "↑" | "↓"
  /** Percentage points for a share, the difference for a count. */
  by: number
  /** Whether the move is good for the measure; "ink" when it is neither or has no direction. */
  tone: "good" | "bad" | "ink"
}

/**
 * The move of a share since the period before. Null when there is no period before or either
 * base is under TREND_MIN_BASE, and when the move is under TREND_MARGIN points: a mark always
 * means something moved. `measure` null: a share with no direction, drawn in ink.
 */
export function shareTrend(
  measure: Measure | null,
  now: { x: number; y: number },
  before: { x: number; y: number } | null
): TrendMark | null {
  if (!before || now.y < TREND_MIN_BASE || before.y < TREND_MIN_BASE) return null
  const points = Math.round((now.x / now.y - before.x / before.y) * 100)
  if (Math.abs(points) < TREND_MARGIN) return null
  return { arrow: points > 0 ? "↑" : "↓", by: Math.abs(points), tone: toneOf(measure, points) }
}

/**
 * The move of a plain count (visits, games started, visits with an error) since the period
 * before. Null when there is no period before or nothing moved; for a count with no direction
 * (`measure` null, drawn in ink), also when the count before was 0: a move from nothing says
 * only that the rows began. A judged count (script errors) moves from 0 too.
 */
export function countTrend(
  measure: Measure | null,
  now: number,
  before: number | null
): TrendMark | null {
  if (before === null || (!measure && before <= 0)) return null
  const by = now - before
  if (by === 0) return null
  return { arrow: by > 0 ? "↑" : "↓", by: Math.abs(by), tone: toneOf(measure, by) }
}

function toneOf(measure: Measure | null, move: number): TrendMark["tone"] {
  if (!measure) return "ink"
  const up = move > 0
  return up === (measure.direction === "more-is-better") ? "good" : "bad"
}

const percent = (f: number): string => `${Math.round(f * 100)}%`

/** "What counts as good" and "what counts as bad", in words, for the page's table. */
export function rule(m: Measure): { good: string; bad: string } {
  if (m.unit === "count") {
    return {
      good: m.good === 0 ? "none" : `up to ${m.good}`,
      bad: m.bad === 1 ? "one or more (judged even with few visits)" : `${m.bad} or more`,
    }
  }
  return m.direction === "less-is-better"
    ? { good: `up to ${percent(m.good)}`, bad: `${percent(m.bad)} or more` }
    : { good: `${percent(m.good)} or more`, bad: `under ${percent(m.bad)}` }
}
