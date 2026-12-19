// The hinter: the clock and the idleness of the hint (hint.ts says what a moment of a round is;
// this decides when one starts, keeps its time and ends it). It knows nothing of the DOM. The
// controller gives it a host: what the settings are, whether a round may run, and how to draw a
// moment of it.
//
// The count to a round starts at the visitor's last input and runs `hintWait`; after a round it
// runs `hintRest` from the moment the words are back, and no less than `hintWait` from the last
// input. A round in the middle of which an input comes is cut (`cut` in hint.ts): what is showing
// stays its time and leaves by the rise, and nothing new starts. A press on the pill is not an
// input of that kind: `stop` puts the pill's own words back at once, with no animation.
//
// It sleeps through the stretches where nothing moves (the wait, the gaps, the words standing)
// and draws every frame only while a twitch or a rise runs.

import { hintAt, plan, pulse, type Hint, type HintOptions, type HintParams } from "./hint.ts"
import type { StrainLimits } from "./strain.ts"

export interface HinterHost {
  /** The settings of the layout in front of us. */
  params(): HintParams
  /** The split's limits for the strain. Absent where there is no gum to twitch. */
  limits(): StrainLimits | undefined
  /** A round may run now: the pill is whole and at rest, motion is allowed, it can be seen. */
  ready(): boolean
  /** The reader's (or the lab's) switch lets the pill hint by itself. */
  enabled(): boolean
  /** The strain can happen here, so "hold me!" is true. */
  holdMe(): boolean
  /** Playback speed, for the lab's slow motion. */
  rate(): number
  /** Draws a moment of the round. */
  show(hint: Hint): void
  /** Puts the one pill back with its own words. */
  clear(): void
}

export interface Hinter {
  /** Starts the count to a round, if none is running. */
  arm(): void
  /** The visitor did something that is not a press on the pill: the count starts again, and a
   *  round that is running is cut. */
  input(): void
  /** Ends it, at once: nothing is drawn and no count is running. */
  stop(): void
  /** Runs one round now, from its first twitch. For the lab. */
  play(): void
  /** Holds one moment of a round. For the lab. */
  seek(time: number): void
  /** The time on the round's axis, in milliseconds, while a round runs or is held. */
  time(): number | undefined
  running(): boolean
}

interface Round {
  /** Milliseconds on the round's axis. A round starts at its first twitch, past the wait. */
  time: number
  /** The clock's reading at `time`. */
  last: number
  /** The time of the input that cut it. */
  cut?: number
  /** Started by the lab: input does not cut it. */
  forced: boolean
}

export function createHinter(host: HinterHost): Hinter {
  let timer: ReturnType<typeof setTimeout> | undefined
  let request = 0
  let round: Round | undefined
  /** The lab holds a moment: no round starts by itself. */
  let held: number | undefined
  let lastInput = performance.now()
  /** The next round does not start before this, by the clock. */
  let notBefore = 0

  const options = (cut?: number): HintOptions =>
    cut === undefined ? { holdMe: host.holdMe() } : { holdMe: host.holdMe(), cut }

  function cancel(): void {
    clearTimeout(timer)
    timer = undefined
    cancelAnimationFrame(request)
    request = 0
  }

  function stop(): void {
    cancel()
    round = undefined
    held = undefined
    host.clear()
  }

  const dueAt = (): number => Math.max(lastInput + host.params().hintWait, notBefore)

  function arm(): void {
    if (round || held !== undefined) return
    clearTimeout(timer)
    timer = setTimeout(fire, Math.max(0, dueAt() - performance.now()))
  }

  function fire(): void {
    timer = undefined
    const now = performance.now()
    // An input since the count was set moved the moment: the wait goes on.
    if (now < dueAt() - 1) return arm()
    if (!host.limits() || !host.ready() || !host.enabled()) {
      // Not now (motion is off, the tab is hidden): look again after another wait.
      lastInput = now
      return arm()
    }
    begin(false)
  }

  function begin(forced: boolean): void {
    cancel()
    held = undefined
    round = { time: host.params().hintWait, last: performance.now(), forced }
    tick(round.last)
  }

  function finish(): void {
    cancel()
    round = undefined
    host.clear()
    notBefore = performance.now() + Math.max(0, host.params().hintRest)
    arm()
  }

  function tick(now: number): void {
    cancel()
    if (!round) return
    const limits = host.limits()
    if (!limits || !host.ready() || (!round.forced && !host.enabled())) return stop()
    round.time += (now - round.last) * host.rate()
    round.last = now
    const params = host.params()
    const given = options(round.cut)
    if (round.time >= plan(limits, params, given).end) return finish()
    host.show(hintAt(round.time, limits, params, given))
    const wait = pulse(round.time, limits, params, given)
    if (wait === Infinity) return finish()
    if (wait <= 0) request = requestAnimationFrame(tick)
    else {
      // Whole milliseconds, and at least one: a clock that ticks in whole milliseconds must get
      // past the start of the next step, or this would wake at the same moment for ever.
      const sleep = Math.max(1, Math.ceil(wait / Math.max(0.01, host.rate())))
      timer = setTimeout(() => tick(performance.now()), sleep)
    }
  }

  return {
    arm,
    input() {
      lastInput = performance.now()
      if (!round || round.forced || round.cut !== undefined) return
      const now = performance.now()
      round.time += (now - round.last) * host.rate()
      round.last = now
      round.cut = round.time
      tick(now)
    },
    stop,
    play() {
      stop()
      if (host.limits() && host.ready()) begin(true)
    },
    seek(time) {
      stop()
      const limits = host.limits()
      if (!limits) return
      held = Math.max(0, time)
      host.show(hintAt(held, limits, host.params(), options()))
    },
    time: () => round?.time ?? held,
    running: () => round !== undefined,
  }
}
