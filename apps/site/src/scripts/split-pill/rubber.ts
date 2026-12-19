// The rubber: the one spring the hint's pill moves on (#399). A twitch is a kick to it, and a
// change of the words inside is a step of its rest width. It is a damped linear spring, so each of
// its answers has a closed form in the time since it began: no integration, no state, and the
// answers to several steps and kicks add up exactly. A moment of it needs no moment before it.
//
// Widths are pixels, times are milliseconds. A response is "settled" when it is below `EPSILON`
// pixels; `settleMs` is when, for the largest change the constants below allow for.

/** The damping ratio of the steps: 1 and it creeps with no overshoot, 0 and it never stops. The
 *  first overshoot is `exp(-pi z / sqrt(1 - z z))` of a step: about a fifth. */
export const DAMPING = 0.42
/** The twitch's own damping: it rings longer, each swing about half the one before, so the pill
 *  visibly goes both ways: +13, -7, +3.6, -1.9 px at the cover's size. Two linear springs add. */
export const TWITCH_DAMPING = 0.2
/** How long one swing takes, wider to wider, in milliseconds. */
export const PERIOD_MS = 280
/** The first peak of a twitch, as a share of the pill's width at rest: about a tenth. */
export const TWITCH_PEAK = 0.09
/** How much thinner the pill gets for each share it is wider than the width it is going to, and
 *  taller for each share narrower: the height answers the width's distance from its target, so a
 *  pill that has settled has its own height at any width. */
export const HEIGHT_FOLLOWS = 0.3
/** The height's answer comes in over this long, in milliseconds, so a step's first moment, when the
 *  pill is furthest from its new width, does not jump the height. */
export const HEIGHT_EASE_MS = 60
/** A response smaller than this, in pixels, is gone: the pill is at rest, exactly. */
export const EPSILON = 0.2
/** The widest pill the step constants allow for, in pixels: a wider one still settles, a little
 *  late (and is then put at rest by up to a little more than `EPSILON`). */
export const WIDEST_PX = 300
/** The same for a twitch, whose settling is long: the cover's pill is about 150. */
export const WIDEST_TWITCH_PX = 150

/** The swing's angular rate, in radians a millisecond. */
const WD = (2 * Math.PI) / PERIOD_MS
/** How fast a swing dies away: the exponent of its envelope, a millisecond. */
const decayOf = (damping: number): number => (WD * damping) / Math.sqrt(1 - damping * damping)
const DECAY = decayOf(DAMPING)
const KICK_DECAY = decayOf(TWITCH_DAMPING)
/** Where a kick's first peak is, in milliseconds, and how high the raw kick is there. */
const PEAK_AT = Math.atan(WD / KICK_DECAY) / WD
const PEAK = Math.exp(-KICK_DECAY * PEAK_AT) * Math.sin(WD * PEAK_AT)
/** The envelope of a step's answer is this much above its decay at the most. */
const STEP_ENVELOPE = Math.sqrt(1 + (DECAY / WD) ** 2)

const settleOf = (amplitude: number, decay: number): number =>
  Math.ceil(Math.log(Math.max(amplitude, EPSILON) / EPSILON) / decay)

/** How long a step of the width takes to settle, in milliseconds. */
export const STEP_SETTLE_MS = settleOf(WIDEST_PX * STEP_ENVELOPE, DECAY)
/** How long a twitch takes to settle, in milliseconds: the length of the wobble. */
export const TWITCH_MS = settleOf((WIDEST_TWITCH_PX * TWITCH_PEAK) / PEAK, KICK_DECAY)

/**
 * How far a step has gone, `t` milliseconds after it began: 0 before it, 1 when it has arrived
 * for good. It goes past 1 (the overshoot) and back, and is 1 to within `EPSILON` of a step of the
 * widest size after `STEP_SETTLE_MS`.
 */
export function step(t: number): number {
  if (t <= 0) return 0
  const decay = Math.exp(-DECAY * t)
  return 1 - decay * (Math.cos(WD * t) + (DECAY / WD) * Math.sin(WD * t))
}

/** A twitch's width on both sides of rest, `t` milliseconds after it began: 0 before it, then
 *  +1 at its first peak (wider), about -0.5 at the next (narrower), and so on. In units of the
 *  peak. */
export function kick(t: number): number {
  if (t <= 0) return 0
  return (Math.exp(-KICK_DECAY * t) * Math.sin(WD * t)) / PEAK
}

/** The rate of a twitch, in peaks a second at the most, 1 at its first moment: the creak's speed. */
export function kickRate(t: number): number {
  if (t <= 0) return 0
  return Math.exp(-KICK_DECAY * t) * (Math.cos(WD * t) - (KICK_DECAY / WD) * Math.sin(WD * t))
}

/** The pill's height, `away` pixels wider than the width it is going to (negative: narrower): a
 *  share thinner or taller, so it has its own height wherever it has settled. */
export function heightFor(away: number, target: number, height: number): number {
  if (target <= 0) return height
  return height * Math.max(0.5, 1 - HEIGHT_FOLLOWS * (away / target))
}

/** How far the height's answer to a step has come in, `t` milliseconds after it began, 0 to 1. */
export const heightEase = (t: number): number => (t <= 0 ? 0 : 1 - Math.exp(-t / HEIGHT_EASE_MS))

/** A pill of this size, about a point (the origin if none is given), as an SVG path. The ends are half-circles of half the
 *  height: it is a pill at every width. */
export function pillPath(width: number, height: number, cx = 0, cy = 0): string {
  const r = height / 2
  const w = Math.max(width, height) / 2
  const x = w - r
  const n = (value: number): string => String(Math.round(value * 1000) / 1000)
  return (
    `M ${n(cx - x)} ${n(cy - r)} H ${n(cx + x)} A ${n(r)} ${n(r)} 0 0 1 ${n(cx + x)} ${n(cy + r)} ` +
    `H ${n(cx - x)} A ${n(r)} ${n(r)} 0 0 1 ${n(cx - x)} ${n(cy - r)} Z`
  )
}
