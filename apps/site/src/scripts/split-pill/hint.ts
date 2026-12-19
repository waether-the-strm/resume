// The hint: what the pill does by itself while nobody is there, to suggest that something hides
// under it (#394, reworked in #399). One round is a twitch (a small rubber wobble of the pill: wider,
// then narrower), a second one, then "pssst…" in place of the pill's words, "hold me!" added to
// it, and the pill's own words back. Round and round, for as long as the visitor stays away.
//
// Like the strain, it is not a motion of its own and it keeps no clock. Given the time since the
// round began it says how far each set of words has come in, and what size the pill is drawn at.
// A test can sample it, the lab's scrubber can hold any moment of it, and a film shows what it
// will do. The controller (split-pill.ts) draws what this says; hinter.ts keeps the time and the
// idleness.
//
// The time axis runs from the end of the visitor's last input: first the wait, then the twitches,
// then the words. The pill's size is the rubber's (rubber.ts): a spring, so the answers to every
// twitch and every change of the words add up, and each is a function of the time since it began.
// A twitch kicks the width; "pssst…", "hold me!" and the pill's own words coming back each step it
// to the width of the words that stand there, as soon as those words begin to come in (the old
// ones are gone by then, or, where the pill grows, are still inside it). The words come in by the
// cover's rise (`cover-rise`: from opacity 0 and 12 px down, over `--motion-scene`, on
// `--ease-out`): the outgoing words leave first, the incoming ones start before they are quite
// gone, so two sets of words never stand on each other.
//
// An input in the middle of a round cuts it: no step that has not started starts, and what is
// showing stays its time and leaves by the rise. `cut` is the time of that input.

import type { SplitParams } from "./params.ts"
import {
  STEP_SETTLE_MS,
  TWITCH_MS,
  TWITCH_PEAK,
  heightEase,
  heightFor,
  kick,
  kickRate,
  step,
} from "./rubber.ts"

export type HintParams = Pick<
  SplitParams,
  | "hintWait"
  | "hintRest"
  | "hintTwitches"
  | "hintGap"
  | "hintPssst"
  | "hintHold"
  | "hintStay"
  | "hintRise"
  | "hintVolume"
>

/** How far the words rise, in pixels: the cover's own rise (`cover-rise` in Cover.astro). */
export const RISE_PX = 12
/** The share of a rise the outgoing words take to leave; the incoming ones start at its quarter. */
const LEAVES_IN = 0.5
const ENTERS_AT = 0.25
/** "hold me!" is not seen until the pill has grown this far (0 to 1) to the width that takes it:
 *  while "pssst…" is still moving aside, the end of the words is beyond the pill's end. */
const HOLD_FROM = 0.85
/** ... and is wholly seen at this. */
const HOLD_TO = 0.95
/** The pill's size, in pixels: at rest, and at rest with each set of its words inside it. */
export interface HintSize {
  /** The pill's own width and height, at rest. */
  width: number
  height: number
  /** The width that fits "pssst…", and "pssst… hold me!": the words and the pill's room at its ends. */
  pssst: number
  hold: number
}

/** What a twitch is at one moment: how far the wobble is, for the creak that goes with it. */
export interface Twitch {
  /** How long the twitch has lasted, in milliseconds. */
  held: number
  /** How far from rest it is, as a share of its first peak, 0 to 1 (wider or narrower alike). */
  tension: number
  /** How fast it moves, 0 still to 1 at its quickest. */
  speed: number
}

/** What the round is at the moment, in words the page can read (`data-hint`). */
export type HintMoment = "twitch" | "pssst" | "hold" | "back"

/** One moment of a round. */
export interface Hint {
  /** Present while a twitch runs. */
  twitch?: Twitch
  /** The size the pill is drawn at, in pixels. Exactly its size at rest when the round is not
   *  moving it. */
  shape: { width: number; height: number }
  /** How far each set of words is in, 0 gone to 1 there. The pill's own words rest at 1. */
  pill: number
  pssst: number
  hold: number
  /** How far "pssst…" has moved aside for "hold me!", 0 not at all to 1 all the way: how far the
   *  drawn width is between the width of "pssst…" and that of both, so the words stand centred in
   *  the pill as it is drawn. */
  slide: number
  /** Absent while the round waits between its steps. */
  moment?: HintMoment
}

/** What decides which steps a round has. */
export interface PlanOptions {
  /** The strain can happen here (a mouse hovers): "hold me!" is said. */
  holdMe: boolean
  /** The time of an input in the middle of the round: no step starts after it. */
  cut?: number
}

