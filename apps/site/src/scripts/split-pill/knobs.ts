// Each setting of the pill that splits as the lab's panel shows it: a slider, the part of the
// motion to watch, and what a change does. Only the lab reads this; the pill ships with
// params.ts alone. A test keeps the two in step: every setting has exactly one knob here.

import { DEFAULTS, type SplitParams } from "./params.ts"

/** When in the motion a setting shows. The panel prints it over the setting's explanation. */
export type Phase =
  | "Wind-up"
  | "Pull"
  | "Pull, strand by strand"
  | "Snap"
  | "After the snap"
  | "Rest"
  | "Merge"
  | "Sound"

export interface Knob {
  key: keyof SplitParams
  label: string
  min: number
  max: number
  step: number
  unit?: string
  /**
   * The names of 0 and 1. Such a knob runs 0 to 1 in steps of 1 and the panel shows it as a
   * toggle.
   */
  options?: [string, string]
  /** The part of the motion to watch when this changes. */
  phase: Phase
  /** What to expect from a change, in plain words: the panel's tooltip. */
  hint: string
}

export interface KnobGroup {
  title: string
  /** True for the groups that change the timeline; the sound's group does not. */
  moves: boolean
  knobs: Knob[]
}

/** The panel, in the order the motion happens. */
export const GROUPS: KnobGroup[] = [
  {
    title: "Wind-up",
    moves: true,
    knobs: [
      {
        key: "squeeze",
        label: "squeeze",
        min: 0,
        max: 20,
        step: 0.5,
        unit: "px",
        phase: "Wind-up",
        hint: "How far each end of the pill presses in before it lets go. The pill gets a little taller to keep its mass. Higher: a clearer gathering of force. 0: no wind-up, the pull starts on the click.",
      },
      {
        key: "windup",
        label: "time",
        min: 0,
        max: 400,
        step: 10,
        unit: "ms",
        phase: "Wind-up",
        hint: "How long the squeeze is held before the pull starts. Longer: more anticipation, and everything after it comes later. Does nothing when squeeze is 0.",
      },
    ],
  },
  {
    title: "Pull",
    moves: true,
    knobs: [
      {
        key: "pull",
        label: "distance",
        min: 0,
        max: 160,
        step: 1,
        unit: "px",
        phase: "Pull",
        hint: "How far past its resting place each half travels. Higher: a longer neck, a later snap and a harder recoil. 0: the halves go straight to where the buttons rest.",
      },
      {
        key: "columnPull",
        label: "distance, column",
        min: 0,
        max: 120,
        step: 1,
        unit: "px",
        phase: "Pull",
        hint: "The same, where the pair stands in a column (a phone) and the pill splits up and down. There is less room above and below a pill than beside it, so it travels less. Turn the stage to a column to see it.",
      },
      {
        key: "columnHang",
        label: "tears from, column",
        min: 0,
        max: 1,
        step: 1,
        options: ["middle", "top"],
        phase: "Pull",
        hint: "Where the pill stands in a column, and where it tears from. 0, the middle: the pill rests between where the two will be, and both halves leave it. 1, the top: the pill rests where the upper button does, the upper half hangs and the lower one drops away. Turn the stage to a column to see it.",
      },
      {
        key: "columnBalance",
        label: "balance, column",
        min: -1,
        max: 1,
        step: 0.05,
        phase: "Pull",
        hint: "How the pull is shared between the halves in a column, as a share of its distance. 0: as the pill has it (from the middle both alike; from the top the upper half hangs still). Below 0 the lower half drags the upper one down with it before the snap, and the upper springs back after. Above 0 the upper half tears away upward on energy of its own, and the snap comes sooner.",
      },
      {
        key: "pullHz",
        label: "speed",
        min: 0.5,
        max: 8,
        step: 0.05,
        unit: "Hz",
        phase: "Pull",
        hint: "How fast the halves leave. Higher: a quick, snappy stretch and an earlier snap. Lower: slow, heavy gum. It is also the speed of the wind-up squeeze.",
      },
      {
        key: "pullDamping",
        label: "damping",
        min: 0.2,
        max: 1.5,
        step: 0.01,
        phase: "Pull",
        hint: "How the pull loses speed. Below 1 the halves rush out and are still fast when the thread snaps. Above 1 they creep towards the end, and the snap comes late and gently.",
      },
      {
        key: "breakAt",
        label: "snaps at",
        min: 0.3,
        max: 0.98,
        step: 0.01,
        phase: "Snap",
        hint: "The share of the full pull at which the last thread snaps. Lower: an early snap on a short neck. Higher: the gum stretches almost all the way first.",
      },
    ],
  },
  {
    title: "Neck",
    moves: true,
    knobs: [
      {
        key: "neckCurve",
        label: "thins early",
        min: 0.5,
        max: 6,
        step: 0.05,
        phase: "Pull",
        hint: "How soon the neck gets thin. 1: it thins evenly along the pull. Higher: it drops to a thread almost at once and stays a thread for most of the pull. With several strands it also shapes how the sheet narrows and how each strand thins.",
      },
      {
        key: "shoulder",
        label: "shoulder",
        min: 0.05,
        max: 1,
        step: 0.01,
        phase: "Pull",
        hint: "How far a body keeps its full height on the way into the neck. Higher: long, soft shoulders. Lower: the neck leaves the body abruptly. After the snap it shapes the torn ends too.",
      },
      {
        key: "waist",
        label: "waist",
        min: 0.05,
        max: 1,
        step: 0.01,
        phase: "Pull",
        hint: "How long the neck stays thin around its middle. Higher: a long, even thread with the thickening pushed out to the bodies. Lower: an hourglass, thin at one point only.",
      },
      {
        key: "spread",
        label: "slope",
        min: 0,
        max: 5,
        step: 0.05,
        phase: "Pull",
        hint: "Keeps a short neck from looking like a notch cut into the pill: a shallow dip is spread wider, into the bodies. Higher: a wide, soft waist in the first moments of the pull. 0: off.",
      },
      {
        key: "thread",
        label: "thread at snap",
        min: 0.5,
        max: 12,
        step: 0.25,
        unit: "px",
        phase: "Snap",
        hint: "How thick a thread is at the moment it lets go. Higher: it tears while it is still a band, a blunt, heavy snap. Lower: it draws out to a hair first. With several strands this is each strand's thickness as it lets go.",
      },
      {
        key: "squash",
        label: "body squash",
        min: 0,
        max: 0.4,
        step: 0.01,
        phase: "Pull",
        hint: "How much flatter the two bodies get while they are pulled, as if their mass went into the neck. Higher: thinner halves at full stretch, and a bigger spring back to full height after the snap.",
      },
    ],
  },
  {
    title: "Cheese",
    moves: true,
    knobs: [
      {
        key: "strands",
        label: "strands",
        min: 1,
        max: 5,
        step: 1,
        phase: "Pull",
        hint: "How many strands the neck is made of. 1: one band, the plain gum, and the rest of this group does nothing. 2 to 5: a sheet with holes between the strands, each strand letting go on its own.",
      },
      {
        key: "cheeseFirst",
        label: "first lets go at",
        min: 0.2,
        max: 1,
        step: 0.01,
        phase: "Pull, strand by strand",
        hint: "The share of the pull at which the first strand lets go. The others follow at even steps until the snap. Lower: strands start popping early, one at a time. Near 1: they all go almost together.",
      },
      {
        key: "edgesFirst",
        label: "goes first",
        min: 0,
        max: 1,
        step: 1,
        options: ["middle", "edges"],
        phase: "Pull, strand by strand",
        hint: "The order. 1: the outer strands let go first and the last thread is in the middle. 0: the middle goes first, which leaves one long hole between the outer strands, and the last thread runs along an edge.",
      },
      {
        key: "cheesePinch",
        label: "sheet narrows",
        min: 0,
        max: 1,
        step: 0.01,
        phase: "Pull",
        hint: "How much the whole sheet narrows at its middle. 0: it stays as high as the pill and the strands run side by side. 1: it necks in like the one band and the strands come together. Lower leaves more room for holes.",
      },
      {
        key: "strandWidth",
        label: "strand width",
        min: 0.1,
        max: 1,
        step: 0.01,
        phase: "Pull",
        hint: "How much of its place a strand keeps once the holes are open. Lower: thin strings and big holes. 1: strands thin only by stretching, and the holes stay slits for longer.",
      },
      {
        key: "holeOpen",
        label: "holes open by",
        min: 0.05,
        max: 1,
        step: 0.01,
        phase: "Pull",
        hint: "The share of the pull by which the holes are fully open. Lower: holes are there from the first moment. Higher: the sheet stays whole for longer and the holes open late. Holes near the middle open first.",
      },
      {
        key: "holeSpan",
        label: "hole length",
        min: 0.3,
        max: 1,
        step: 0.01,
        phase: "Pull",
        hint: "How much of the neck's length an open hole takes. Lower: short holes, with a web of gum left at each body. 1: holes run from body to body.",
      },
      {
        key: "holeRound",
        label: "hole ends round",
        min: 0,
        max: 1,
        step: 0.01,
        phase: "Pull, strand by strand",
        hint: "The ends of the holes, and how deep a body caves in behind a strand that has let go. 0: pointed holes, like leaves, and a flat end. 1: round holes and a scooped end.",
      },
    ],
  },
  {
    title: "Swell",
    moves: true,
    knobs: [
      {
        key: "swellPull",
        label: "in the pull",
        min: -0.5,
        max: 0.5,
        step: 0.01,
        phase: "Pull",
        hint: "Bows the bodies' straight edges while they are pulled. Above 0: they swell into barrels. Below 0: they thin in the middle. It grows with the pull. 0: the edges stay straight until the snap.",
      },
      {
        key: "swellSnap",
        label: "kick at snap",
        min: -0.6,
        max: 0.6,
        step: 0.01,
        phase: "After the snap",
        hint: "The kick the snap gives the bodies. Above 0: both halves puff up, then swing thinner and settle. Below 0: they pinch first. How long it rings is the jelly speed and damping.",
      },
    ],
  },
  {
    title: "Recoil",
    moves: true,
    knobs: [
      {
        key: "recoilHz",
        label: "speed",
        min: 0.5,
        max: 10,
        step: 0.05,
        unit: "Hz",
        phase: "After the snap",
        hint: "How fast the two halves travel back from the end of the pull to where the buttons rest. Higher: they snap back. Lower: they drift back.",
      },
      {
        key: "recoilDamping",
        label: "damping",
        min: 0.1,
        max: 1.5,
        step: 0.01,
        phase: "After the snap",
        hint: "Whether the halves overshoot on the way back. Below about 0.5 they run towards each other and bounce, and with a small gap they can touch. Near 1 they arrive once and stop.",
      },
      {
        key: "tipHz",
        label: "jelly speed",
        min: 0.5,
        max: 14,
        step: 0.05,
        unit: "Hz",
        phase: "After the snap",
        hint: "The speed of everything that wobbles in place: torn ends rounding into caps, stubs drawing back, the bodies' height and swell. Higher: a quick, tight wobble. Lower: slow and heavy.",
      },
      {
        key: "tipDamping",
        label: "jelly damping",
        min: 0.1,
        max: 1.5,
        step: 0.01,
        phase: "After the snap",
        hint: "How long the jelly keeps wobbling. Lower: several bounces, the ends go flat and bulge again. Near 1: the ends round off once, with no bounce.",
      },
    ],
  },
  {
    title: "Wave",
    moves: true,
    knobs: [
      {
        key: "wave",
        label: "height",
        min: 0,
        max: 8,
        step: 0.1,
        unit: "px",
        phase: "After the snap",
        hint: "The height of the wave that runs along both halves from the tear. 0: no wave. Higher: an outline that ripples. The real buttons take over only when it has died away.",
      },
      {
        key: "waveLength",
        label: "length",
        min: 20,
        max: 300,
        step: 5,
        unit: "px",
        phase: "After the snap",
        hint: "The distance from crest to crest. Short: many small ripples. Long: one slow bulge travelling along the pill.",
      },
      {
        key: "waveSpeed",
        label: "speed",
        min: 100,
        max: 3000,
        step: 25,
        unit: "px/s",
        phase: "After the snap",
        hint: "How fast the wave travels from the tear to the far ends. Lower: you see it crawl outwards. Higher: the whole outline shivers at once.",
      },
      {
        key: "waveDecay",
        label: "dies in",
        min: 50,
        max: 1500,
        step: 10,
        unit: "ms",
        phase: "After the snap",
        hint: "How long the wave lasts. Longer: more ripples, and a longer wait before the buttons can be pressed.",
      },
      {
        key: "waveSway",
        label: "pulse / sway",
        min: 0,
        max: 1,
        step: 0.01,
        phase: "After the snap",
        hint: "What the wave does to the outline. 0: top and bottom move apart and together, so the body pulses thicker and thinner. 1: they move the same way, so the body sways like a ribbon.",
      },
    ],
  },
  {
    title: "Two pills",
    moves: true,
    knobs: [
      {
        key: "gap",
        label: "gap",
        min: 0,
        max: 48,
        step: 1,
        unit: "px",
        phase: "Rest",
        hint: "The space between the two buttons at rest. It is also where the halves aim, so a smaller gap is a shorter neck, and a bouncy recoil is more likely to make them touch.",
      },
      {
        key: "line",
        label: "quiet line",
        min: 0.5,
        max: 4,
        step: 0.25,
        unit: "px",
        phase: "Rest",
        hint: "The thickness of the quiet pill's outline, in the gum and in the real button.",
      },
      {
        key: "drainDelay",
        label: "drain after",
        min: 0,
        max: 600,
        step: 10,
        unit: "ms",
        phase: "After the snap",
        hint: "How long after the snap the right half stays filled before it starts to empty.",
      },
      {
        key: "drain",
        label: "drain time",
        min: 0,
        max: 1000,
        step: 10,
        unit: "ms",
        phase: "After the snap",
        hint: "How long the right half takes to empty, from filled to an outline. Its label changes colour with it.",
      },
    ],
  },
  {
    title: "Labels",
    moves: true,
    knobs: [
      {
        key: "labelOut",
        label: "one leaves",
        min: 0,
        max: 600,
        step: 10,
        unit: "ms",
        phase: "Wind-up",
        hint: "How fast the one label fades once the pill is pressed. 0: gone at once. Longer: the words are still there while the neck forms under them.",
      },
      {
        key: "labelDelay",
        label: "two after snap",
        min: -400,
        max: 600,
        step: 10,
        unit: "ms",
        phase: "After the snap",
        hint: "When the two new labels begin to appear, counted from the snap. Below 0: they come in while the gum is still stretching, and ride the halves out.",
      },
      {
        key: "labelIn",
        label: "two arrive",
        min: 0,
        max: 800,
        step: 10,
        unit: "ms",
        phase: "After the snap",
        hint: "How long the two labels take to fade in. Until everything rests they move and squash with their halves.",
      },
    ],
  },
  {
    title: "Pressable",
    moves: true,
    knobs: [
      {
        key: "readyPx",
        label: "near enough",
        min: 0.2,
        max: 8,
        step: 0.1,
        unit: "px",
        phase: "After the snap",
        hint: "The two buttons can be pressed once their words are in and both bodies stay this close to where the buttons rest. The wave and the jelly may still run under them. Higher: pressable sooner, while they still settle. Lower: only once they are still. The scrubber marks the moment.",
      },
    ],
  },
  {
    title: "Merge",
    moves: false,
    knobs: [
      {
        key: "mergeRate",
        label: "speed",
        min: 0.5,
        max: 6,
        step: 0.05,
        unit: "×",
        phase: "Merge",
        hint: "Escape plays the split backwards. This is how many times faster it runs. 1: the same pace. Higher: the two snap back into one.",
      },
      {
        key: "mergeAfter",
        label: "merges after",
        min: 0,
        max: 10000,
        step: 100,
        unit: "ms",
        phase: "Merge",
        hint: "The pair merges back into one by itself once this long has passed with no pointer, key, focus or scroll input, counted from the moment it can be pressed. Any input starts the count again. Short: barely time to choose. Long: it waits. 0: it never merges by itself.",
      },
      {
        key: "mergeVolume",
        label: "merge sound",
        min: 0,
        max: 1,
        step: 0.01,
        phase: "Merge",
        hint: "The ploop turned round, played as the two close into one: the bubble falls, the body rises from where it landed back to where it began, and the tear closes it. Its loudness as a share of the volume below. 0: the merge is silent.",
      },
    ],
  },
  {
    title: "Ploop",
    moves: false,
    knobs: [
      {
        key: "volume",
        label: "volume",
        min: 0,
        max: 0.8,
        step: 0.01,
        phase: "Sound",
        hint: "How loud the ploop is. The strands' pops and the bubble are shares of it, so they follow. 0: silence.",
      },
      {
        key: "toneFrom",
        label: "pitch from",
        min: 60,
        max: 1600,
        step: 5,
        unit: "Hz",
        phase: "Sound",
        hint: "Where the body of the sound starts. Higher: a bright, small plip. Lower: a heavy ploop.",
      },
      {
        key: "toneTo",
        label: "pitch to",
        min: 40,
        max: 1600,
        step: 5,
        unit: "Hz",
        phase: "Sound",
        hint: "Where the pitch lands. Below the start: it drops, like mass falling back. Above the start: it rises, like a drop of water.",
      },
      {
        key: "toneSweep",
        label: "sweep",
        min: 5,
        max: 300,
        step: 1,
        unit: "ms",
        phase: "Sound",
        hint: "How fast the pitch gets from one to the other. Short: a pop, close to a click. Long: a glide you can hear.",
      },
      {
        key: "toneDecay",
        label: "ring",
        min: 20,
        max: 600,
        step: 5,
        unit: "ms",
        phase: "Sound",
        hint: "How long the body of the sound rings. Short: dry. Long: a rounder, wetter tail.",
      },
      {
        key: "tear",
        label: "tear",
        min: 0,
        max: 1,
        step: 0.01,
        phase: "Sound",
        hint: "A short burst of noise at the very start, the wet p of the ploop, as a share of the volume. 0: a pure tone.",
      },
      {
        key: "tearHz",
        label: "tear colour",
        min: 300,
        max: 6000,
        step: 50,
        unit: "Hz",
        phase: "Sound",
        hint: "The colour of that burst. Lower: a dull thud. Higher: a crisp, sticky click.",
      },
      {
        key: "tearDecay",
        label: "tear length",
        min: 5,
        max: 150,
        step: 1,
        unit: "ms",
        phase: "Sound",
        hint: "How long that burst lasts. Longer: less of a p and more of a tearing hiss.",
      },
      {
        key: "strandPop",
        label: "strand pops",
        min: 0,
        max: 1,
        step: 0.01,
        phase: "Pull, strand by strand",
        hint: "How loud the small pop is when a strand lets go before the snap, as a share of the volume. It is the ploop pitched higher, without the bubble. 0: the strands go in silence.",
      },
      {
        key: "bubble",
        label: "bubble",
        min: 0,
        max: 1,
        step: 0.01,
        phase: "Sound",
        hint: "A second, short note that rises and answers the ploop, as a share of the volume. 0: no answer.",
      },
      {
        key: "bubbleDelay",
        label: "bubble after",
        min: 0,
        max: 300,
        step: 5,
        unit: "ms",
        phase: "Sound",
        hint: "How long after the snap the bubble answers. Short: one sound with a tail. Long: two sounds, ploop and then plip.",
      },
      {
        key: "bubbleHz",
        label: "bubble pitch",
        min: 100,
        max: 2000,
        step: 10,
        unit: "Hz",
        phase: "Sound",
        hint: "Where the bubble's pitch starts. It rises from there. Higher: a smaller drop.",
      },
    ],
  },
]

/**
 * A pasted record over the defaults: known keys with finite numbers are taken, clamped to
 * their slider, and everything else is ignored. So an old JSON still loads after a setting is
 * added or renamed.
 */
export function withDefaults(given: unknown): SplitParams {
  const params = { ...DEFAULTS }
  if (typeof given !== "object" || given === null) return params
  const record = given as Record<string, unknown>
  for (const group of GROUPS) {
    for (const knob of group.knobs) {
      const value = record[knob.key]
      if (typeof value !== "number" || !Number.isFinite(value)) continue
      const within = Math.min(knob.max, Math.max(knob.min, value))
      // A count is a whole number.
      params[knob.key] = knob.step === 1 ? Math.round(within) : within
    }
  }
  return params
}
