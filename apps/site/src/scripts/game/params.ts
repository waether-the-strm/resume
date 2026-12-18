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

// The warmth (#317, round 2): how the game looks, moves and sounds around the play. None of it
// changes the play: `sim.ts` never reads it. Sizes are shares of `scale` again, times are in ms
// or Hz. A setting with two looks names both; 0 and 1 are the two, a number between blends them.
export const JUICE = {
  // The flood: a splat of paint grown from the pill (splat.ts).
  /** How long the paint takes to cover the view, in ms. */
  floodMs: 820,
  /** It fades this long once the view is covered, in ms. */
  floodFadeMs: 420,
  /** The pill starts to fall this long after the press, in ms. */
  fallAfterMs: 260,
  /** How lumpy the edge is: the sum of the harmonics' amplitudes, as a share of the radius. */
  splatLumps: 0.16,
  /** The look of the edge. 0: a round blob of a few broad lobes. 1: a splash, with sharp
   *  fingers from higher harmonics. Between: both, blended. */
  splatSplash: 0.55,
  /** How much the edge breathes while it grows, as a share of each lobe. */
  splatWobble: 0.35,
  /** Droplets thrown just ahead of the front. */
  splatDrops: 7,
  /** A droplet's largest radius, in shares of `scale`. */
  splatDrop: 0.028,

  // The rubber paddle (jelly.ts).
  /** The paddle's springs, in Hz, and their damping ratio: the split-pill's jelly. */
  jellyHz: 5.5,
  jellyDamping: 0.42,
  /** At this speed (shares of the board's width per second) the paddle is stretched most. */
  stretchSpeed: 2.4,
  /** The most it stretches along its motion: 0.35 is 35 % longer. */
  stretchMax: 0.35,
  /** How thin a stretch makes it: the share of the stretch taken off its height. */
  stretchThin: 0.6,
  /** How long the stretch lags the hand, in ms: it trails a fast swipe. */
  stretchLag: 70,
  /** Where the stretch goes. 0: both ends grow from the middle. 1: the leading end stays with
   *  the hand and only the tail grows behind it. */
  stretchTrail: 0.6,
  /** The dip when the ball lands: a kick, as a share of the paddle's height. */
  hitDip: 0.3,
  /** The squash of the fall's landing, per share of the board's height a second it falls. */
  landDip: 0.14,

  // The bricks.
  /** The pop of a word setting into its brick, in ms, and the most it is delayed at random. */
  setPopMs: 320,
  setJitterMs: 70,
  /** The wobble of a brick that is struck and holds, in ms. */
  wobbleMs: 360,

  // The shakes, in shares of `scale`; the stage's offset never exceeds `shakeMax`.
  shakeBreak: 0.0035,
  shakeMiss: 0.012,
  shakeMax: 0.016,
  /** How fast a shake dies away: its amplitude falls by e every 1/shakeDecay seconds. */
  shakeDecay: 11,
  /** A short freeze of the play on a break, in ms. */
  hitStopMs: 40,

  // The extras.
  /** The ball's trail: this many ghosts, each this many frames behind the last. */
  trail: 4,
  trailGap: 2,
  /** A combo (breaks without touching the paddle) throws the letters this much harder each,
   *  up to `comboCap` breaks. */
  comboBurst: 0.14,
  comboCap: 8,

  // The sound (sound-plan.ts). The loudest any voice gets, 0 to 1.
  volume: 0.16,
}

export type Juice = typeof JUICE
