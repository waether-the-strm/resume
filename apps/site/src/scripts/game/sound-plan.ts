// The game's sounds as plans (#317, round 2): what each moment plays, as a list of voices with
// pitches, times and loudness. Pure, so the choices are tested here; `sound.ts` plays a plan
// with WebAudio, the way the ploop is played (split-pill/ploop.ts): no file to load.
//
// Short, quiet and soft: sines and triangles, nothing square, every voice under `volume`.
// Nobody but Jan judges these by ear; the numbers are a first guess.

/** A tone: a pitch that glides from `from` to `to` over `glide` seconds. */
export interface Tone {
  kind: "tone"
  wave: "sine" | "triangle"
  /** Seconds after the moment. */
  at: number
  from: number
  to: number
  glide: number
  peak: number
  /** From the peak back to silence, in seconds. */
  length: number
}

/** Noise through a band-pass filter whose centre glides from `from` to `to`. */
export interface Noise {
  kind: "noise"
  at: number
  from: number
  to: number
  q: number
  peak: number
  length: number
}

export type Voice = Tone | Noise

export type Cue =
  /** The paint floods the view. */
  | { type: "flood"; length: number }
  /** The ball lands on the paddle; `off` is where, -1 the left end to 1 the right. */
  | { type: "paddle"; off: number }
  /** A brick is struck and holds: it cracks. */
  | { type: "hit" }
  /** A brick breaks; `combo` counts the breaks since the ball last touched the paddle (1 up). */
  | { type: "break"; combo: number }
  | { type: "catch" }
  | { type: "miss" }
  | { type: "win" }

/** The break's pop climbs this many semitones per break of a combo... */
export const COMBO_STEP = 2
/** ...for at most this many steps. */
export const COMBO_STEPS = 9
/** The longest any voice lasts, glide or decay, in seconds (the flood aside). */
export const LONGEST = 0.6

const semis = (base: number, n: number): number => base * 2 ** (n / 12)
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/** The pitch of a break's pop for a combo. */
export const popPitch = (combo: number): number =>
  semis(523.25, clamp(Math.round(combo) - 1, 0, COMBO_STEPS) * COMBO_STEP)

/** The pitch of the paddle's boing, by where it is struck: lower left, higher right. */
export const boingPitch = (off: number): number => semis(196, clamp(off, -1, 1) * 7)

/** The win's run: a major arpeggio up two octaves. */
export const WIN_RUN = [0, 4, 7, 12, 16, 19, 24].map((n) => semis(523.25, n))

export function plan(cue: Cue, volume: number): Voice[] {
  const v = Math.max(0, Math.min(1, volume))
  if (v === 0) return []
  switch (cue.type) {
    case "flood": {
      const length = clamp(cue.length, 0.2, 1.2)
      return [
        // The wet splat: a low thump that drops, under a breath of noise that opens up.
        {
          kind: "tone",
          wave: "sine",
          at: 0,
          from: 150,
          to: 55,
          glide: 0.12,
          peak: v,
          length: 0.22,
        },
        { kind: "noise", at: 0, from: 380, to: 2600, q: 0.8, peak: v * 0.55, length },
      ]
    }
    case "paddle": {
      const f = boingPitch(cue.off)
      return [
        // A soft boing: up a little, then down past where it started.
        {
          kind: "tone",
          wave: "sine",
          at: 0,
          from: f * 1.25,
          to: f * 0.82,
          glide: 0.14,
          peak: v * 0.8,
          length: 0.2,
        },
        {
          kind: "tone",
          wave: "triangle",
          at: 0,
          from: f * 2,
          to: f * 1.7,
          glide: 0.08,
          peak: v * 0.2,
          length: 0.09,
        },
      ]
    }
    case "hit":
      return [
        // A crack: a dry tick and a short scratch of high noise.
        { kind: "noise", at: 0, from: 3200, to: 1800, q: 2.5, peak: v * 0.6, length: 0.06 },
        {
          kind: "tone",
          wave: "triangle",
          at: 0,
          from: 900,
          to: 620,
          glide: 0.04,
          peak: v * 0.35,
          length: 0.07,
        },
      ]
    case "break": {
      const f = popPitch(cue.combo)
      return [
        // A pop: a quick rise into the note, with a click of noise on top.
        {
          kind: "tone",
          wave: "sine",
          at: 0,
          from: f * 0.6,
          to: f,
          glide: 0.025,
          peak: v * 0.85,
          length: 0.11,
        },
        { kind: "noise", at: 0, from: 1800, to: 1200, q: 1.4, peak: v * 0.35, length: 0.03 },
      ]
    }
    case "catch":
      // A bright chime: two notes a fifth apart, the second a breath later.
      return [
        {
          kind: "tone",
          wave: "triangle",
          at: 0,
          from: 1318.5,
          to: 1318.5,
          glide: 0.01,
          peak: v * 0.5,
          length: 0.26,
        },
        {
          kind: "tone",
          wave: "sine",
          at: 0.05,
          from: 1975.5,
          to: 1975.5,
          glide: 0.01,
          peak: v * 0.4,
          length: 0.3,
        },
      ]
    case "miss":
      // A falling tone.
      return [
        {
          kind: "tone",
          wave: "triangle",
          at: 0,
          from: 440,
          to: 150,
          glide: 0.38,
          peak: v * 0.7,
          length: 0.42,
        },
      ]
    case "win":
      return WIN_RUN.map((f, i) => ({
        kind: "tone" as const,
        wave: "sine" as const,
        at: i * 0.065,
        from: f,
        to: f,
        glide: 0.01,
        peak: v * (0.55 + (0.3 * i) / (WIN_RUN.length - 1)),
        length: i === WIN_RUN.length - 1 ? 0.45 : 0.14,
      }))
  }
}
