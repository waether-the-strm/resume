// The creak: the sound of stretched rubber while the pill is held, made in the browser, with
// no file to load. Rubber creaks by stick and slip, so the sound is a rough, low pulse train, a
// few tens of a hertz and uneven, rung through three resonances (a few hundred hertz to about a
// kilohertz) that rise as the gum tightens. It is as loud as the gum is moving: it creaks while
// the gum creeps and slips, and goes quiet where it holds. At each jerk a short squeak is added.
//
// What a moment of the strain asks of the sound (`creakMoment`) is a pure function of the
// tension and the speed, so it is tested without audio. `startCreak` is the part that plays.
//
// Whether sound is on is the reader's preference (lib/prefs.ts); the caller checks it, and
// creates the context inside the press, because a browser plays nothing before a gesture.

import type { SplitParams } from "./params.ts"

export type CreakParams = Pick<SplitParams, "creakVolume" | "creakPitch" | "creakRough">

/** The playhead's speed at which the creak is at full loudness, in seconds of the split a second. */
const FULL_SPEED = 0.5
/** The resonances, as multiples of the pitch, and the share of the loudness each carries. */
const BANDS = [
  { ratio: 1, gain: 1, q: 7 },
  { ratio: 1.9, gain: 0.7, q: 9 },
  { ratio: 3.1, gain: 0.35, q: 10 },
] as const
/** The resonances rise by this share of the pitch from slack to tight. */
const RISE = 1.2
/** The pulse train runs from this rate (slack) ... */
const PULSE_SLACK_HZ = 26
/** ... to this one (tight). */
const PULSE_TIGHT_HZ = 62
/** The highest a resonance goes, in hertz. */
const CEILING_HZ = 4200
/** The creak fades out in this long, in seconds, when the press ends. */
export const FADE_S = 0.025
/** Gain changes take this long, in seconds, so a moving gum does not click. */
const SMOOTH_S = 0.012
/** A squeak at a jerk lasts this long, in seconds. */
const SQUEAK_S = 0.05

export interface CreakMoment {
  /** The master gain. 0 when the gum is still or the volume is 0. */
  gain: number
  /** The rate of the pulse train, in hertz. */
  pulseHz: number
  /** How much noise is in it, 0 to 1: the roughness. */
  noise: number
  /** How far the pulse rate wanders, as a share of the rate. */
  wander: number
  bands: { hz: number; q: number; gain: number }[]
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** What the creak should be at a moment: from how tight the gum is and how fast it moves. */
export function creakMoment(tension: number, speed: number, params: CreakParams): CreakMoment {
  const tight = clamp(tension, 0, 1)
  const moving = clamp(Math.abs(speed) / FULL_SPEED, 0, 1)
  const rough = clamp(params.creakRough, 0, 1)
  return {
    gain: Math.max(0, params.creakVolume) * Math.pow(moving, 0.7),
    pulseHz: PULSE_SLACK_HZ + (PULSE_TIGHT_HZ - PULSE_SLACK_HZ) * tight,
    noise: 0.15 + 0.6 * rough,
    wander: 0.1 + 0.5 * rough,
    bands: BANDS.map((band) => ({
      hz: Math.min(CEILING_HZ, params.creakPitch * band.ratio * (1 + RISE * tight)),
      q: band.q,
      gain: band.gain,
    })),
  }
}

/** A running creak: told how the gum is, until it is stopped. */
export interface Creak {
  /** The gum is this tight and moving this fast now. */
  update(tension: number, speed: number, params: CreakParams): void
  /** A jerk: a short squeak, as deep as the slip. */
  squeak(depth: number, tension: number, params: CreakParams): void
  /** Fades out within `FADE_S` and lets go of everything. */
  stop(): void
}

const noises = new WeakMap<AudioContext, AudioBuffer>()

/** A second of white noise, looped as the roughness. Made once per context. */
function noiseBuffer(context: AudioContext): AudioBuffer {
  const made = noises.get(context)
  if (made) return made
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1
  noises.set(context, buffer)
  return buffer
}

/** Starts the creak, silent until `update` says the gum moves. */
export function startCreak(context: AudioContext): Creak {
  const master = context.createGain()
  master.gain.value = 0
  master.connect(context.destination)

  const pulse = context.createOscillator()
  pulse.type = "sawtooth"
  const pulseGain = context.createGain()
  const noise = context.createBufferSource()
  noise.buffer = noiseBuffer(context)
  noise.loop = true
  const noiseGain = context.createGain()
  const bus = context.createGain()
  pulse.connect(pulseGain).connect(bus)
  noise.connect(noiseGain).connect(bus)

  const filters = BANDS.map((band) => {
    const filter = context.createBiquadFilter()
    filter.type = "bandpass"
    filter.Q.value = band.q
    const gain = context.createGain()
    bus.connect(filter)
    filter.connect(gain).connect(master)
    return { filter, gain }
  })
  pulse.start()
  noise.start()

  let jitterIndex = 0
  let stopped = false

  return {
    update(tension, speed, now) {
      if (stopped) return
      const moment = creakMoment(tension, speed, now)
      const at = context.currentTime
      // The pulse train is never quite even: each update leans it a different way.
      jitterIndex++
      const lean = Math.sin(jitterIndex * 12.9898) * 43758.5453
      const wander = 1 + moment.wander * 0.5 * ((lean - Math.floor(lean)) * 2 - 1)
      pulse.frequency.setTargetAtTime(moment.pulseHz * wander, at, SMOOTH_S)
      pulseGain.gain.setTargetAtTime(1 - moment.noise * 0.6, at, SMOOTH_S)
      noiseGain.gain.setTargetAtTime(moment.noise, at, SMOOTH_S)
      moment.bands.forEach((band, index) => {
        const each = filters[index]
        if (!each) return
        each.filter.frequency.setTargetAtTime(band.hz, at, SMOOTH_S)
        each.gain.gain.setTargetAtTime(band.gain, at, SMOOTH_S)
      })
      master.gain.setTargetAtTime(moment.gain, at, SMOOTH_S)
    },
    squeak(depth, tension, now) {
      if (stopped || now.creakVolume <= 0) return
      const at = context.currentTime
      const tone = context.createOscillator()
      const gain = context.createGain()
      const hz = Math.min(CEILING_HZ, now.creakPitch * 2.4 * (1 + RISE * clamp(tension, 0, 1)))
      tone.type = "triangle"
      tone.frequency.setValueAtTime(hz * 0.8, at)
      tone.frequency.exponentialRampToValueAtTime(hz * 1.15, at + SQUEAK_S)
      const peak = Math.max(0.0001, now.creakVolume * 0.6 * (0.4 + clamp(depth, 0, 1)))
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(peak, at + 0.008)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + SQUEAK_S)
      tone.connect(gain).connect(context.destination)
      tone.start(at)
      tone.stop(at + SQUEAK_S + 0.02)
    },
    stop() {
      if (stopped) return
      stopped = true
      const at = context.currentTime
      master.gain.cancelScheduledValues(at)
      master.gain.setTargetAtTime(0, at, FADE_S / 4)
      pulse.stop(at + FADE_S)
      noise.stop(at + FADE_S)
      window.setTimeout(() => master.disconnect(), FADE_S * 1000 + 40)
    },
  }
}
