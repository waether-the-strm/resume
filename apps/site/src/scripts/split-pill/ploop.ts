// The ploop: the sound of gel tearing, made in the browser, with no file to load. Three parts,
// each a setting of its own:
//   the tear    a few milliseconds of filtered noise: the wet "p" as the thread lets go;
//   the body    a sine whose pitch falls fast: the "loo", the mass dropping back;
//   the bubble  a second, shorter sine whose pitch rises: the "p" that closes it, a drop landing.
//
// Whether sound is on is the reader's preference (lib/prefs.ts); the caller checks it. A browser
// plays nothing before a gesture, so the caller creates the context inside the click.

import type { SplitParams } from "./params.ts"

export type PloopParams = Pick<
  SplitParams,
  | "volume"
  | "toneFrom"
  | "toneTo"
  | "toneSweep"
  | "toneDecay"
  | "tear"
  | "tearHz"
  | "tearDecay"
  | "bubble"
  | "bubbleDelay"
  | "bubbleHz"
>

/** Gain floor. An exponential ramp cannot target zero. */
const FLOOR = 0.0001
/** From the floor to the peak, in seconds: short enough to pop, long enough not to click. */
const ATTACK_S = 0.004
/** The bubble's pitch rises to this multiple of where it starts. */
const BUBBLE_RISE = 1.7
/** The bubble lasts this long, in seconds. */
const BUBBLE_S = 0.07
/** Sources stop this long after their gain is back at the floor. */
const TAIL_S = 0.03

const ms = (value: number): number => Math.max(0.001, value / 1000)

function envelope(gain: GainNode, at: number, peak: number, length: number): void {
  gain.gain.setValueAtTime(FLOOR, at)
  gain.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak), at + ATTACK_S)
  gain.gain.exponentialRampToValueAtTime(FLOOR, at + ATTACK_S + length)
}

/** The envelope turned round: a swell that grows to the peak and is cut off. */
function swell(gain: GainNode, at: number, peak: number, length: number): void {
  gain.gain.setValueAtTime(FLOOR, at)
  gain.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak), at + length)
  gain.gain.exponentialRampToValueAtTime(FLOOR, at + length + ATTACK_S)
}

function sweep(
  context: AudioContext,
  at: number,
  from: number,
  to: number,
  time: number,
  peak: number,
  length: number,
  reversed = false
): void {
  const tone = context.createOscillator()
  const gain = context.createGain()
  tone.type = "sine"
  tone.frequency.setValueAtTime(from, at)
  tone.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + time)
  if (reversed) swell(gain, at, peak, length)
  else envelope(gain, at, peak, length)
  tone.connect(gain).connect(context.destination)
  tone.start(at)
  tone.stop(at + ATTACK_S + length + TAIL_S)
}

function tear(context: AudioContext, at: number, hz: number, peak: number, length: number): void {
  const samples = Math.ceil(context.sampleRate * (ATTACK_S + length + TAIL_S))
  const buffer = context.createBuffer(1, samples, context.sampleRate)
  const data = buffer.getChannelData(0)
  for (let index = 0; index < samples; index++) data[index] = Math.random() * 2 - 1
  const noise = context.createBufferSource()
  const band = context.createBiquadFilter()
  const gain = context.createGain()
  noise.buffer = buffer
  band.type = "bandpass"
  band.frequency.value = hz
  band.Q.value = 0.9
  envelope(gain, at, peak, length)
  noise.connect(band).connect(gain).connect(context.destination)
  noise.start(at)
}

/** Plays the ploop `delay` seconds from now. */
export function ploop(context: AudioContext, params: PloopParams, delay = 0): void {
  if (params.volume <= 0) return
  const at = context.currentTime + Math.max(0, delay)
  if (params.tear > 0) {
    tear(context, at, params.tearHz, params.volume * params.tear, ms(params.tearDecay))
  }
  sweep(
    context,
    at,
    params.toneFrom,
    params.toneTo,
    ms(params.toneSweep),
    params.volume,
    ms(params.toneDecay)
  )
  if (params.bubble > 0) {
    sweep(
      context,
      at + ms(params.bubbleDelay),
      params.bubbleHz,
      params.bubbleHz * BUBBLE_RISE,
      BUBBLE_S * 0.7,
      params.volume * params.bubble,
      BUBBLE_S
    )
  }
}

/**
 * The ploop turned round, for the merge: in the order the parts would arrive if the sound were
 * played backwards, with each sweep reversed and each envelope swelling instead of fading.
 *   the bubble  first, falling from its top back to where it started;
 *   the body    next, its pitch rising from where the ploop landed to where it began;
 *   the tear    last and short, the p that closes it (kept: it is what makes it read as a seal).
 * `params.volume` is the loudness to play at; the caller scales it by `mergeVolume`.
 */
/** Seconds from the start of `unploop` to its tear: the moment that should meet the join. */
export function unploopLead(params: PloopParams): number {
  return (params.bubble > 0 ? ms(params.bubbleDelay) : 0) + ms(params.toneDecay)
}

export function unploop(context: AudioContext, params: PloopParams, delay = 0): void {
  if (params.volume <= 0) return
  const at = context.currentTime + Math.max(0, delay)
  const lead = params.bubble > 0 ? ms(params.bubbleDelay) : 0
  if (params.bubble > 0) {
    sweep(
      context,
      at,
      params.bubbleHz * BUBBLE_RISE,
      params.bubbleHz,
      BUBBLE_S * 0.7,
      params.volume * params.bubble,
      BUBBLE_S,
      true
    )
  }
  sweep(
    context,
    at + lead,
    params.toneTo,
    params.toneFrom,
    ms(params.toneSweep),
    params.volume,
    ms(params.toneDecay),
    true
  )
  if (params.tear > 0) {
    tear(
      context,
      at + lead + ms(params.toneDecay),
      params.tearHz,
      params.volume * params.tear,
      ms(params.tearDecay)
    )
  }
}
