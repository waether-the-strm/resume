// Whether one wheel event is a cut in the hand-over. Pure: no DOM.
//
// A mouse notch is one event whose pixels are most of the hand-over. The browser then spreads
// those pixels over many frames, and none of those frames moves `--arrive` by more than the
// per-sample share, so the title would follow the wheel's own timing and sometimes jump.
// The event is the sample. A trackpad step is one small event and stays scroll-linked.
import { HANDOVER_SHARE, place, type Track } from "@strm/narrative"

/**
 * The hand-over moves over more than this share in one sample: a wheel notch, a key, the
 * settle, not a finger. Scrolling by hand is under it (a finger at 1000 px/s moves about 0.1 of
 * the hand-over a frame), and follows the scroll one to one. A cut glides (`data-jump`).
 */
export const CUT_SHARE = 0.15

/**
 * The hand-over's length in px, at a position inside an arrival's hold or in the travel that
 * follows it. 0 when the title is not being handed over (the equation, or the rest of a scene).
 */
export function handOverPx(track: Track, position: number, screenPx: number): number {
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
 * The arrive a wheel event lands on, when that event is a cut. Null when it is not: the step is
 * at most {@link CUT_SHARE} of the hand-over, or the title is not in a hand-over.
 * The share is of the hand-over's length, not of the smoothed arrive, whose slope peaks above 1
 * and would call a trackpad step a cut in the middle of the hand-over.
 */
export function notchArrive(
  track: Track,
  position: number,
  deltaPx: number,
  screenPx: number
): number | null {
  const span = handOverPx(track, position, screenPx)
  if (span <= 0 || screenPx <= 0) return null
  if (Math.abs(deltaPx) / span <= CUT_SHARE) return null
  return place(track, position + deltaPx / screenPx).arrive
}
