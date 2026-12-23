// The rubber paddle and the shakes (#317, round 2). Pure: numbers in, a pose out; the
// controller only draws what these return, and the play (sim.ts) never sees any of it.
//
// The paddle is the split-pill's jelly: springs in Hz with a damping ratio. Two of them:
//   the stretch  follows the paddle's speed, lagged so it trails a fast swipe: longer along the
//                motion, thinner across it, the tail growing behind the hand (`stretchTrail`);
//   the dip      is kicked when the ball lands or the pill hits the floor: down and squashed,
//                then it rings back.

import type { Juice } from "./params.ts"

export type JellyLook = Pick<
  Juice,
  | "jellyHz"
  | "jellyDamping"
  | "stretchSpeed"
  | "stretchMax"
  | "stretchThin"
  | "stretchLag"
  | "stretchTrail"
>

interface Spring {
  x: number
  v: number
}

export interface Jelly {
  stretch: Spring
  dip: Spring
  /** The paddle's speed, lagged, in px per second. */
  speed: number
  last: number | undefined
}

/** What to draw: an offset in px and a scale about the paddle's bottom middle. */
export interface Pose {
  dx: number
  dy: number
  sx: number
  sy: number
}

export const createJelly = (): Jelly => ({
  stretch: { x: 0, v: 0 },
  dip: { x: 0, v: 0 },
  speed: 0,
  last: undefined,
})

function pull(s: Spring, target: number, hz: number, damping: number, dt: number): void {
  const w = 2 * Math.PI * hz
  s.v += (-w * w * (s.x - target) - 2 * damping * w * s.v) * dt
  s.x += s.v * dt
}

/** A kick down: `amount` is the dip's peak, roughly, as a share of the paddle's height. */
export function kick(j: Jelly, amount: number, look: Pick<JellyLook, "jellyHz">): void {
  j.dip.v += amount * 2 * Math.PI * look.jellyHz
}

/** The longest spring step: the springs stay stable however long a frame took. */
const SUB = 1 / 240

/**
 * Moves the springs on by `dt` seconds for a paddle whose middle is at `x` now, `w` wide and
 * `h` tall, on a board `width` wide, and returns its pose.
 */
export function stepJelly(
  j: Jelly,
  x: number,
  dt: number,
  size: { w: number; h: number; width: number },
  look: JellyLook
): Pose {
  if (dt > 0) {
    const raw = j.last === undefined ? 0 : (x - j.last) / dt
    j.last = x
    // The lag: a low pass on the speed.
    const lag = Math.max(0.001, look.stretchLag / 1000)
    j.speed += (raw - j.speed) * Math.min(1, dt / lag)
    const fast = Math.max(1, look.stretchSpeed * size.width)
    const target = Math.min(1, Math.abs(j.speed) / fast) * look.stretchMax
    for (let left = Math.min(dt, 0.1); left > 0; left -= SUB) {
      const h = Math.min(SUB, left)
      pull(j.stretch, target, look.jellyHz, look.jellyDamping, h)
      pull(j.dip, 0, look.jellyHz, look.jellyDamping, h)
    }
  }
  return poseOf(j, size, look)
}

export function poseOf(
  j: Jelly,
  size: { w: number; h: number },
  look: Pick<JellyLook, "stretchMax" | "stretchThin" | "stretchTrail">
): Pose {
  const stretch = Math.max(-look.stretchMax, Math.min(look.stretchMax * 1.5, j.stretch.x))
  const dip = Math.max(-0.5, Math.min(0.6, j.dip.x))
  const sx = 1 + stretch + dip * 0.5
  const sy = Math.max(0.45, 1 - stretch * look.stretchThin - dip * 0.6)
  // The tail grows behind the motion: the middle moves back by part of the added length.
  const dir = Math.sign(j.speed)
  const dx = stretch === 0 ? 0 : -dir * stretch * (size.w / 2) * look.stretchTrail
  // A dip presses the paddle down, a rebound lifts it a little.
  const dy = dip * size.h * 0.35
  return { dx, dy, sx, sy }
}

export const atRest = (j: Jelly, near = 0.002): boolean =>
  Math.abs(j.stretch.x) < near &&
  Math.abs(j.dip.x) < near &&
  Math.abs(j.stretch.v) < near * 10 &&
  Math.abs(j.dip.v) < near * 10

// The shake of the stage: a decaying wobble made of two sines on each axis, so it never reads
// as a regular buzz. It moves only what is drawn; the bricks' boxes in the play stay put.

export interface Shake {
  amp: number
  t: number
}

export const createShake = (): Shake => ({ amp: 0, t: 0 })

/** Adds to the shake, never past `max` px. */
export function shake(s: Shake, amount: number, max: number): void {
  s.amp = Math.min(max, s.amp + amount)
}

/** Moves the shake on by `dt` seconds; returns the stage's offset in px, within its amplitude. */
export function stepShake(s: Shake, dt: number, decay: number): { x: number; y: number } {
  s.t += dt
  s.amp *= Math.exp(-decay * Math.max(0, dt))
  if (s.amp < 0.05) {
    s.amp = 0
    return { x: 0, y: 0 }
  }
  const t = s.t
  return {
    x: s.amp * (0.7 * Math.sin(t * 71) + 0.3 * Math.sin(t * 113 + 1.3)),
    y: s.amp * (0.7 * Math.sin(t * 89 + 0.7) + 0.3 * Math.sin(t * 131 + 2.1)),
  }
}
