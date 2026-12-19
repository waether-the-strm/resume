// Each setting of the pill that splits as the lab's panel shows it: a slider, the part of the
// motion to watch, and what a change does. Only the lab reads this; the pill ships with
// params.ts alone. A test keeps the two in step: every setting has exactly one knob here.

import { hintLength, hintMarks, type HintStage } from "./hint.ts"
import { DEFAULTS, type SplitParams } from "./params.ts"
import type { Timeline } from "./sim.ts"
import { jerks, strainLimits } from "./strain.ts"

/** The three motions of the one object. Each has a clock of its own, and so a line in the panel. */
export type Motion = "split" | "strain" | "hint"

/**
 * When in a motion a setting shows: a stage. Some are spans of time (the wind-up, the pull, after
 * the snap), some are moments (each strand letting go, the snap, the pair pressable, the pair at
 * rest). The merge (the split played backwards, later) and the letting go (the strain's end) are
 * not on a clock, so they are stages of their own. The panel prints a setting's stage over its
 * explanation ("When"), marks the stages on the scrubber, and shows only one stage's settings
 * when it is chosen there.
 */
export type SplitStage =
  | "Wind-up"
  | "Pull"
  | "Strands let go"
  | "Snap"
  | "After the snap"
  | "Pressable"
  | "Rest"
  | "Merge"

/**
 * The strain's stages, as moments of a press held on the pill. The wind-up is the split's own, and
 * is set there.
 */
export type StrainStage = "Wait" | "Wind-up" | "Pull in" | "Hold" | "Letting go"

/**
 * The hint's stages, as steps of one round by itself (#394): the wait for the visitor to be idle,
 * each twitch, the two sets of words, and the pill's own words coming back.
 */
export type Stage = SplitStage | StrainStage | HintStage

/** Every stage of each motion, in the order it happens. */
export const STAGES_OF: Record<Motion, Stage[]> = {
  split: [
    "Wind-up",
    "Pull",
    "Strands let go",
    "Snap",
    "After the snap",
    "Pressable",
    "Rest",
    "Merge",
  ],
  strain: ["Wait", "Wind-up", "Pull in", "Hold", "Letting go"],
  hint: ["Wait", "Twitch", "pssst…", "hold me!", "Back"],
}

/** Every stage there is. */
export const STAGES: Stage[] = [
  ...new Set([...STAGES_OF.split, ...STAGES_OF.strain, ...STAGES_OF.hint]),
]

/** Where a stage is on the split's clock, in milliseconds. A moment has `from` equal to `to`. */
export interface StageMark {
  stage: Stage
  from: number
  to: number
}

/**
 * The stages of one split, on its clock: spans for the wind-up, the pull and after the snap, and
 * moments for each strand that lets go before the snap, the snap, the first moment the pair can
 * be pressed and the last frame, the pair at rest. A stage that does not happen (no wind-up, one
 * strand) is left out. The merge is not on this clock.
 */
export function stagesOf(timeline: Timeline, params: SplitParams): StageMark[] {
  const ms = (frame: number): number => Math.round(frame * timeline.dt * 1000)
  const end = Math.round(timeline.duration * 1000)
  const snap = timeline.snap >= 0 ? ms(timeline.snap) : end
  const windup = params.squeeze > 0 ? Math.min(params.windup, snap) : 0
  const marks: StageMark[] = []
  const span = (stage: Stage, from: number, to: number): void => {
    if (to > from) marks.push({ stage, from, to })
  }
  const moment = (stage: Stage, at: number): void => {
    marks.push({ stage, from: at, to: at })
  }
  span("Wind-up", 0, windup)
  span("Pull", windup, snap)
  for (const pop of timeline.pops) moment("Strands let go", ms(pop))
  if (timeline.snap >= 0) {
    moment("Snap", snap)
    span("After the snap", snap, end)
    moment("Pressable", ms(timeline.ready))
  }
  moment("Rest", end)
  return marks
}

/** How long the strain's line runs past the end of the pull in, in milliseconds. */
const HOLD_MS = 2000
/** The strain's line is rounded up to a multiple of this, so its scale holds still. */
const ROUND_MS = 500

/**
 * The length of the strain's line, in milliseconds since the press: the wait, the wind-up, the
 * pull in and two seconds of hold, rounded up to a round number.
 */
export function strainLength(timeline: Timeline, params: SplitParams): number {
  const limits = strainLimits(timeline, params)
  const raw = params.strainDelay + limits.windup * 1000 + Math.max(1, params.strainRise) + HOLD_MS
  return Math.ceil(raw / ROUND_MS) * ROUND_MS
}

