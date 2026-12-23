// The game's sounds as plans (#317, round 2): what each moment plays, as a list of voices with
// pitches, times and loudness. Pure, so the choices are tested here; `sound.ts` plays a plan
// with WebAudio, the way the ploop is played (split-pill/ploop.ts): no file to load.
//
// Short and quiet: sines and triangles, nothing square, every voice under `volume`. Round 3
// (the gems): the stones sound hard and a little like glass when struck and broken.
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
    case "hit": {
      // A stone struck and holding: a hard, dry tick, the knock of its body, and a short glassy
      // ring of two partials that do not quite agree (glass rings inharmonic).
      const f = 1567.98
      return [
        { kind: "noise", at: 0, from: 5200, to: 3800, q: 4, peak: v * 0.55, length: 0.03 },
        {
          kind: "tone",
          wave: "triangle",
          at: 0,
          from: 340,
          to: 230,
          glide: 0.03,
          peak: v * 0.45,
          length: 0.05,
        },
        {
          kind: "tone",
          wave: "sine",
          at: 0.004,
          from: f,
          to: f,
          glide: 0.01,
          peak: v * 0.22,
          length: 0.16,
        },
        {
          kind: "tone",
          wave: "sine",
          at: 0.004,
          from: f * 2.76,
          to: f * 2.76,
          glide: 0.01,
          peak: v * 0.12,
          length: 0.09,
        },
      ]
    }
    case "break": {
      const f = popPitch(cue.combo)
      return [
        // A stone breaks: its note rings out like glass (the fundamental climbs with a combo),
        // over a hard crunch, a low knock and a few shards that tinkle after it.
        {
          kind: "tone",
          wave: "sine",
          at: 0.003,
          from: f * 1.02,
          to: f,
          glide: 0.01,
          peak: v * 0.5,
          length: 0.32,
        },
        {
          kind: "tone",
          wave: "sine",
          at: 0.003,
          from: f * 2.76,
          to: f * 2.76,
          glide: 0.01,
          peak: v * 0.22,
          length: 0.2,
        },
        {
          kind: "tone",
          wave: "sine",
          at: 0.003,
          from: f * 5.4,
          to: f * 5.4,
          glide: 0.01,
          peak: v * 0.1,
          length: 0.1,
        },
        { kind: "noise", at: 0, from: 4400, to: 1600, q: 1.1, peak: v * 0.7, length: 0.07 },
        {
          kind: "tone",
          wave: "triangle",
          at: 0,
          from: 260,
          to: 150,
          glide: 0.05,
          peak: v * 0.55,
          length: 0.07,
        },
        { kind: "noise", at: 0.035, from: 7000, to: 6000, q: 8, peak: v * 0.25, length: 0.025 },
        { kind: "noise", at: 0.07, from: 8200, to: 7400, q: 8, peak: v * 0.18, length: 0.02 },
        { kind: "noise", at: 0.11, from: 6400, to: 6000, q: 8, peak: v * 0.12, length: 0.02 },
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
