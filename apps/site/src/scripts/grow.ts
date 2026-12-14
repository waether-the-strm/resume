// The logic of scene 2's growing title (#239), apart from the page: which state of the title a
// stop belongs to, and how a state splits into the part set at once and the words that flap in.
// No DOM here. The guide (guide.ts) does the showing.

/** One step of the growth, as the guide's content gives it. */
export interface Grow {
  /** The stop of scene 2 where the title reaches this state. */
  stop: string
  /** The whole title in this state. */
  text: string
  /** The words that arrive at its end; the rest of the title is set at once. */
  added: string
}

export interface TitleParts {
  head: string
  added: string
  tail: string
}

/** A stop, as far as the title needs to know it. */
export interface StopRef {
  id: string
  stage: number
  /** Where its hold starts, in screens (the track's placed stops have it). */
  from?: number
  /** The scene's title card. */
  arrival?: boolean | undefined
  /** Where it stands in its scene (0 to 1). */
  t?: number
}

/**
 * The state of the title (0: the first sentence; 1..n: after each growth) at every stop of the
 * track, in track order. Before scene 2 it is 0, after it the last: the title is only ever said
 * in scene 2, and a reader coming back up from scene 3 finds it whole.
 */
export function levelsAt(stops: readonly StopRef[], grows: readonly Grow[]): number[] {
  const reached = grows.map((grow) => stops.findIndex((stop) => stop.id === grow.stop))
  return stops.map((stop, index) => {
    if (stop.stage < 2) return 0
    if (stop.stage > 2) return grows.length
    return reached.filter((at) => at >= 0 && at <= index).length
  })
}

/**
 * A state of the title split around the words that arrive: before them, them, after them. The
 * space in front of the added words stays with the text before them, so that when the line
 * breaks there, the new line starts with the word and not with a space.
 */
export function split(grow: Grow): TitleParts {
  const at = grow.text.lastIndexOf(grow.added)
  if (at < 0) return { head: grow.text, added: "", tail: "" }
  const added = grow.added.trimStart()
  const lead = grow.added.length - added.length
  return {
    head: grow.text.slice(0, at + lead),
    added,
    tail: grow.text.slice(at + grow.added.length),
  }
}

/** What the title does to get from one state to another. */
export type Move = "none" | "add" | "melt" | "set"

/**
 * One state forward flaps in, one back melts away; any other distance (a jump by the rail, a
 * scrollbar) lands on the right state without replaying the steps between.
 */
export function moveBetween(from: number, to: number): Move {
  if (from === to) return "none"
  if (to === from + 1) return "add"
  if (to === from - 1) return "melt"
  return "set"
}