/**
 * The stages of one press held on the pill, on its own clock, in milliseconds since the press:
 * spans for the wait before the strain starts, the wind-up, the pull in and the hold to the end of
 * the line, and a moment for each jerk inside the hold. A reach of 0 is a strain that is off: no
 * jerks. The letting go is not on this clock. A stage that does not happen (no wind-up) is left
 * out.
 */
export function strainStagesOf(timeline: Timeline, params: SplitParams): StageMark[] {
  const limits = strainLimits(timeline, params)
  const end = strainLength(timeline, params)
  const wait = Math.round(params.strainDelay)
  const windup = wait + Math.round(limits.windup * 1000)
  const rise = windup + Math.round(Math.max(1, params.strainRise))
  const marks: StageMark[] = []
  const span = (stage: Stage, from: number, to: number): void => {
    if (to > from) marks.push({ stage, from, to })
  }
  span("Wait", 0, wait)
  span("Wind-up", wait, windup)
  span("Pull in", windup, rise)
  span("Hold", rise, end)
  for (const jerk of jerks(end - params.strainDelay, limits, params)) {
    const at = Math.round(jerk.at + params.strainDelay)
    if (at <= end) marks.push({ stage: "Hold", from: at, to: at })
  }
  return marks
}

/**
 * The stages of one round of the hint, on its own clock, in milliseconds from the end of the
 * visitor's last input: spans for the wait, each twitch, "pssst…", "hold me!" and the way back.
 * `holdMe` is whether the strain can happen on this device; without it the round says "pssst…"
 * only. A twitch that cannot be seen (a strain that is off) is left out.
 */
export function hintStagesOf(
  timeline: Timeline,
  params: SplitParams,
  holdMe: boolean
): StageMark[] {
  return hintMarks(strainLimits(timeline, params), params, { holdMe })
}

/** The length of the hint's line, in milliseconds: to the pill's own words back. */
export function hintLengthOf(timeline: Timeline, params: SplitParams, holdMe: boolean): number {
  return hintLength(strainLimits(timeline, params), params, { holdMe })
}

/** What decides whether a setting does anything: the settings, and the pair's layout. */
export interface Context {
  params: SplitParams
  /** The pair stands in a column, and the pill splits up and down. */
  column: boolean
}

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
  stage: Stage
  /** Whether the setting does anything in this context; the panel hides it when it does not.
   *  Absent: always. */
  shows?: (context: Context) => boolean
  /** What to expect from a change, in plain words: the panel's tooltip. */
  hint: string
}

export interface KnobGroup {
  title: string
  /** The motion whose line, stages and panel the group belongs to. */
  motion: Motion
  /**
   * Where it sits among its motion's groups: the groups in the order they happen ("motion"), what
   * returns it ("back": the merge, the letting go) and its sound.
   */
  part: "motion" | "back" | "sound"
  /** True for the groups that change the timeline; the sound's group does not. */
  moves: boolean
  knobs: Knob[]
}

// When a setting does nothing, the panel hides it.
const onRow = ({ column }: Context): boolean => !column
const inColumn = ({ column }: Context): boolean => column
const squeezes = ({ params }: Context): boolean => params.squeeze > 0
/** Strands that let go one by one, before the snap: more than one. */
const strandByStrand = ({ params }: Context): boolean => Math.round(params.strands) > 1
/** A sheet and not one band: more than one strand, or a column, whose neck is always a sheet. */
const aSheet = ({ params, column }: Context): boolean => column || Math.round(params.strands) > 1
const waves = ({ params }: Context): boolean => params.wave > 0
const tears = ({ params }: Context): boolean => params.tear > 0
const bubbles = ({ params }: Context): boolean => params.bubble > 0
/** A strain that is on: a reach of 0 turns it off, and its other settings do nothing. */
const strains = ({ params }: Context): boolean => params.strainReach > 0
/** A creak that can be heard: the strain is on, and its volume is above 0. */
const creaks = ({ params }: Context): boolean => params.strainReach > 0 && params.creakVolume > 0

/** A twitch that can be seen: the strain is on, and the round has one. */
const twitches = ({ params }: Context): boolean =>
  params.strainReach > 0 && params.hintTwitches >= 1
/** More than one twitch: the time between them counts. */
const severalTwitches = ({ params }: Context): boolean =>
  params.strainReach > 0 && params.hintTwitches >= 2
/** A twitch that has a creak to make: the strain's own creak is not set to silent. */
const twitchCreaks = ({ params, column }: Context): boolean =>
  twitches({ params, column }) && params.creakVolume > 0

