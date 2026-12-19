// The strain: what the pill does while the mouse is held on it. It pulls hard, gives a little,
// pulls again, as if it were about to tear and does not (ADR 0016, "The strain").
//
// It is not a motion of its own. It is a playhead on the split's own frames: the same gum the
// split plays, shown at a moment that is a pure function of the time held. So this module needs
// no shape, no DOM and no clock. Given how long the press has lasted it says where on the split's
// clock the gum stands, how tight it is, how fast it is moving, and when it jerked.
//
// The path, in the time held (t, in milliseconds from the start of the strain):
//   the wind-up   the playhead runs with the clock, so the ends press in as they do in a split;
//   the rise      it then eases out towards the target, a share of the way to the first strand
//                 letting go (`strainReach`);
//   the jerks     from there it creeps forward, slips back by a share of the way it has been
//                 pulled, and creeps again, each time a little shorter or longer than the last,
//                 with a fine tremble on top.
// The ceiling is a few frames before the first strand lets go, or before the snap when there is
// no strand to let go first, so a torn strand is never on screen while the press is held.
//
// Nothing here is random. What is uneven is a fixed sequence by the index of the jerk, so the
// same input gives the same output: a test can sample it, and a film shows what it will do.

import type { SplitParams } from "./params.ts"
import type { Timeline } from "./sim.ts"

export type StrainParams = Pick<
  SplitParams,
  | "squeeze"
  | "windup"
  | "strainReach"
  | "strainRise"
  | "strainSlip"
  | "strainPace"
  | "strainTremble"
>

/** The playhead stays this many frames short of the first strand letting go, at the most. */
export const MARGIN_FRAMES = 3
/** A slip back takes about this long, in milliseconds. */
const SLIP_MS = 70
/** No jerk is shorter than this, in milliseconds. */
const SHORTEST_JERK_MS = 120
/** A slip is never deeper than this share of the way pulled. */
const DEEPEST_SLIP = 0.9
/** The tremble's two frequencies, in hertz. */
const TREMBLE_HZ = [17, 29.3] as const
/** How far apart in time the two samples of the speed are, in milliseconds. */
const SPEED_WINDOW_MS = 12

/** Where the strain lives on the split's clock, in seconds. */
export interface StrainLimits {
  /** The end of the wind-up. Before it the playhead runs with the clock. */
  windup: number
  /** The strain never goes past this. */
  ceiling: number
  /** Where the rise ends and the jerks begin. At `ceiling` for a reach of 1. */
  target: number
}

/** The strain at one moment of the hold. */
export interface Strain {
  /** Where the gum stands on the split's clock, in seconds. */
  playhead: number
  /** How tight the gum is, 0 slack to 1 at the ceiling. */
  tension: number
  /** How fast the playhead moves, in seconds of the split per second held. Negative on a slip. */
  speed: number
}

