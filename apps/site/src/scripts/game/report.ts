// What the game counts for the site's own measuring (ADR 0022), beside the loop and never in the
// simulation: the control a player is using, and the class of the frame rate. Pure: no DOM, no
// clock of its own. The game (game.ts) tells these what happened and reports through the
// `report` it is handed; nothing here posts.

import type { UsageFields } from "../../lib/usage.ts"

export type Control = NonNullable<UsageFields<"game_move">["control"]>
export type FpsClass = NonNullable<UsageFields<"game_end">["fps"]>

/** The control behind a pointer event, or undefined for a pointer the browser does not name. */
export function controlOf(pointerType: string): Control | undefined {
  return pointerType === "mouse" || pointerType === "touch" || pointerType === "pen"
    ? pointerType
    : undefined
}

/** The frames of a game, counted by class: under 30 a second, 30 to 50, over 50. */
export type Frames = [under30: number, from30to50: number, over50: number]

export const noFrames = (): Frames => [0, 0, 0]

/** Counts one frame that took `ms` into its class. A frame of no time (the first) is not one. */
export function countFrame(frames: Frames, ms: number): void {
  if (!(ms > 0)) return
  if (ms > 1000 / 30) frames[0] += 1
  else if (ms > 1000 / 50) frames[1] += 1
  else frames[2] += 1
}

/**
 * A game's time as `game_end` says it: rounded to the whole second, in milliseconds (43.012 s is
 * 43000). The board keeps the time to the millisecond; the visit's row does not, so the two never
 * match exactly and a name is never joined to a visit (ADR 0022, amended 20 Dec).
 */
export const wholeSecondsMs = (seconds: number): number => Math.round(seconds) * 1000

const CLASSES: readonly FpsClass[] = ["under30", "30to50", "over50"]

/**
 * The class of the typical frame: the one the middle frame falls in, when the frames are put in
 * order from the slowest. Undefined when no frame was counted.
 */
export function fpsClass(frames: Readonly<Frames>): FpsClass | undefined {
  const total = frames[0] + frames[1] + frames[2]
  if (total === 0) return undefined
  let seen = 0
  for (let i = 0; i < 3; i++) {
    seen += frames[i] ?? 0
    if (seen * 2 >= total) return CLASSES[i]
  }
  return CLASSES[2]
}

export interface Controls {
  /** The control in use now, if any yet. */
  readonly current: Control | undefined
  /** How many times the player took up another control. */
  readonly switches: number
  /**
   * The player used `control` at `now` (milliseconds). `first`: the first control of the game;
   * `switch`: another one than before; `same`: the one in use.
   */
  take(control: Control, now: number): "first" | "switch" | "same"
  /** The control that was in use for the longest time up to `now`. */
  most(now: number): Control | undefined
}

/** The controls of one game: which is in use, since when, and how long each has been. */
export function controls(): Controls {
  let current: Control | undefined
  let since = 0
  let switches = 0
  const held = new Map<Control, number>()
  const hold = (now: number): void => {
    if (current === undefined) return
    held.set(current, (held.get(current) ?? 0) + Math.max(0, now - since))
    since = now
  }
  return {
    get current() {
      return current
    },
    get switches() {
      return switches
    },
    take(control, now) {
      if (control === current) return "same"
      const first = current === undefined
      hold(now)
      if (!first) switches += 1
      current = control
      since = now
      if (!held.has(control)) held.set(control, 0)
      return first ? "first" : "switch"
    },
    most(now) {
      hold(now)
      let best: Control | undefined
      let longest = -1
      for (const [control, ms] of held) {
        if (ms > longest) {
          best = control
          longest = ms
        }
      }
      return best
    },
  }
}
