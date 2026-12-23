// The game's two boards (#317): narrow screens and wide ones. A narrow board stacks the cover's
// words into more, shorter rows, and its times come out much faster, so the two never race each
// other (Jan, 19 Dec 2026). The split is by the board itself, the game's view, never the device:
// a tablet held upright plays like a phone. The line is the cover's own: `Cover.astro` turns narrow
// at `@media (max-width: 759px)`, and `NARROW_PX` (lib/sky.ts) is the same 760 for the intro. It is
// kept apart from `NARROW_PX` so a change to the sky never moves times between boards.
// Every time keeps the board's exact size, so a third board or a fair conversion can come later.

export const SCREENS = ["narrow", "wide"] as const
export type Screen = (typeof SCREENS)[number]

/** A board narrower than this is a narrow one, in CSS pixels. */
export const NARROW_BELOW = 760

/** The board a game of this width plays on. */
export const screenOf = (width: number): Screen => (width < NARROW_BELOW ? "narrow" : "wide")

export const isScreen = (value: unknown): value is Screen =>
  typeof value === "string" && (SCREENS as readonly string[]).includes(value)

/** A board's side, as sent, is believed between these, in CSS pixels. */
export const SIDE_MIN = 100
export const SIDE_MAX = 10_000

export const isSide = (n: unknown): n is number =>
  typeof n === "number" && Number.isInteger(n) && n >= SIDE_MIN && n <= SIDE_MAX

/** A resize this small, on each side, is fitted without a word: a browser's bar sliding in or out
 * (Jan, 19 Dec 2026; ADR 0025). */
export const QUIET_RESIZE = 0.15

/**
 * Whether a window resized during a game asks the player (pause, start over or play on) or is
 * fitted quietly. It asks when either side changed by more than `QUIET_RESIZE`, and always when
 * the window crossed the line between narrow and wide, so small steps never walk a desktop
 * across it unnoticed.
 */
export function asksOnResize(
  board: { w: number; h: number },
  view: { w: number; h: number }
): boolean {
  if (screenOf(view.w) !== screenOf(board.w)) return true
  return (
    Math.abs(view.w / board.w - 1) > QUIET_RESIZE || Math.abs(view.h / board.h - 1) > QUIET_RESIZE
  )
}