/** One jerk: the moment a slip starts, in milliseconds held, and how deep it goes. */
export interface Jerk {
  at: number
  /** The slip's depth, as a share of the way pulled, 0 to 1. */
  depth: number
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** A number from 0 to 1 that is a fixed function of an index and a salt: the unevenness. */
function unit(index: number, salt: number): number {
  const x = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** The split's own limits for the strain: its frames decide where the strain may go. */
export function strainLimits(timeline: Timeline, params: StrainParams): StrainLimits {
  const { dt, frames } = timeline
  const snap = timeline.snap >= 0 ? timeline.snap : frames.length - 1
  const firstLetGo = Math.min(snap, ...timeline.pops)
  const ceiling = Math.max(0, firstLetGo - MARGIN_FRAMES) * dt
  const windup = params.squeeze > 0 ? Math.min(params.windup / 1000, ceiling) : 0
  const reach = clamp(params.strainReach, 0, 1)
  return { windup, ceiling, target: windup + reach * (ceiling - windup) }
}

/** The jerk at `index`: how long it lasts, how long the slip is and how deep, in milliseconds. */
function cycle(
  index: number,
  params: StrainParams
): { length: number; slip: number; depth: number } {
  const pace = Math.max(0.1, params.strainPace)
  const length = Math.max(SHORTEST_JERK_MS, (1000 / pace) * (0.55 + 0.9 * unit(index, 1)))
  const slip = Math.min(SLIP_MS * (0.7 + 0.6 * unit(index, 2)), length * 0.3)
  const depth = Math.min(DEEPEST_SLIP, params.strainSlip * (0.5 + unit(index, 3)))
  return { length, slip, depth }
}

/** When the rise ends, in milliseconds held: the wind-up, then `strainRise`. */
const riseEnd = (limits: StrainLimits, params: StrainParams): number =>
  limits.windup * 1000 + Math.max(1, params.strainRise)

/** Every jerk that has begun by `until` milliseconds held, in order. */
export function jerks(until: number, limits: StrainLimits, params: StrainParams, from = 0): Jerk[] {
  const found: Jerk[] = []
  if (params.strainReach <= 0) return found
  let at = riseEnd(limits, params)
  for (let index = 0; at <= until; index++) {
    const each = cycle(index, params)
    if (at > from) found.push({ at, depth: each.depth })
    at += each.length
  }
  return found
}

/** How far below the target the creep-and-slip is at `held` milliseconds, in seconds. */
function offset(held: number, limits: StrainLimits, params: StrainParams): number {
  const range = limits.target - limits.windup
  let start = riseEnd(limits, params)
  if (held < start) return 0
  for (let index = 0; ; index++) {
    const each = cycle(index, params)
    if (held < start + each.length) {
      const into = held - start
      const depth = each.depth * range
      if (into < each.slip) {
        const slipped = 1 - Math.pow(1 - into / each.slip, 3)
        return -depth * slipped
      }
      const creep = (into - each.slip) / (each.length - each.slip)
      return -depth * Math.pow(1 - creep, 1.6)
    }
    start += each.length
  }
}

function position(held: number, limits: StrainLimits, params: StrainParams): number {
  if (held <= 0) return 0
  const { windup, ceiling, target } = limits
  // The wind-up runs with the clock.
  if (held / 1000 < windup) return held / 1000
  const rise = Math.max(1, params.strainRise)
  const into = (held - windup * 1000) / rise
  if (into < 1) {
    // The rise, eased out. The tremble comes in with it, so nothing jumps.
    const eased = 1 - Math.pow(1 - into, 3)
    return Math.min(
      ceiling,
      windup + (target - windup) * eased + tremble(held, into, limits, params)
    )
  }
  const there = target + offset(held, limits, params) + tremble(held, 1, limits, params)
  return clamp(there, 0, ceiling)
}

/** The fine tremble, in seconds, with `weight` 0 to 1 for how far it has come in. */
function tremble(held: number, weight: number, limits: StrainLimits, params: StrainParams): number {
  const range = limits.target - limits.windup
  const [a, b] = TREMBLE_HZ
  const wave =
    0.6 * Math.sin((2 * Math.PI * a * held) / 1000 + 0.7) +
    0.4 * Math.sin((2 * Math.PI * b * held) / 1000 + 2.1)
  return wave * params.strainTremble * range * weight * weight
}

/**
 * The strain after the press has been held `held` milliseconds. A pure function of its input.
 * A reach of 0 is a strain that is off: the playhead stays at 0 for ever, with no tension and no
 * speed. Otherwise the playhead is never past the ceiling, which is before the first strand
 * lets go and before the snap.
 */
export function strainAt(held: number, limits: StrainLimits, params: StrainParams): Strain {
  if (params.strainReach <= 0 || limits.ceiling <= 0) return { playhead: 0, tension: 0, speed: 0 }
  const playhead = position(held, limits, params)
  const before = position(Math.max(0, held - SPEED_WINDOW_MS), limits, params)
  const window = Math.min(held, SPEED_WINDOW_MS)
  return {
    playhead,
    tension: clamp(playhead / limits.ceiling, 0, 1),
    speed: window > 0 ? ((playhead - before) / window) * 1000 : 0,
  }
}

/**
 * How much of the one pill's label is still there `held` milliseconds into a strain, 0 to 1, and
 * on into the tear that follows it. The split fades the label out in `labelOut` milliseconds from
 * the click, which for a pill held for a second would leave an empty blob. Here the label stays
 * through the wind-up, where the ends only press in, and then leaves at the split's own pace,
 * before the neck forms. A function of the time since the press and not of the playhead, so the
 * label does not come back in a slip, and the tear carries on from where the strain had got to.
 */
export function labelAt(
  held: number,
  limits: StrainLimits,
  params: Pick<SplitParams, "labelOut">
): number {
  return 1 - clamp((held - limits.windup * 1000) / Math.max(1, params.labelOut), 0, 1)
}
