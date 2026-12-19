// The rubber: the one spring the hint's pill moves on (#399). A twitch is a kick to it, and a
// change of the words inside is a step of its rest width. It is a damped linear spring, so each of
// its answers has a closed form in the time since it began: no integration, no state, and the
// answers to several steps and kicks add up exactly. A moment of it needs no moment before it.
//
// Widths are pixels, times are milliseconds. A response is "settled" when it is below `EPSILON`
// pixels; `settleMs` is when, for the largest change the constants below allow for.

/** The spring's damping ratio: 1 and it creeps with no overshoot, 0 and it never stops. The first
 *  overshoot is `exp(-pi z / sqrt(1 - z z))` of a step: about a fifth. */
export const DAMPING = 0.42
/** How long one swing takes, wider to wider, in milliseconds. */
export const PERIOD_MS = 280
/** The first peak of a twitch, as a share of the pill's width at rest: about a tenth. */
export const TWITCH_PEAK = 0.09
/** How much taller the pill gets for each share it gets narrower, and thinner for each share
 *  wider: the height answers the width, as rubber does, but only by a third of it. */
export const HEIGHT_FOLLOWS = 0.3
/** A response smaller than this, in pixels, is gone: the pill is at rest, exactly. */
export const EPSILON = 0.2
/** The widest pill the constants allow for, in pixels: a wider one still settles, a little late
 *  (and is then put at rest by up to `EPSILON` more than a pixel). */
export const WIDEST_PX = 300

/** The swing's angular rate, in radians a millisecond. */
const WD = (2 * Math.PI) / PERIOD_MS
/** How fast a swing dies away: the exponent of its envelope, a millisecond. */
const DECAY = (WD * DAMPING) / Math.sqrt(1 - DAMPING * DAMPING)
/** Where a kick's first peak is, in milliseconds, and how high the raw kick is there. */
const PEAK_AT = Math.atan(WD / DECAY) / WD
const PEAK = Math.exp(-DECAY * PEAK_AT) * Math.sin(WD * PEAK_AT)
/** The envelope of a step's answer is this much above its decay at the most. */
const STEP_ENVELOPE = Math.sqrt(1 + (DECAY / WD) ** 2)

const settleOf = (amplitude: number): number =>
  Math.ceil(Math.log(Math.max(amplitude, EPSILON) / EPSILON) / DECAY)

/** How long a step of the width takes to settle, in milliseconds. */
export const STEP_SETTLE_MS = settleOf(WIDEST_PX * STEP_ENVELOPE)
/** How long a twitch takes to settle, in milliseconds: the length of the wobble. */
export const TWITCH_MS = settleOf((WIDEST_PX * TWITCH_PEAK) / PEAK)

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
 *  +1 at its first peak (wider), about -0.3 at the next (narrower), and so on. In units of the
 *  peak. */
export function kick(t: number): number {
  if (t <= 0) return 0
  return (Math.exp(-DECAY * t) * Math.sin(WD * t)) / PEAK
}

/** The rate of a twitch, in peaks a second at the most, 1 at its first moment: the creak's speed. */
export function kickRate(t: number): number {
  if (t <= 0) return 0
  return Math.exp(-DECAY * t) * (Math.cos(WD * t) - (DECAY / WD) * Math.sin(WD * t))
}

/** The pill's height at a width: thinner as it gets wider, taller as it gets narrower. */
export function heightAt(width: number, rest: { width: number; height: number }): number {
  if (rest.width <= 0) return rest.height
  return rest.height * Math.max(0.5, 1 - HEIGHT_FOLLOWS * (width / rest.width - 1))
}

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
