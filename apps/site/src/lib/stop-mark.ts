// The mark of a stop: the small sign that sits left of its title in the blob and on the
// rail (ADR 0011). It is notation, the same in every language, and nobody writes it: it
// follows from the track.
//
// The numbers mean a step, as the guide counts them (`how 0.`, `how 1.`, `how 2.`, `how 3.`):
//
//   0      the first stop: nothing is on the page yet, and an index starts at zero
//   0.1    the title card of the questions (`how 0.`): the arrival of scene 0
//   +      a term of the equation: every later stop of scene 0 before the equation itself
//   =      the equation itself and whatever follows it in scene 0
//   1      a scene with one stop
//   2.3    a scene with several: the scene, then the place of the stop in it, from 1

/** What the mark needs to know of a stop. The track order is the array order. */
export interface MarkedStop {
  readonly id?: string
  readonly stage: number
  /** The scene's title card: it opens the scene with a title alone. */
  readonly arrival?: boolean | undefined
}

/** The stop where the sum is done: the terms are before it, the result from it on. */
const RESULT = "equation"

/**
 * The mark of the stop at `index`. Throws when the index is outside the track, so a caller
 * cannot show a mark for a stop that is not there.
 */
export function stopMark(stops: readonly MarkedStop[], index: number): string {
  const stop = stops[index]
  if (!stop) throw new Error(`No stop at index ${index}.`)
  const scene = stops
    .map((other, at) => ({ other, at }))
    .filter(({ other }) => other.stage === stop.stage)
  const place = scene.findIndex(({ at }) => at === index) + 1

  if (stop.stage === 0) {
    if (place === 1) return "0"
    if (stop.arrival) return `0.${place - 1}`
    const result = scene.findIndex(({ other }) => other.id === RESULT) + 1
    return result > 0 && place >= result ? "=" : "+"
  }
  return scene.length === 1 ? String(stop.stage) : `${stop.stage}.${place}`
}
