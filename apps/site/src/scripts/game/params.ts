// The game behind "Boring, gimme some fun!" (#317), the MVP: every number of the play in one
// flat record, so a lab panel can tune it later the way it tunes the pill that splits.
//
// Sizes and speeds are shares of the board, not pixels: `scale` is the square root of the
// board's area, so a phone and a desktop play alike (`scaleOf`).

export const PARAMS = {
  /** The ball's speed, in shares of `scale` per second. */
  speed: 0.62,
  /** Each brick broken adds this share to the speed, up to `speedMax` times the start. */
  speedUp: 0.012,
  speedMax: 1.45,
  /** The ball's radius, in shares of `scale`, and its limits in px. */
  ball: 0.0085,
  ballMin: 6,
  ballMax: 10,
  /** How far off the vertical the ball leaves the paddle at its very end, in degrees. */
  maxAngle: 62,
  /** The least steepness of the ball after any bounce, as a share of its speed. */
  minRise: 0.28,
  /** Keys move the paddle this many shares of the board's width per second. */
  keySpeed: 1.25,
  /** The paddle's distance from the bottom, in shares of its own height. */
  paddleLift: 1.4,
  /** A brick at least this tall (px) takes two hits: the title's words. */
  bigHeight: 56,
  /** A broken brick drops a crumb this often. */
  crumbChance: 0.32,
  /** A crumb falls this many shares of the board's height per second. */
  crumbFall: 0.32,
  /** The crumb's size, in shares of `scale`. */
  crumb: 0.012,
  /** Catching a "time" crumb takes this many seconds off. */
  timeBonus: 2,
  /** A "wide" crumb makes the paddle this much wider, for this many seconds. */
  wideScale: 1.6,
  wideFor: 8,
  /** A ball lost past the paddle adds this many seconds. */
  missPenalty: 5,
}

export type Params = typeof PARAMS

/** The unit sizes and speeds are shares of: the square root of the board's area. */
export const scaleOf = (width: number, height: number): number => Math.sqrt(width * height)
