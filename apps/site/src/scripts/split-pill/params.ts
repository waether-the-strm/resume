// The settings of the pill that splits: one flat record of numbers, so the lab's panel can show
// every one as a slider and hand the whole set back as JSON (each one's slider, phase and
// explanation are in knobs.ts). The row plays `DEFAULTS`, the set Jan settled on in the lab's
// panel on 16 Dec 2026. The column plays `COLUMN`, a complete record of its own: his set of
// 17 Dec, with the return shortened. `paramsFor` picks one. A new set from the panel replaces
// the record of the layout it was tuned in.
//
// Springs are given as a frequency (how fast, in hertz) and a damping ratio (1 settles without
// overshoot, lower wobbles), because those are the two things an eye can tune.

export interface SplitParams {
  /** How far each end squeezes in before the pill lets go, in pixels. 0: no wind-up. */
  squeeze: number
  /** How long the wind-up lasts, in milliseconds. */
  windup: number

  /** How far past its resting place each half is pulled, in pixels. */
  pull: number
  /** The same where the pair stands in a column and the pill splits along the vertical axis. */
  columnPull: number
  /** In a column, where the pill stands and tears from: 0 the middle of the pair, both halves
   *  leaving it; 1 the top, where the upper pill rests, so the upper half hangs and the lower
   *  one drops away. */
  columnHang: number
  /** In a column, the upper half's own pull, as a share of the pull: 0 the pill's own (both
   *  leave alike from the middle; from the top, the upper hangs still). Below 0 the lower half
   *  drags it down before the snap; above 0 it tears away upward with energy of its own. */
  columnBalance: number
  /** The pull's spring: speed, in hertz. */
  pullHz: number
  /** The pull's spring: damping ratio. */
  pullDamping: number
  /** The thread snaps at this share of the full pull. */
  breakAt: number

  /** How early the neck thins: 1 thins evenly, higher thins at once and leaves a long thread. */
  neckCurve: number
  /** How long the bodies' shoulders run into the neck, as a share of its half length. */
  shoulder: number
  /** How long the thread stays thin around its middle, as a share of its half length. */
  waist: number
  /** How far a shoulder runs for the height it loses: higher is a gentler slope, and a wide
   *  soft waist at the start in place of a notch. */
  spread: number
  /** The thread's thickness the moment it snaps, in pixels. */
  thread: number
  /** How much thinner the bodies get at full stretch, as a share of their height. */
  squash: number

  /** How much the bodies' straight edges bow at full pull, as a share of their height.
   *  Positive swells, negative thins. */
  swellPull: number
  /** The kick the snap gives the swell, as a share of the height. The jelly rings it out. */
  swellSnap: number

  /** How many strands the neck is. 1: one band. More: a sheet with holes, like pulled cheese. */
  strands: number
  /** The first strand lets go at this share of the pull; the last one is the snap. */
  cheeseFirst: number
  /** Which strands let go first. 1: from the edges in, so the last thread is in the middle.
   *  0: from the middle out, which leaves one long hole between the outer strands. */
  edgesFirst: number
  /** How much the sheet narrows at its middle: 0 stays as high as the pill, 1 as the one band. */
  cheesePinch: number
  /** How much of its slot a strand fills once the holes are open: lower is thinner strands
   *  and bigger holes. */
  strandWidth: number
  /** The holes are fully open at this share of the pull. */
  holeOpen: number
  /** How much of the neck's length an open hole takes. The rest stays fused at the bodies. */
  holeSpan: number
  /** The ends of a hole: 0 a point, like a leaf, 1 round. */
  holeRound: number

  /** The halves' way back to rest: speed, in hertz. */
  recoilHz: number
  /** The halves' way back to rest: damping ratio. */
  recoilDamping: number
  /** The jelly: the torn ends rounding off and the bodies' height, speed in hertz. */
  tipHz: number
  /** The jelly: damping ratio. */
  tipDamping: number

  /** The wave that runs out from the snap: its height, in pixels. 0: no wave. */
  wave: number
  /** The wave's length, crest to crest, in pixels. */
  waveLength: number
  /** How fast it travels along the bodies, in pixels a second. */
  waveSpeed: number
  /** How long it takes to die away, in milliseconds (to about a third of its height). */
  waveDecay: number
  /** What it does to the outline: 0 the bodies pulse thicker and thinner, 1 they sway like a
   *  ribbon. */
  waveSway: number

  /** The space between the two pills at rest, in pixels. */
  gap: number
  /** The quiet pill's line, in pixels. */
  line: number
  /** When the right half starts to empty, in milliseconds after the snap. */
  drainDelay: number
  /** How long the right half takes to empty to its line, in milliseconds. */
  drain: number

