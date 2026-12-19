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
