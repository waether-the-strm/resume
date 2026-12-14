// Whether one wheel event is a cut in the hand-over. Pure: no DOM.
//
// A mouse notch is one event whose pixels are most of the hand-over. The browser then spreads
// those pixels over many frames, and none of those frames moves `--arrive` by more than the
// per-sample share, so the title would follow the wheel's own timing and sometimes jump.
// The event is the sample. A trackpad step is one small event and stays scroll-linked.
// Kept out of `@strm/narrative` on purpose: importing it from this lazy module makes the
// home script re-export the shared bindings, and that export is what pushes the script
// over its budget.

/**
 * The hand-over moves over more than this share in one sample: a wheel notch, a key, the
 * settle, not a finger. Scrolling by hand is under it (a finger at 1000 px/s moves about 0.1 of
 * the hand-over a frame), and follows the scroll one to one. A cut glides (`data-jump`).
 */
/** The first 0.4 of the travel after an arrival is the hand-over, the same share as narrative's. */
const HANDOVER_SHARE = 0.4

export interface LaidStop {
  stage: number
  from: number
  to: number
  travel: number
  arrival?: boolean
}

export interface Laid {
  stops: readonly LaidStop[]
}

export function lay(
  stops: readonly { stage: number; travel: number; hold: number; arrival?: boolean }[]
): Laid {
  let at = 0
  return {
    stops: stops.map((stop) => {
      const from = at + stop.travel
      const to = from + stop.hold
      at = to
      return {
        stage: stop.stage,
        from,
        to,
        travel: stop.travel,
        ...(stop.arrival ? { arrival: true } : {}),
      }
    }),
  }
}

export const CUT_SHARE = 0.15

/**
 * The hand-over's length in px, at a position inside an arrival's hold or in the travel that
 * follows it. 0 when the title is not being handed over (the equation, or the rest of a scene).
 */
export function handOverPx(track: Laid, position: number, screenPx: number): number {
  if (screenPx <= 0) return 0
  const { stops } = track
  const held = stops.findIndex((stop) => position >= stop.from && position <= stop.to)
  const hold = held >= 0 ? stops[held] : undefined
  const afterHold = hold ? stops[held + 1] : undefined
  if (hold?.arrival && afterHold && afterHold.stage === hold.stage) {
    return HANDOVER_SHARE * afterHold.travel * screenPx
  }
  const upcomingIndex = stops.findIndex((stop) => position < stop.from)
  const upcoming = upcomingIndex >= 0 ? stops[upcomingIndex] : undefined
  const prev = upcomingIndex > 0 ? stops[upcomingIndex - 1] : undefined
  if (prev?.arrival && upcoming && upcoming.stage === prev.stage && position > prev.to) {
    return HANDOVER_SHARE * upcoming.travel * screenPx
  }
  return 0
}

/**
 * True when this one wheel event is a notch in the hand-over, not a trackpad step.
 * The share is of the hand-over's length, not of the smoothed arrive, whose slope would call a
 * 12px step a cut in the middle.
 */
export function isNotch(track: Laid, position: number, deltaPx: number, screenPx: number): boolean {
  const span = handOverPx(track, position, screenPx)
  if (span <= 0 || screenPx <= 0) return false
  return Math.abs(deltaPx) / span > CUT_SHARE
}
