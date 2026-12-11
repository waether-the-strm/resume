// From a scroll position to a place in the story. Pure functions of the track and a position
// in screens. No DOM, no time.
import type { Stage, Track } from "./stops.ts"

export interface Place {
  stage: Stage
  t: number
}

/** A position inside a hold counts as that stop within this many screens of its edges. */
const HOLD_SLACK = 0.004
/** A stop counts as reached this many screens before its hold starts. */
const REACH_SLACK = 0.01
/** In a travel that crosses a seam, the leaving scene gets at least this share. */
const MIN_LEAVING_SHARE = 0.35
/**
 * ...and at most this share, so a travel into an arrival (which has nothing of its own to
 * enter yet, `t` is 0) still leaves the end of it to the new scene's title.
 */
const MAX_LEAVING_SHARE = 0.6
/**
 * In the travel that follows an arrival, this first share hands the title over to its corner.
 * The scene's own progress waits at 0 meanwhile, so the colour, the words and the notes start
 * only when the title has left the middle.
 */
export const HANDOVER_SHARE = 0.4

/** The stage and progress shown at a position. Inside a hold: that stop's own state. */
export function place(track: Track, position: number): Place {
  const { stops, weights } = track
  let index = stops.findIndex((stop) => position <= stop.to)
  if (index < 0) index = stops.length - 1
  const next = stops[index]!
  if (position >= next.from || index === 0) return { stage: next.stage, t: next.t }

  const prev = stops[index - 1]!
  const f = (position - prev.to) / next.travel
  if (prev.stage === next.stage) {
    // After an arrival the first share of the travel is the hand-over, and `t` waits.
    const g = prev.arrival ? Math.max(0, (f - HANDOVER_SHARE) / (1 - HANDOVER_SHARE)) : f
    return { stage: next.stage, t: prev.t + (next.t - prev.t) * g }
  }
  // The travel crosses a seam: finish the scene being left, then start the next one. The split
  // follows how much of each scene is still to be covered.
  const leaving = (1 - prev.t) * weights[prev.stage]
  const entering = next.t * weights[next.stage]
  // Nothing to finish and nothing to enter (a scene left at its end, an arrival next): the
  // minimum, so the new scene's title has most of the travel.
  const share = Math.min(
    MAX_LEAVING_SHARE,
    Math.max(MIN_LEAVING_SHARE, leaving / (leaving + entering) || 0)
  )
  return f < share
    ? { stage: prev.stage, t: prev.t + ((1 - prev.t) * f) / share }
    : { stage: next.stage, t: (next.t * (f - share)) / (1 - share) }
}

/**
 * How much of the scene's arrival is still on show at a position, in the scene `stage` that
 * `place` gave: 1 while its title stands alone in the middle (the arrival hold and the lead-in to
 * it), falling to 0 over the hand-over (a smoothstep), and 0 for the equation and for the rest of
 * the scene.
 */
export function arrive(track: Track, position: number, stage: Stage): number {
  const at = track.stops.findIndex((stop) => stop.stage === stage && stop.arrival)
  const start = track.stops[at]
  const next = track.stops[at + 1]
  if (!start || !next) return 0
  if (position <= start.to) return 1
  const k = (position - start.to) / next.travel / HANDOVER_SHARE
  return k >= 1 ? 0 : 1 - k * k * (3 - 2 * k)
}

/** The stop whose hold contains the position, or -1 when the position is in a travel. */
export function holdAt(track: Track, position: number): number {
  return track.stops.findIndex(
    (stop) => position >= stop.from - HOLD_SLACK && position <= stop.to + HOLD_SLACK
  )
}

/** The last stop already arrived at. */
export function reached(track: Track, position: number): number {
  return track.stops.reduce(
    (last, stop, index) => (stop.from <= position + REACH_SLACK ? index : last),
    0
  )
}

/** The stop the reader is closest to: the one reached, or the next once past the middle of the travel. */
export function nearest(track: Track, position: number): number {
  const index = reached(track, position)
  const current = track.stops[index]!
  const next = track.stops[index + 1]
  return next && position > (current.to + next.from) / 2 ? index + 1 : index
}

/** The stop that stands for a frozen state: the last one at or before that stage and progress. */
export function stopFor(track: Track, stage: Stage, t: number): number {
  return track.stops.reduce(
    (last, stop, index) =>
      stop.stage < stage || (stop.stage === stage && stop.t <= t + 0.001) ? index : last,
    0
  )
}