  /** How long the one label takes to leave, in milliseconds from the click. */
  labelOut: number
  /** When the two labels start to arrive, in milliseconds after the snap. Negative: before it. */
  labelDelay: number
  /** How long the two labels take to arrive, in milliseconds. */
  labelIn: number

  /** Merging plays the split backwards, at this many times its speed. */
  mergeRate: number
  /** The pair merges by itself after standing this long at rest without input, counted from the
   *  moment the open has landed or from the last input, in milliseconds. 0: never. Not while a
   *  mouse rests on the pair, a keyboard is on it, or the page is hidden. */
  mergeAfter: number

  /** The pair can be pressed once every edge of both bodies stays this close to its button, in
   *  pixels. */
  readyPx: number

  /** The merge's sound, the ploop turned round: its loudness as a share of `volume`. 0: silent. */
  mergeVolume: number

  /** How long the mouse must be held on the pill before it starts to strain, in milliseconds.
   *  A press that ends sooner is a click and splits it as it always did. */
  strainDelay: number
  /** How far the strain gets towards the first strand letting go, as a share of the way from the
   *  end of the wind-up. 0: holding does not strain at all. 1: right up to the last frame
   *  before a strand lets go. It never gets further than that. */
  strainReach: number
  /** How long the gum takes to be pulled to that point, in milliseconds. */
  strainRise: number
  /** In the jerks, how far it slips back each time, as a share of the way it has been pulled. */
  strainSlip: number
  /** How many jerks a second, on average. Each one is a little shorter or longer than the last. */
  strainPace: number
  /** A fine tremble of the gum while it is held, as a share of the way it has been pulled. */
  strainTremble: number
  /** Letting go off the pill: the gum eases back to the one pill this many times faster than it
   *  was pulled. */
  strainReturn: number
  /** The creak's loudness: peak gain. 0: the strain is silent. */
  creakVolume: number
  /** The creak's pitch where the gum is slack, in hertz: its resonances rise from here as the
   *  gum tightens. */
  creakPitch: number
  /** How rough the creak is, from a smooth squeal (0) to a coarse stick and slip (1). */
  creakRough: number

  /** The pill hints by itself while it is whole (hint.ts): how long, in milliseconds,
   *  with no input before the first twitch of a round. */
  hintWait: number
  /** After the words are back, the next round starts this long after, in milliseconds. */
  hintRest: number
  /** How many times the pill twitches in a round. 0: no twitch, only the words. */
  hintTwitches: number
  /** The time from the start of one twitch to the start of the next, in milliseconds. */
  hintGap: number
  /** "pssst…" takes the pill's words this long after the last twitch ends, in milliseconds. */
  hintPssst: number
  /** "hold me!" is added to it this long after, in milliseconds. */
  hintHold: number
  /** The words stay this long, counted from the last of them coming in, in milliseconds. */
  hintStay: number
  /** Each change of words takes this long, in milliseconds: the rise of the cover's own words. */
  hintRise: number
  /** The twitch's creak, as a share of the strain's. 0: the twitch is silent. */
  hintVolume: number

  /** The ploop's loudness: peak gain. */
  volume: number
  /** The body of the ploop: where the pitch starts, in hertz. */
  toneFrom: number
  /** The body of the ploop: where the pitch lands, in hertz. */
  toneTo: number
  /** How long the pitch takes to get there, in milliseconds. */
  toneSweep: number
  /** How long the body rings, in milliseconds. */
  toneDecay: number
  /** The wet tear at the start: its share of the loudness. */
  tear: number
  /** The tear's colour: the centre of its band, in hertz. */
  tearHz: number
  /** How long the tear lasts, in milliseconds. */
  tearDecay: number
  /** A strand that lets go before the snap pops: its share of the loudness. */
  strandPop: number
  /** The bubble that answers: its share of the loudness. */
  bubble: number
  /** When the bubble answers, in milliseconds after the snap. */
  bubbleDelay: number
  /** Where the bubble's pitch starts, in hertz. It rises from there. */
  bubbleHz: number
}

