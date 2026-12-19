// The hint: what the pill does by itself while nobody is there, to suggest that something hides
// under it (#394). One round is a twitch (the very beginning of the strain, with the creak), a
// second one, then "pssst…" in place of the pill's words, "hold me!" added to it, and the pill's
// own words back. Round and round, for as long as the visitor stays away.
//
// Like the strain, it is not a motion of its own and it keeps no clock. Given the time since the
// round began it says how far the strain is pulled (the split's own frames, through `strainAt`),
// and how far each set of words has come in. A test can sample it, the lab's scrubber can hold any
// moment of it, and a film shows what it will do. The controller (split-pill.ts) draws what this
// says; hinter.ts keeps the time and the idleness.
//
// The time axis runs from the end of the visitor's last input: first the wait, then the twitches,
// then the words. Each twitch is the strain held for `hintTwitch` milliseconds and then let go
// the way the strain lets go off the pill: the gum eases back to the one pill, `strainReturn`
// times faster than it was pulled. The words come in by the cover's rise (`cover-rise`: from
// opacity 0 and 12 px down, over `--motion-scene`, on `--ease-out`): the outgoing words leave
// first, the incoming ones start before they are quite gone, so two sets of words never stand on
// each other.
//
// An input in the middle of a round cuts it: no step that has not started starts, and what is
// showing stays its time and leaves by the rise. `cut` is the time of that input.

import type { SplitParams } from "./params.ts"
import { strainAt, type StrainLimits, type StrainParams } from "./strain.ts"

export type HintParams = StrainParams &
  Pick<
    SplitParams,
    | "strainReturn"
    | "hintWait"
    | "hintRest"
    | "hintTwitches"
    | "hintTwitch"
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

/** What the pill's strain is, on a twitch, at one moment. */
export interface Twitch {
  /** How long the strain has been pulled, in milliseconds; on the way back, how long it was. */
  held: number
  /** The pull is on the way in, or the gum is easing back to the one pill. */
  phase: "pull" | "back"
  /** Where the gum stands on the split's clock, in seconds. */
  playhead: number
  tension: number
  /** Seconds of the split a second. Negative on the way back. */
  speed: number
}

/** What the round is at the moment, in words the page can read (`data-hint`). */
export type HintMoment = "twitch" | "pssst" | "hold" | "back"

/** One moment of a round. */
export interface Hint {
  /** Present while a twitch runs. */
  twitch?: Twitch
  /** How far each set of words is in, 0 gone to 1 there. The pill's own words rest at 1. */
  pill: number
  pssst: number
  hold: number
  /** Absent while the round waits between its steps. */
  moment?: HintMoment
}

/** What is not decided by the time alone. */
export interface HintOptions {
  /** The strain can happen here (a mouse hovers): "hold me!" is said. */
  holdMe: boolean
  /** The time of an input in the middle of the round: no step starts after it. */
  cut?: number
}

interface Span {
  from: number
  to: number
}