/** The panel: each motion's groups in the order they happen, then what returns it, then its sound. */
export const GROUPS: KnobGroup[] = [
  {
    title: "Wind-up",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "squeeze",
        label: "squeeze",
        min: 0,
        max: 20,
        step: 0.5,
        unit: "px",
        stage: "Wind-up",
        hint: "How far each end of the pill presses in before it lets go. The pill gets a little taller to keep its mass. Higher: a clearer gathering of force. 0: no wind-up, the pull starts on the click.",
      },
      {
        key: "windup",
        label: "time",
        min: 0,
        max: 400,
        step: 10,
        unit: "ms",
        stage: "Wind-up",
        shows: squeezes,
        hint: "How long the squeeze is held before the pull starts. Longer: more anticipation, and everything after it comes later. Does nothing when squeeze is 0.",
      },
    ],
  },
  {
    title: "Pull",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "pull",
        label: "distance",
        min: 0,
        max: 160,
        step: 1,
        unit: "px",
        stage: "Pull",
        shows: onRow,
        hint: "How far past its resting place each half travels. Higher: a longer neck, a later snap and a harder recoil. 0: the halves go straight to where the buttons rest.",
      },
      {
        key: "columnPull",
        label: "distance, column",
        min: 0,
        max: 120,
        step: 1,
        unit: "px",
        stage: "Pull",
        shows: inColumn,
        hint: "The same, where the pair stands in a column (a phone) and the pill splits up and down. There is less room above and below a pill than beside it, so it travels less. Set the layout to Column to see it.",
      },
      {
        key: "columnHang",
        label: "tears from, column",
        min: 0,
        max: 1,
        step: 1,
        options: ["middle", "top"],
        stage: "Pull",
        shows: inColumn,
        hint: "Where the pill stands in a column, and where it tears from. 0, the middle: the pill rests between where the two will be, and both halves leave it. 1, the top: the pill rests where the upper button does, the upper half hangs and the lower one drops away. Set the layout to Column to see it.",
      },
      {
        key: "columnBalance",
        label: "balance, column",
        min: -1,
        max: 1,
        step: 0.05,
        stage: "Pull",
        shows: inColumn,
        hint: "How the pull is shared between the halves in a column, as a share of its distance. 0: as the pill has it (from the middle both alike; from the top the upper half hangs still). Below 0 the lower half drags the upper one down with it before the snap, and the upper springs back after. Above 0 the upper half tears away upward on energy of its own, and the snap comes sooner.",
      },
      {
        key: "pullHz",
        label: "speed",
        min: 0.5,
        max: 8,
        step: 0.05,
        unit: "Hz",
        stage: "Pull",
        hint: "How fast the halves leave. Higher: a quick, snappy stretch and an earlier snap. Lower: slow, heavy gum. It is also the speed of the wind-up squeeze.",
      },
      {
        key: "pullDamping",
        label: "damping",
        min: 0.2,
        max: 1.5,
        step: 0.01,
        stage: "Pull",
        hint: "How the pull loses speed. Below 1 the halves rush out and are still fast when the thread snaps. Above 1 they creep towards the end, and the snap comes late and gently.",
      },
      {
        key: "breakAt",
        label: "snaps at",
        min: 0.3,
        max: 0.98,
        step: 0.01,
        stage: "Snap",
        hint: "The share of the full pull at which the last thread snaps. Lower: an early snap on a short neck. Higher: the gum stretches almost all the way first.",
      },
    ],
  },
  {
    title: "Neck",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "neckCurve",
        label: "thins early",
        min: 0.5,
        max: 6,
        step: 0.05,
        stage: "Pull",
        hint: "How soon the neck gets thin. 1: it thins evenly along the pull. Higher: it drops to a thread almost at once and stays a thread for most of the pull. With several strands it also shapes how the sheet narrows and how each strand thins.",
      },
      {
        key: "shoulder",
        label: "shoulder",
        min: 0.05,
        max: 1,
        step: 0.01,
        stage: "Pull",
        hint: "How far a body keeps its full height on the way into the neck. Higher: long, soft shoulders. Lower: the neck leaves the body abruptly. After the snap it shapes the torn ends too.",
      },
      {
        key: "waist",
        label: "waist",
        min: 0.05,
        max: 1,
        step: 0.01,
        stage: "Pull",
        hint: "How long the neck stays thin around its middle. Higher: a long, even thread with the thickening pushed out to the bodies. Lower: an hourglass, thin at one point only.",
      },
      {
        key: "spread",
        label: "slope",
        min: 0,
        max: 5,
        step: 0.05,
        stage: "Pull",
        shows: onRow,
        hint: "Keeps a short neck from looking like a notch cut into the pill: a shallow dip is spread wider, into the bodies. Higher: a wide, soft waist in the first moments of the pull. 0: off.",
      },
      {
        key: "thread",
        label: "thread at snap",
        min: 0.5,
        max: 12,
        step: 0.25,
        unit: "px",
        stage: "Snap",
        hint: "How thick a thread is at the moment it lets go. Higher: it tears while it is still a band, a blunt, heavy snap. Lower: it draws out to a hair first. With several strands this is each strand's thickness as it lets go.",
      },
      {
        key: "squash",
        label: "body squash",
        min: 0,
        max: 0.4,
        step: 0.01,
        stage: "Pull",
        hint: "How much flatter the two bodies get while they are pulled, as if their mass went into the neck. Higher: thinner halves at full stretch, and a bigger spring back to full height after the snap.",
      },
    ],
  },
  {
    title: "Cheese",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "strands",
        label: "strands",
        min: 1,
        max: 5,
        step: 1,
        stage: "Pull",
        hint: "How many strands the neck is made of. 1: one band, the plain gum, and the rest of this group does nothing. 2 to 5: a sheet with holes between the strands, each strand letting go on its own.",
      },
      {
        key: "cheeseFirst",
        label: "first lets go at",
        min: 0.2,
        max: 1,
        step: 0.01,
        stage: "Strands let go",
        shows: strandByStrand,
        hint: "The share of the pull at which the first strand lets go. The others follow at even steps until the snap. Lower: strands start popping early, one at a time. Near 1: they all go almost together.",
      },
      {
        key: "edgesFirst",
        label: "goes first",
        min: 0,
        max: 1,
        step: 1,
        options: ["middle", "edges"],
        stage: "Strands let go",
        shows: strandByStrand,
        hint: "The order. 1: the outer strands let go first and the last thread is in the middle. 0: the middle goes first, which leaves one long hole between the outer strands, and the last thread runs along an edge.",
      },
      {
        key: "cheesePinch",
        label: "sheet narrows",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Pull",
        shows: aSheet,
        hint: "How much the whole sheet narrows at its middle. 0: it stays as high as the pill and the strands run side by side. 1: it necks in like the one band and the strands come together. Lower leaves more room for holes.",
      },
      {
        key: "strandWidth",
        label: "strand width",
        min: 0.1,
        max: 1,
        step: 0.01,
        stage: "Pull",
        shows: aSheet,
        hint: "How much of its place a strand keeps once the holes are open. Lower: thin strings and big holes. 1: strands thin only by stretching, and the holes stay slits for longer.",
      },
      {
        key: "holeOpen",
        label: "holes open by",
        min: 0.05,
        max: 1,
        step: 0.01,
        stage: "Pull",
        shows: aSheet,
        hint: "The share of the pull by which the holes are fully open. Lower: holes are there from the first moment. Higher: the sheet stays whole for longer and the holes open late. Holes near the middle open first.",
      },
      {
        key: "holeSpan",
        label: "hole length",
        min: 0.3,
        max: 1,
        step: 0.01,
        stage: "Pull",
        shows: aSheet,
        hint: "How much of the neck's length an open hole takes. Lower: short holes, with a web of gum left at each body. 1: holes run from body to body.",
      },
      {
        key: "holeRound",
        label: "hole ends round",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Strands let go",
        shows: strandByStrand,
        hint: "The ends of the holes, and how deep a body caves in behind a strand that has let go. 0: pointed holes, like leaves, and a flat end. 1: round holes and a scooped end.",
      },
    ],
  },
  {
    title: "Swell",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "swellPull",
        label: "in the pull",
        min: -0.5,
        max: 0.5,
        step: 0.01,
        stage: "Pull",
        hint: "Bows the bodies' straight edges while they are pulled. Above 0: they swell into barrels. Below 0: they thin in the middle. It grows with the pull. 0: the edges stay straight until the snap.",
      },
      {
        key: "swellSnap",
        label: "kick at snap",
        min: -0.6,
        max: 0.6,
        step: 0.01,
        stage: "After the snap",
        hint: "The kick the snap gives the bodies. Above 0: both halves puff up, then swing thinner and settle. Below 0: they pinch first. How long it rings is the jelly speed and damping.",
      },
    ],
  },
  {
    title: "Recoil",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "recoilHz",
        label: "speed",
        min: 0.5,
        max: 10,
        step: 0.05,
        unit: "Hz",
        stage: "After the snap",
        hint: "How fast the two halves travel back from the end of the pull to where the buttons rest. Higher: they snap back. Lower: they drift back.",
      },
      {
        key: "recoilDamping",
        label: "damping",
        min: 0.1,
        max: 1.5,
        step: 0.01,
        stage: "After the snap",
        hint: "Whether the halves overshoot on the way back. Below about 0.5 they run towards each other and bounce, and with a small gap they can touch. Near 1 they arrive once and stop.",
      },
      {
        key: "tipHz",
        label: "jelly speed",
        min: 0.5,
        max: 14,
        step: 0.05,
        unit: "Hz",
        stage: "After the snap",
        hint: "The speed of everything that wobbles in place: torn ends rounding into caps, stubs drawing back, the bodies' height and swell. Higher: a quick, tight wobble. Lower: slow and heavy.",
      },
      {
        key: "tipDamping",
        label: "jelly damping",
        min: 0.1,
        max: 1.5,
        step: 0.01,
        stage: "After the snap",
        hint: "How long the jelly keeps wobbling. Lower: several bounces, the ends go flat and bulge again. Near 1: the ends round off once, with no bounce.",
      },
    ],
  },
  {
    title: "Wave",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "wave",
        label: "height",
        min: 0,
        max: 8,
        step: 0.1,
        unit: "px",
        stage: "After the snap",
        hint: "The height of the wave that runs along both halves from the tear. 0: no wave. Higher: an outline that ripples. The real buttons take over only when it has died away.",
      },
      {
        key: "waveLength",
        label: "length",
        min: 20,
        max: 300,
        step: 5,
        unit: "px",
        stage: "After the snap",
        shows: waves,
        hint: "The distance from crest to crest. Short: many small ripples. Long: one slow bulge travelling along the pill.",
      },
      {
        key: "waveSpeed",
        label: "speed",
        min: 100,
        max: 3000,
        step: 25,
        unit: "px/s",
        stage: "After the snap",
        shows: waves,
        hint: "How fast the wave travels from the tear to the far ends. Lower: you see it crawl outwards. Higher: the whole outline shivers at once.",
      },
      {
        key: "waveDecay",
        label: "dies in",
        min: 50,
        max: 1500,
        step: 10,
        unit: "ms",
        stage: "After the snap",
        shows: waves,
        hint: "How long the wave lasts. Longer: more ripples, and a longer wait before the buttons can be pressed.",
      },
      {
        key: "waveSway",
        label: "pulse / sway",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "After the snap",
        shows: waves,
        hint: "What the wave does to the outline. 0: top and bottom move apart and together, so the body pulses thicker and thinner. 1: they move the same way, so the body sways like a ribbon.",
      },
    ],
  },
  {
    title: "Two pills",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "gap",
        label: "gap",
        min: 0,
        max: 48,
        step: 1,
        unit: "px",
        stage: "Rest",
        hint: "The space between the two buttons at rest. It is also where the halves aim, so a smaller gap is a shorter neck, and a bouncy recoil is more likely to make them touch.",
      },
      {
        key: "line",
        label: "quiet line",
        min: 0.5,
        max: 4,
        step: 0.25,
        unit: "px",
        stage: "Rest",
        hint: "The thickness of the quiet pill's outline, in the gum and in the real button.",
      },
      {
        key: "drainDelay",
        label: "drain after",
        min: 0,
        max: 600,
        step: 10,
        unit: "ms",
        stage: "After the snap",
        hint: "How long after the snap the right half stays filled before it starts to empty.",
      },
      {
        key: "drain",
        label: "drain time",
        min: 0,
        max: 1000,
        step: 10,
        unit: "ms",
        stage: "After the snap",
        hint: "How long the right half takes to empty, from filled to an outline. Its label changes colour with it.",
      },
    ],
  },
  {
    title: "Labels",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "labelOut",
        label: "one leaves",
        min: 0,
        max: 600,
        step: 10,
        unit: "ms",
        stage: "Wind-up",
        hint: "How fast the one label fades once the pill is pressed. 0: gone at once. Longer: the words are still there while the neck forms under them.",
      },
      {
        key: "labelDelay",
        label: "two after snap",
        min: -400,
        max: 600,
        step: 10,
        unit: "ms",
        stage: "After the snap",
        hint: "When the two new labels begin to appear, counted from the snap. Below 0: they come in while the gum is still stretching, and ride the halves out.",
      },
      {
        key: "labelIn",
        label: "two arrive",
        min: 0,
        max: 800,
        step: 10,
        unit: "ms",
        stage: "After the snap",
        hint: "How long the two labels take to fade in. Until everything rests they move and squash with their halves.",
      },
    ],
  },
  {
    title: "Pressable",
    motion: "split",
    part: "motion",
    moves: true,
    knobs: [
      {
        key: "readyPx",
        label: "near enough",
        min: 0.2,
        max: 8,
        step: 0.1,
        unit: "px",
        stage: "Pressable",
        hint: "The two buttons can be pressed once their words are in and both bodies stay this close to where the buttons rest. The wave and the jelly may still run under them. Higher: pressable sooner, while they still settle. Lower: only once they are still. The scrubber marks the moment.",
      },
    ],
  },
  {
    title: "Merge",
    motion: "split",
    part: "back",
    moves: false,
    knobs: [
      {
        key: "mergeRate",
        label: "speed",
        min: 0.5,
        max: 6,
        step: 0.05,
        unit: "×",
        stage: "Merge",
        hint: "Escape plays the split backwards. This is how many times faster it runs. 1: the same pace. Higher: the two snap back into one.",
      },
      {
        key: "mergeAfter",
        label: "merges after",
        min: 0,
        max: 10000,
        step: 100,
        unit: "ms",
        stage: "Merge",
        hint: "The pair merges back into one by itself once this long has passed with no pointer, key, focus or scroll input, counted from the moment the open has landed, so it is how long the pair stands still. Any input starts the count again. Short: barely time to choose. Long: it waits. 0: it never merges by itself.",
      },
      {
        key: "mergeVolume",
        label: "merge sound",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Merge",
        hint: "The ploop turned round, played as the two close into one: the bubble falls, the body rises from where it landed back to where it began, and the tear closes it. Its loudness as a share of the volume below. 0: the merge is silent.",
      },
    ],
  },
  {
    title: "Ploop",
    motion: "split",
    part: "sound",
    moves: false,
    knobs: [
      {
        key: "volume",
        label: "volume",
        min: 0,
        max: 0.8,
        step: 0.01,
        stage: "Snap",
        hint: "How loud the ploop is. The strands' pops and the bubble are shares of it, so they follow. 0: silence.",
      },
      {
        key: "toneFrom",
        label: "pitch from",
        min: 60,
        max: 1600,
        step: 5,
        unit: "Hz",
        stage: "Snap",
        hint: "Where the body of the sound starts. Higher: a bright, small plip. Lower: a heavy ploop.",
      },
      {
        key: "toneTo",
        label: "pitch to",
        min: 40,
        max: 1600,
        step: 5,
        unit: "Hz",
        stage: "Snap",
        hint: "Where the pitch lands. Below the start: it drops, like mass falling back. Above the start: it rises, like a drop of water.",
      },
      {
        key: "toneSweep",
        label: "sweep",
        min: 5,
        max: 300,
        step: 1,
        unit: "ms",
        stage: "Snap",
        hint: "How fast the pitch gets from one to the other. Short: a pop, close to a click. Long: a glide you can hear.",
      },
      {
        key: "toneDecay",
        label: "ring",
        min: 20,
        max: 600,
        step: 5,
        unit: "ms",
        stage: "Snap",
        hint: "How long the body of the sound rings. Short: dry. Long: a rounder, wetter tail.",
      },
      {
        key: "tear",
        label: "tear",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Snap",
        hint: "A short burst of noise at the very start, the wet p of the ploop, as a share of the volume. 0: a pure tone.",
      },
      {
        key: "tearHz",
        label: "tear colour",
        min: 300,
        max: 6000,
        step: 50,
        unit: "Hz",
        stage: "Snap",
        shows: tears,
        hint: "The colour of that burst. Lower: a dull thud. Higher: a crisp, sticky click.",
      },
      {
        key: "tearDecay",
        label: "tear length",
        min: 5,
        max: 150,
        step: 1,
        unit: "ms",
        stage: "Snap",
        shows: tears,
        hint: "How long that burst lasts. Longer: less of a p and more of a tearing hiss.",
      },
      {
        key: "strandPop",
        label: "strand pops",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Strands let go",
        shows: strandByStrand,
        hint: "How loud the small pop is when a strand lets go before the snap, as a share of the volume. It is the ploop pitched higher, without the bubble. 0: the strands go in silence.",
      },
      {
        key: "bubble",
        label: "bubble",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Snap",
        hint: "A second, short note that rises and answers the ploop, as a share of the volume. 0: no answer.",
      },
      {
        key: "bubbleDelay",
        label: "bubble after",
        min: 0,
        max: 300,
        step: 5,
        unit: "ms",
        stage: "Snap",
        shows: bubbles,
        hint: "How long after the snap the bubble answers. Short: one sound with a tail. Long: two sounds, ploop and then plip.",
      },
      {
        key: "bubbleHz",
        label: "bubble pitch",
        min: 100,
        max: 2000,
        step: 10,
        unit: "Hz",
        stage: "Snap",
        shows: bubbles,
        hint: "Where the bubble's pitch starts. It rises from there. Higher: a smaller drop.",
      },
    ],
  },
  {
    title: "Pull in",
    motion: "strain",
    part: "motion",
    moves: false,
    knobs: [
      {
        key: "strainDelay",
        label: "starts after",
        min: 60,
        max: 600,
        step: 10,
        unit: "ms",
        stage: "Wait",
        shows: strains,
        hint: "How long the button must be held before the pill starts to strain. A press that ends sooner is a click and splits it as before. Short: it strains at once, on any firm press. Long: only a deliberate hold.",
      },
      {
        key: "strainReach",
        label: "reach",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Pull in",
        hint: "How far the gum is pulled while the mouse is held, as a share of the way from the end of the wind-up to the first strand letting go. It never gets further than that: a held pill strains and does not tear. Higher: nearly at the point of tearing. Lower: a gentle tug. 0: holding does nothing, and the settings below are hidden.",
      },
      {
        key: "strainRise",
        label: "pull in",
        min: 150,
        max: 2000,
        step: 10,
        unit: "ms",
        stage: "Pull in",
        shows: strains,
        hint: "How long the gum takes to be pulled to its reach, after the wind-up. It starts fast and slows as it tightens. Short: a yank. Long: a slow, heavy pull.",
      },
    ],
  },
  {
    title: "Hold",
    motion: "strain",
    part: "motion",
    moves: false,
    knobs: [
      {
        key: "strainSlip",
        label: "slip",
        min: 0.02,
        max: 0.5,
        step: 0.01,
        stage: "Hold",
        shows: strains,
        hint: "Once there, the gum creeps on, slips back and creeps again. This is how far it slips each time, as a share of the way pulled. Higher: it gives a lot, and tightens again. Lower: it barely gives.",
      },
      {
        key: "strainPace",
        label: "jerks",
        min: 1,
        max: 8,
        step: 0.1,
        unit: "/s",
        stage: "Hold",
        shows: strains,
        hint: "How many times a second the gum slips, on average. Each one is a little sooner or later than the last. Higher: a nervous judder. Lower: long, slow creeps between the slips.",
      },
      {
        key: "strainTremble",
        label: "tremble",
        min: 0.005,
        max: 0.06,
        step: 0.005,
        stage: "Hold",
        shows: strains,
        hint: "A fine shiver of the gum on top of the jerks, as a share of the way pulled. It is what keeps it from ever standing dead still. Higher: it shakes. Lower: a smooth creep.",
      },
    ],
  },
  {
    title: "Letting go",
    motion: "strain",
    part: "back",
    moves: false,
    knobs: [
      {
        key: "strainReturn",
        label: "return",
        min: 1,
        max: 12,
        step: 0.5,
        unit: "×",
        stage: "Letting go",
        shows: strains,
        hint: "Letting go anywhere but on the pill (the pointer leaves it, Escape) eases the gum back to the one pill, this many times faster than it was pulled. Letting go on the pill tears it instead. Higher: it snaps back. Lower: it sags back.",
      },
    ],
  },
  {
    title: "Creak",
    motion: "strain",
    part: "sound",
    moves: false,
    knobs: [
      {
        key: "creakVolume",
        label: "volume",
        min: 0,
        max: 0.5,
        step: 0.01,
        stage: "Hold",
        shows: strains,
        hint: "How loud the stretched rubber creaks while the gum is held. It creaks while the gum moves and goes quiet where it holds. 0: the strain is silent.",
      },
      {
        key: "creakPitch",
        label: "pitch",
        min: 150,
        max: 1200,
        step: 10,
        unit: "Hz",
        stage: "Hold",
        shows: creaks,
        hint: "Where the creak sits when the gum is slack. Its pitch rises from here as the gum tightens. Higher: a thin squeak. Lower: a groan.",
      },
      {
        key: "creakRough",
        label: "roughness",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Hold",
        shows: creaks,
        hint: "How coarse the creak is. Lower: a smooth squeal, like a wet finger on glass. Higher: a rough stick and slip, like a rubber glove pulled apart.",
      },
    ],
  },
  {
    title: "Wait",
    motion: "hint",
    part: "motion",
    moves: false,
    knobs: [
      {
        key: "hintWait",
        label: "idle for",
        min: 1000,
        max: 20000,
        step: 100,
        unit: "ms",
        stage: "Wait",
        hint: "How long the visitor must do nothing before the pill first twitches. Any input (a move of the mouse, a key, a scroll, a touch) starts the count again. Short: it hints soon. Long: only for someone who has really stopped.",
      },
    ],
  },
  {
    title: "Twitch",
    motion: "hint",
    part: "motion",
    moves: false,
    knobs: [
      {
        key: "hintTwitches",
        label: "twitches",
        min: 0,
        max: 4,
        step: 1,
        stage: "Twitch",
        shows: ({ params }) => params.strainReach > 0,
        hint: "How many times the pill twitches in a round, before it says anything. A twitch is the very beginning of the strain, let go at once. 0: no twitch, the round is the words only. Needs the strain's reach above 0.",
      },
      {
        key: "hintTwitch",
        label: "pull",
        min: 100,
        max: 900,
        step: 10,
        unit: "ms",
        stage: "Twitch",
        shows: twitches,
        hint: "How far into the strain the twitch goes, in milliseconds of a mouse held. It is the strain's own path: a short pull is a flinch, a long one nearly a real strain. The wind-up, the pull in and the return are set under Split and Strain.",
      },
      {
        key: "hintGap",
        label: "apart",
        min: 600,
        max: 8000,
        step: 100,
        unit: "ms",
        stage: "Twitch",
        shows: severalTwitches,
        hint: "The time from the start of one twitch to the start of the next. Short: a double flinch. Long: two separate nudges.",
      },
    ],
  },
  {
    title: "Words",
    motion: "hint",
    part: "motion",
    moves: false,
    knobs: [
      {
        key: "hintPssst",
        label: "pssst… after",
        min: 300,
        max: 8000,
        step: 100,
        unit: "ms",
        stage: "pssst…",
        hint: 'How long after the last twitch has been let go the pill\'s words give way to "pssst…". Short: the words follow the twitch at once. Long: the pill goes still first.',
      },
      {
        key: "hintHold",
        label: "hold me! after",
        min: 300,
        max: 8000,
        step: 100,
        unit: "ms",
        stage: "hold me!",
        hint: 'How long after "pssst…" "hold me!" is added to it. Only where a mouse can hover and the strain is on: elsewhere the round ends with "pssst…", because nothing can be held.',
      },
      {
        key: "hintRise",
        label: "rise",
        min: 100,
        max: 2000,
        step: 50,
        unit: "ms",
        stage: "pssst…",
        hint: 'How long each change of words takes: the words rise in from below, as the cover\'s own words did, and the old ones leave first. It is the same for "pssst…", "hold me!" and the way back. Short: a snap. Long: a slow swap.',
      },
      {
        key: "hintStay",
        label: "stay",
        min: 1000,
        max: 12000,
        step: 100,
        unit: "ms",
        stage: "hold me!",
        hint: "How long the words stay, counted from the last of them coming in, before the pill's own words come back. Short: a flash. Long: time to read it and hold the button.",
      },
    ],
  },
  {
    title: "Back",
    motion: "hint",
    part: "back",
    moves: false,
    knobs: [
      {
        key: "hintRest",
        label: "rest",
        min: 1000,
        max: 20000,
        step: 100,
        unit: "ms",
        stage: "Back",
        hint: "How long after the pill's own words are back the next round begins, if the visitor has stayed away. The next round never starts before the idle time above has passed since the last input. Short: it nags. Long: it is a rare treat.",
      },
    ],
  },
  {
    title: "Creak",
    motion: "hint",
    part: "sound",
    moves: false,
    knobs: [
      {
        key: "hintVolume",
        label: "volume",
        min: 0,
        max: 1,
        step: 0.01,
        stage: "Twitch",
        shows: twitchCreaks,
        hint: "How loud a twitch creaks, as a share of the strain's own creak (set under Strain). 0: the twitch is silent. It is heard only where a sound is already allowed to play: a page that has not been pressed yet is silent, because a browser starts no sound without a gesture.",
      },
    ],
  },
]

/**
 * A pasted record over a layout's defaults: known keys with finite numbers are taken, clamped
 * to their slider, and everything else is ignored. So an old JSON still loads after a setting
 * is added or renamed. The row fills from `DEFAULTS`; the column from `COLUMN`.
 */
export function withDefaults(given: unknown, base: SplitParams = DEFAULTS): SplitParams {
  const params = { ...base }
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
