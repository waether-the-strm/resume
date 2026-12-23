// The hinter: the clock of the hint (hint.ts says what a moment of a round is; this decides when
// one starts, keeps its time and ends it). It knows nothing of the DOM. The controller gives it a
// host: what the settings are, whether a round may run, and how to draw a moment of it.
//
// The count to a round starts when the pill is there, whole (the page is rendered, or the pair has
// merged back), and runs `hintWait`; after a round it runs `hintRest` from the moment the words
// are back. What the visitor does elsewhere on the page changes nothing (Jan, 19 Dec 2026: the
// hint matters, so everyone gets it, whatever they are doing). Only a press on the pill ends a
// round: `stop` puts the pill's own words back at once, with no animation, and the count starts
// again when the controller arms it.
//
// It sleeps through the stretches where nothing moves (the wait, the gaps, the words standing)
// and draws every frame only while a twitch, a rise or a spring runs.

import {
  hintAt,
  plan,
  pulse,
  type Hint,
  type HintParams,
  type HintSize,
  type PlanOptions,
} from "./hint.ts"

export interface HinterHost {
  /** The settings of the layout in front of us. */
  params(): HintParams
  /** The pill's size at rest and with each set of words in it. Absent where there is no gum to
   *  draw it with. */
  size(): HintSize | undefined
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
  /** Starts the count to a round, if neither a count nor a round is running. */
  arm(): void
  /** Ends it, at once: nothing is drawn and no count is running. */
  stop(): void
  /** Runs one round now, from its first twitch. For the lab. */
  play(): void
  /** Holds one moment of a round. For the lab. */
  seek(time: number): void
  /** The time on the round's axis, in milliseconds, while a round runs or is held. */
  time(): number | undefined
  running(): boolean
  /** How many rounds have begun, from 1: the round a moment on screen is in. */
  rounds(): number
}

interface Round {
  /** Milliseconds on the round's axis. A round starts at its first twitch, past the wait. */
  time: number
  /** The clock's reading at `time`. */
  last: number
  /** Started by the lab: it runs with the hint switched off too. */
  forced: boolean
}

export function createHinter(host: HinterHost): Hinter {
  let timer: ReturnType<typeof setTimeout> | undefined
  let request = 0
  let round: Round | undefined
  /** The lab holds a moment: no round starts by itself. */
  let held: number | undefined
  let rounds = 0

  const planOf = (): PlanOptions => ({ holdMe: host.holdMe() })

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

  /** Counts `wait` milliseconds to the next round. */
  function count(wait: number): void {
    clearTimeout(timer)
    timer = setTimeout(fire, Math.max(0, wait))
  }

  function arm(): void {
    // A count that is running goes on: arming again does not push the round away.
    if (round || held !== undefined || timer !== undefined) return
    count(host.params().hintWait)
  }

  function fire(): void {
    timer = undefined
    // Not now (motion is off, the hint is switched off): look again after another wait.
    if (!host.size() || !host.ready() || !host.enabled()) return count(host.params().hintWait)
    begin(false)
  }

  function begin(forced: boolean): void {
    cancel()
    held = undefined
    rounds += 1
    round = { time: host.params().hintWait, last: performance.now(), forced }
    tick(round.last)
  }

  function finish(): void {
    cancel()
    round = undefined
    host.clear()
    count(host.params().hintRest)
  }

  function tick(now: number): void {
    cancel()
    if (!round) return
    const size = host.size()
    if (!size || !host.ready() || (!round.forced && !host.enabled())) return stop()
    round.time += (now - round.last) * host.rate()
    round.last = now
    const params = host.params()
    const given = planOf()
    if (round.time >= plan(params, given).end) return finish()
    host.show(hintAt(round.time, params, { ...given, size }))
    const wait = pulse(round.time, params, given)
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
    stop,
    play() {
      stop()
      if (host.size() && host.ready()) begin(true)
    },
    seek(time) {
      stop()
      const size = host.size()
      if (!size) return
      held = Math.max(0, time)
      host.show(hintAt(held, host.params(), { ...planOf(), size }))
    },
    time: () => round?.time ?? held,
    running: () => round !== undefined,
    rounds: () => rounds,
  }
}