/** What is not decided by the time alone. */
export interface HintOptions extends PlanOptions {
  /** The pill, measured where it is laid out. */
  size: HintSize
}

interface Span {
  from: number
  to: number
}

/** A round's steps, in milliseconds on its axis. A step that does not happen is absent. */
export interface Plan {
  wait: number
  /** Each twitch: its start, and the end of its wobble. */
  twitches: Span[]
  pssst?: number
  hold?: number
  leave?: number
  /** The round is over: the pill's own words are back and the pill is at rest. 0 when nothing
   *  ever started. */
  end: number
  rise: number
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** cubic-bezier(0.2, 0.8, 0.2, 1): the cover's `--ease-out`. */
export function easeOut(share: number): number {
  if (share <= 0) return 0
  if (share >= 1) return 1
  const x = share
  const bezier = (t: number, a: number, b: number): number =>
    3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t
  let low = 0
  let high = 1
  for (let step = 0; step < 28; step++) {
    const middle = (low + high) / 2
    if (bezier(middle, 0.2, 0.2) < x) low = middle
    else high = middle
  }
  return bezier((low + high) / 2, 0.8, 1)
}

/** How long one twitch lasts, in milliseconds: the wobble, until it has settled. */
export const twitchLength = (): number => TWITCH_MS

/**
 * The steps of a round. Without a `cut` it is the whole round. With one, a step that starts after
 * it is left out, and what has begun goes on to its end, so `end` is when the pill's own words
 * are back and the pill has settled, or when the last twitch has settled if no word was said.
 */
export function plan(params: HintParams, { holdMe, cut }: PlanOptions): Plan {
  const wait = Math.max(0, params.hintWait)
  const rise = Math.max(1, params.hintRise)
  const count = params.hintTwitches >= 1 ? Math.round(params.hintTwitches) : 0
  const step = Math.max(TWITCH_MS, params.hintGap)
  const all = Array.from({ length: count }, (_, index) => {
    const from = wait + index * step
    return { from, to: from + TWITCH_MS }
  })
  const lastEnd = all.length > 0 ? (all[all.length - 1]?.to ?? wait) : wait
  const pssst = lastEnd + Math.max(0, params.hintPssst)
  const hold = holdMe ? pssst + Math.max(0, params.hintHold) : undefined
  const leave = (hold ?? pssst) + Math.max(0, params.hintStay)
  const begun = (at: number): boolean => cut === undefined || at <= cut
  const twitches = all.filter((each) => begun(each.from))
  const spoken = begun(pssst)
  const plan: Plan = { wait, twitches, rise, end: 0 }
  if (spoken) {
    plan.pssst = pssst
    if (hold !== undefined && begun(hold)) plan.hold = hold
    plan.leave = leave
    plan.end = Math.max(leave + rise, leave + ENTERS_AT * rise + STEP_SETTLE_MS)
  } else {
    plan.end = twitches.length > 0 ? (twitches[twitches.length - 1]?.to ?? 0) : 0
  }
  return plan
}

/** The pill's width takes a step: to this width, from this moment. */
interface Spring {
  at: number
  to: "pssst" | "hold" | "rest"
}

/** When the pill's width steps, and to which words': as the words that stand there begin to come
 *  in. "pssst…" and the pill's own words begin at a quarter of the rise, "hold me!" at once. */
function springs(steps: Plan): Spring[] {
  const found: Spring[] = []
  if (steps.pssst !== undefined) {
    found.push({ at: steps.pssst + ENTERS_AT * steps.rise, to: "pssst" })
  }
  if (steps.hold !== undefined) found.push({ at: steps.hold, to: "hold" })
  if (steps.leave !== undefined) {
    found.push({ at: steps.leave + ENTERS_AT * steps.rise, to: "rest" })
  }
  return found
}

/** The round `time` milliseconds after the visitor's last input. A pure function of its input. */
export function hintAt(time: number, params: HintParams, options: HintOptions): Hint {
  const steps = plan(params, options)
  const { size } = options
  const hint: Hint = {
    shape: { width: size.width, height: size.height },
    pill: 1,
    pssst: 0,
    hold: 0,
    slide: 0,
  }
  if (time >= steps.end) return hint

  // The width: its steps, each from the width before it, and the twitch's kick, on springs that
  // add. `target` is the width the steps are going to; `away` is how far the pill is from it.
  let width = size.width
  let target = size.width
  let away = 0
  for (const each of springs(steps)) {
    if (time <= each.at) continue
    const next = each.to === "rest" ? size.width : size[each.to]
    const progress = step(time - each.at)
    width += (next - target) * progress
    away -= (next - target) * (1 - progress) * heightEase(time - each.at)
    target = next
  }
  for (const each of steps.twitches) {
    if (time < each.from || time >= each.to) continue
    const held = time - each.from
    const swing = size.width * TWITCH_PEAK * kick(held)
    width += swing
    away += swing
    hint.twitch = {
      held,
      tension: clamp(Math.abs(kick(held)), 0, 1),
      speed: Math.abs(kickRate(held)),
    }
    hint.moment = "twitch"
  }
  hint.shape = { width, height: heightFor(away, target, size.height) }
  if (hint.moment) return hint

  const entering = (from: number): number => easeOut((time - from) / steps.rise)
  const leaving = (from: number): number => 1 - easeOut((time - from) / steps.rise / LEAVES_IN)
  const coming = (from: number): number =>
    easeOut(((time - from) / steps.rise - ENTERS_AT) / (1 - ENTERS_AT))
  if (steps.pssst !== undefined && time >= steps.pssst) {
    hint.pill = leaving(steps.pssst)
    hint.pssst = coming(steps.pssst)
    hint.moment = "pssst"
  }
  if (steps.hold !== undefined && time >= steps.hold) {
    // "pssst…" moves aside as the pill grows to both; "hold me!" shows only as far as the pill
    // has grown to take it, so it rises in inside the pill and never stands at its edge.
    const room = size.hold - size.pssst
    hint.slide = room > 0 ? clamp((width - size.pssst) / room, 0, 1) : 1
    hint.hold = entering(steps.hold) * clamp((hint.slide - HOLD_FROM) / (HOLD_TO - HOLD_FROM), 0, 1)
    hint.moment = "hold"
  }
  if (steps.leave !== undefined && time >= steps.leave) {
    const out = leaving(steps.leave)
    hint.pssst = Math.min(hint.pssst, out)
    hint.hold = Math.min(hint.hold, out)
    hint.pill = coming(steps.leave)
    // The words that stood stay centred in the pill as it goes back: nothing slides.
    hint.slide = steps.hold === undefined ? 0 : 1
    hint.moment = "back"
  }
  return hint
}

/**
 * How long until the round next moves, in milliseconds: 0 while something moves now (a twitch, a
 * rise, a spring that has not settled), `Infinity` when the round is over. The loop draws every
 * frame while it is 0 and sleeps through the rest.
 */
export function pulse(time: number, params: HintParams, options: PlanOptions): number {
  const steps = plan(params, options)
  const windows: Span[] = [...steps.twitches]
  const moving = (from: number | undefined, length: number): void => {
    if (from !== undefined) windows.push({ from, to: from + length })
  }
  for (const each of [steps.pssst, steps.hold, steps.leave]) moving(each, steps.rise)
  for (const each of springs(steps)) moving(each.at, STEP_SETTLE_MS)
  let next = Infinity
  for (const each of windows) {
    if (time >= each.from && time < each.to) return 0
    if (each.from > time) next = Math.min(next, each.from - time)
  }
  return next
}

/** The stages of a round, as the lab's line shows them. */
export type HintStage = "Wait" | "Twitch" | "pssst…" | "hold me!" | "Back"

export interface HintMark {
  stage: HintStage
  from: number
  to: number
}

/** The whole round, as spans on its axis: the wait, each twitch, each of the words, the way back. */
export function hintMarks(params: HintParams, options: Pick<PlanOptions, "holdMe">): HintMark[] {
  const steps = plan(params, options)
  const marks: HintMark[] = []
  const span = (stage: HintStage, from: number, to: number): void => {
    if (to > from) marks.push({ stage, from: Math.round(from), to: Math.round(to) })
  }
  span("Wait", 0, steps.wait)
  for (const each of steps.twitches) span("Twitch", each.from, each.to)
  if (steps.pssst !== undefined) span("pssst…", steps.pssst, steps.hold ?? steps.leave ?? 0)
  if (steps.hold !== undefined) span("hold me!", steps.hold, steps.leave ?? 0)
  if (steps.leave !== undefined) span("Back", steps.leave, steps.end)
  return marks
}

/** How long a whole round is, in whole milliseconds on its axis: the lab's line ends here. */
export const hintLength = (params: HintParams, options: Pick<PlanOptions, "holdMe">): number =>
  Math.round(plan(params, options).end)