/** A round's steps, in milliseconds on its axis. A step that does not happen is absent. */
export interface Plan {
  wait: number
  /** Each twitch: its start, and the end of the pull, which is where the gum is let go. */
  twitches: (Span & { pull: number })[]
  pssst?: number
  hold?: number
  leave?: number
  /** The round is over: the pill's own words are back. 0 when nothing ever started. */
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

/** A twitch's pull, in milliseconds: it cannot be longer than a strain that has not torn. */
const pullOf = (params: HintParams): number => Math.max(0, params.hintTwitch)

/** Where the gum stands when a twitch is let go, in seconds of the split. */
function reached(limits: StrainLimits, params: HintParams): number {
  return strainAt(pullOf(params), limits, params).playhead
}

/** How long the gum takes to ease back after the pull, in milliseconds. */
function backMs(limits: StrainLimits, params: HintParams): number {
  return (reached(limits, params) / Math.max(0.1, params.strainReturn)) * 1000
}

/** A twitch can be seen: the strain is on and there is somewhere for the gum to go. */
const twitchable = (limits: StrainLimits, params: HintParams): boolean =>
  params.strainReach > 0 && limits.ceiling > 0 && params.hintTwitches >= 1 && pullOf(params) > 0

/** How long one twitch lasts, in milliseconds: the pull, and the gum easing back. */
export function twitchLength(limits: StrainLimits, params: HintParams): number {
  return pullOf(params) + backMs(limits, params)
}

/**
 * The steps of a round. Without a `cut` it is the whole round. With one, a step that starts after
 * it is left out, and what has begun goes on to its end, so `end` is when the pill's own words
 * are back, or when the last twitch is let go if no word was said.
 */
export function plan(limits: StrainLimits, params: HintParams, { holdMe, cut }: HintOptions): Plan {
  const wait = Math.max(0, params.hintWait)
  const rise = Math.max(1, params.hintRise)
  const length = twitchLength(limits, params)
  const count = twitchable(limits, params) ? Math.round(params.hintTwitches) : 0
  const step = Math.max(length, params.hintGap)
  const all = Array.from({ length: count }, (_, index) => {
    const from = wait + index * step
    return { from, to: from + length, pull: from + pullOf(params) }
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
    plan.end = leave + rise
  } else {
    plan.end = twitches.length > 0 ? (twitches[twitches.length - 1]?.to ?? 0) : 0
  }
  return plan
}

/** The round `time` milliseconds after the visitor's last input. A pure function of its input. */
export function hintAt(
  time: number,
  limits: StrainLimits,
  params: HintParams,
  options: HintOptions
): Hint {
  const steps = plan(limits, params, options)
  const hint: Hint = { pill: 1, pssst: 0, hold: 0 }
  if (time >= steps.end) return hint

  const ret = Math.max(0.1, params.strainReturn)
  for (const each of steps.twitches) {
    if (time < each.from || time >= each.to) continue
    const held = time - each.from
    const pulled = pullOf(params)
    if (held <= pulled) {
      const strain = strainAt(held, limits, params)
      hint.twitch = { held, phase: "pull", ...strain }
    } else {
      const playhead = Math.max(0, reached(limits, params) - (ret * (held - pulled)) / 1000)
      hint.twitch = {
        held: pulled,
        phase: "back",
        playhead,
        tension: limits.ceiling > 0 ? clamp(playhead / limits.ceiling, 0, 1) : 0,
        speed: -ret,
      }
    }
    hint.moment = "twitch"
    return hint
  }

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
    hint.hold = entering(steps.hold)
    hint.moment = "hold"
  }
  if (steps.leave !== undefined && time >= steps.leave) {
    const out = leaving(steps.leave)
    hint.pssst = Math.min(hint.pssst, out)
    hint.hold = Math.min(hint.hold, out)
    hint.pill = coming(steps.leave)
    hint.moment = "back"
  }
  return hint
}

/**
 * How long until the round next moves, in milliseconds: 0 while something moves now (a twitch, a
 * rise), `Infinity` when the round is over. The loop draws every frame while it is 0 and sleeps
 * through the rest.
 */
export function pulse(
  time: number,
  limits: StrainLimits,
  params: HintParams,
  options: HintOptions
): number {
  const steps = plan(limits, params, options)
  const windows: Span[] = steps.twitches.map(({ from, to }) => ({ from, to }))
  const rising = (from: number | undefined): void => {
    if (from !== undefined) windows.push({ from, to: from + steps.rise })
  }
  rising(steps.pssst)
  rising(steps.hold)
  rising(steps.leave)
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
export function hintMarks(
  limits: StrainLimits,
  params: HintParams,
  options: Pick<HintOptions, "holdMe">
): HintMark[] {
  const steps = plan(limits, params, options)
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
export const hintLength = (
  limits: StrainLimits,
  params: HintParams,
  options: Pick<HintOptions, "holdMe">
): number => Math.round(plan(limits, params, options).end)