export const DEFAULTS: SplitParams = {
  squeeze: 16.5,
  windup: 230,

  pull: 94,
  columnPull: 67,
  columnHang: 1,
  columnBalance: -0.15,
  pullHz: 1.5,
  pullDamping: 0.87,
  breakAt: 0.86,

  neckCurve: 2.2,
  shoulder: 0.42,
  waist: 0.62,
  spread: 1.6,
  thread: 2.5,
  squash: 0.1,

  swellPull: -0.06,
  swellSnap: 0.14,

  strands: 4,
  cheeseFirst: 0.62,
  edgesFirst: 1,
  cheesePinch: 0.4,
  strandWidth: 0.6,
  holeOpen: 0.5,
  holeSpan: 0.85,
  holeRound: 0.8,

  recoilHz: 3.2,
  recoilDamping: 0.6,
  tipHz: 5.5,
  tipDamping: 0.42,

  wave: 6.7,
  waveLength: 185,
  waveSpeed: 1050,
  waveDecay: 570,
  waveSway: 0.91,

  gap: 12,
  line: 1.5,
  drainDelay: 40,
  drain: 260,

  labelOut: 120,
  labelDelay: 60,
  labelIn: 220,

  mergeRate: 3.6,
  mergeAfter: 12000,

  readyPx: 1.5,

  mergeVolume: 0.6,

  strainDelay: 150,
  strainReach: 0.85,
  strainRise: 700,
  strainSlip: 0.22,
  strainPace: 3,
  strainTremble: 0.02,
  strainReturn: 4,
  creakVolume: 0.1,
  creakPitch: 420,
  creakRough: 0.5,

  hintWait: 3600,
  hintRest: 3600,
  hintTwitches: 2,
  hintGap: 1800,
  hintPssst: 1200,
  hintHold: 1200,
  hintStay: 4000,
  hintRise: 800,
  hintVolume: 0.6,

  volume: 0.22,
  toneFrom: 430,
  toneTo: 130,
  toneSweep: 75,
  toneDecay: 170,
  tear: 0.35,
  tearHz: 1900,
  tearDecay: 28,
  strandPop: 0.35,
  bubble: 0.5,
  bubbleDelay: 85,
  bubbleHz: 520,
}

/**
 * The column's settings: a complete record, so every key has the value the column plays.
 * Keys that match the row are the same numbers; keys Jan set for the column on 17 Dec 2026
 * differ. `pull` stays the row's distance (his JSON said 86); a column uses `columnPull`.
 * `mergeAfter` is the time the pair stands still before it merges by itself. His number of
 * 17 Dec was 2000 ms, shortened to 1500; on 19 Dec he set 3500, the row's, after the first
 * production rows showed the pair closing before a choice on phones. On 22 Dec 12000, on a row
 * and a column alike: a visitor said it closed too soon, and Jan wants it to close only after
 * real inactivity. It is not a `--motion-*`
 * token: the tear is a scripted model, and this number is what times the return.
 */
export const COLUMN: SplitParams = {
  squeeze: 13.5,
  windup: 230,

  pull: 94,
  columnPull: 67,
  columnHang: 1,
  columnBalance: -0.15,
  pullHz: 1.9,
  pullDamping: 1,
  breakAt: 0.88,

  neckCurve: 1.05,
  shoulder: 0.12,
  waist: 0.63,
  spread: 2.15,
  thread: 2.75,
  squash: 0.28,

  swellPull: -0.45,
  swellSnap: 0.14,

  strands: 5,
  cheeseFirst: 0.6,
  edgesFirst: 1,
  cheesePinch: 0.59,
  strandWidth: 0.46,
  holeOpen: 0.71,
  holeSpan: 0.76,
  holeRound: 0.46,

  recoilHz: 3.2,
  recoilDamping: 0.6,
  tipHz: 5.5,
  tipDamping: 0.42,

  wave: 6.7,
  waveLength: 185,
  waveSpeed: 1050,
  waveDecay: 570,
  waveSway: 0.91,

  gap: 13,
  line: 1.5,
  drainDelay: 40,
  drain: 260,

  labelOut: 120,
  labelDelay: 60,
  labelIn: 220,

  mergeRate: 3.6,
  mergeAfter: 12000,

  readyPx: 1.5,

  mergeVolume: 0.14,

  strainDelay: 150,
  strainReach: 0.85,
  strainRise: 700,
  strainSlip: 0.22,
  strainPace: 3,
  strainTremble: 0.02,
  strainReturn: 4,
  creakVolume: 0.1,
  creakPitch: 420,
  creakRough: 0.5,

  hintWait: 3600,
  hintRest: 3600,
  hintTwitches: 2,
  hintGap: 1800,
  hintPssst: 1200,
  hintHold: 1200,
  hintStay: 4000,
  hintRise: 800,
  hintVolume: 0.6,

  volume: 0.22,
  toneFrom: 430,
  toneTo: 130,
  toneSweep: 75,
  toneDecay: 170,
  tear: 0.35,
  tearHz: 1900,
  tearDecay: 28,
  strandPop: 0.35,
  bubble: 0.5,
  bubbleDelay: 85,
  bubbleHz: 520,
}

/** The settings a layout plays: the row's record, or the column's. */
export function paramsFor(column: boolean): SplitParams {
  return column ? COLUMN : DEFAULTS
}
