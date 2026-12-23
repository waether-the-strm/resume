// Plays the game's sound plans (sound-plan.ts) with WebAudio, the way the ploop is played.
// Whether sound is on is the reader's preference (lib/prefs.ts); the caller asks it before each
// cue. A browser plays nothing before a gesture, so the context is made inside the press.

import { plan, type Cue, type Noise, type Tone } from "./sound-plan.ts"

/** Gain floor: an exponential ramp cannot reach zero. */
const FLOOR = 0.0001
const ATTACK_S = 0.004
const TAIL_S = 0.03

export interface GameSound {
  play(cue: Cue): void
  /** Makes or wakes the context; call inside a gesture. */
  wake(): void
  /** Lets the context go: on leaving the game. */
  close(): void
}

export function gameSound(options: {
  context?: AudioContext | undefined
  enabled: () => boolean
  volume: number
}): GameSound {
  let context = options.context
  let noise: AudioBuffer | undefined

  function wake(): void {
    if (!options.enabled()) return
    try {
      context ??= new AudioContext()
      if (context.state !== "running") void context.resume()
    } catch {
      // No audio here: the game plays in silence.
    }
  }

  function envelope(gain: GainNode, at: number, peak: number, length: number): void {
    gain.gain.setValueAtTime(FLOOR, at)
    gain.gain.exponentialRampToValueAtTime(Math.max(FLOOR, peak), at + ATTACK_S)
    gain.gain.exponentialRampToValueAtTime(FLOOR, at + ATTACK_S + length)
  }

  function tone(c: AudioContext, start: number, v: Tone): void {
    const at = start + v.at
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = v.wave
    osc.frequency.setValueAtTime(v.from, at)
    if (v.to !== v.from) osc.frequency.exponentialRampToValueAtTime(Math.max(1, v.to), at + v.glide)
    envelope(gain, at, v.peak, v.length)
    osc.connect(gain).connect(c.destination)
    osc.start(at)
    osc.stop(at + ATTACK_S + Math.max(v.length, v.glide) + TAIL_S)
  }

  function hiss(c: AudioContext, start: number, v: Noise): void {
    const at = start + v.at
    if (!noise) {
      noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    const src = c.createBufferSource()
    const band = c.createBiquadFilter()
    const gain = c.createGain()
    src.buffer = noise
    src.loop = true
    band.type = "bandpass"
    band.Q.value = v.q
    band.frequency.setValueAtTime(v.from, at)
    band.frequency.exponentialRampToValueAtTime(Math.max(1, v.to), at + v.length)
    envelope(gain, at, v.peak, v.length)
    src.connect(band).connect(gain).connect(c.destination)
    src.start(at, Math.random() * 0.5)
    src.stop(at + ATTACK_S + v.length + TAIL_S)
  }

  return {
    wake,
    close() {
      void context?.close().catch(() => undefined)
      context = undefined
    },
    play(cue) {
      if (!options.enabled() || !context || context.state === "closed") return
      const start = context.currentTime
      for (const v of plan(cue, options.volume)) {
        if (v.kind === "tone") tone(context, start, v)
        else hiss(context, start, v)
      }
    },
  }
}
