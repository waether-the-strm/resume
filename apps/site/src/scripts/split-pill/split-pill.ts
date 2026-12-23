// The pill that splits: one filled pill that, when pressed, stretches like gum and tears into
// two, the filled one and a quiet one beside it.
//
// The page is complete without this. The server renders the one pill as a plain link, with the
// two it becomes hidden beside it:
//
//   <span class="ui-split" data-split>
//     <a class="ui-pill ui-split__whole" href="/cv/">Read the CV</a>
//     <span class="ui-split__parts" hidden>
//       <a class="ui-pill" href="…">Boring, gimme some fun!</a>
//       <a class="ui-pill is-quiet" href="/cv/">noo, I really want to see your CV!</a>
//     </span>
//   </span>
//
// For assistive technology the pill stays that link (ADR 0018): Enter follows it, and so does a
// click with no preceding pointer event. Every pointer press splits, however short, and so does
// Space: a tap on a touchpad can be as short as a reader's synthesized press, and the split must
// not be lost to it (ADR 0018, amended 19 Dec 2026). The
// buttons at both ends are real elements, styled by strm-ui; the gum between them is one SVG
// that exists only while it moves. Where it starts and where it lands is measured from those
// elements, so the copy, the language, the font and the tokens can change without touching
// this file. The motion itself
// is worked out ahead of time (sim.ts) and drawn frame by frame (shape.ts).
//
// While a mouse, a pen or a finger is held on the pill it strains (strain.ts, creak.ts): the same
// gum, shown at a playhead that is a function of the time held, as if it were about to tear and
// does not. Letting go on the pill tears it from where the gum had got to; letting go anywhere
// else eases it back to the one pill and nothing happens. The keyboard and reduced motion do not
// strain.
//
// While it is whole the pill hints by itself, whatever the visitor does elsewhere (hint.ts,
// hinter.ts, #394, #399): a rubber wobble, then "pssst…" and "hold me!" in place of its words,
// the pill stretching or shrinking to fit them, round and round. It lives beside the state, not in
// it: the
// root says `data-hint` ("twitch", "pssst", "hold", "back") while a round shows something, and
// `data-state` stays "whole", so a press at any moment of the hint is a press at rest: the hint
// stops at once, the pill's own words are back, and only then is anything measured.
//
// With motion off the pair simply takes the pill's place. Where the pair stands in a column (a
// narrow screen, or `is-column`), the pill splits along the vertical axis, from the middle of
// the pair or, with `columnHang`, hanging from the top: then the pill rests where the upper pill
// does (`is-hanging`, strm-ui), and the lower half drops away from it. When it is neither
// one row nor one column, say a row that wrapped, there is no gum: the pair takes the pill's
// place.

import type { UsageReport } from "../../lib/usage.ts"
import { startCreak, type Creak } from "./creak.ts"
import { RISE_PX, type Hint, type HintSize, type Twitch } from "./hint.ts"
import { createHinter } from "./hinter.ts"
import { COLUMN, type SplitParams } from "./params.ts"
import { ploop, unploop, unploopLead } from "./ploop.ts"
import {
  furthest,
  navTo,
  pointerOf,
  pressMemory,
  type HintOnScreen,
  type HintSeen,
  type Pointer,
} from "./report.ts"
import { pillPath } from "./rubber.ts"
import { bodyPath, joinedPath } from "./shape.ts"
import { frameAt, simulate, type Frame, type Geometry, type Timeline } from "./sim.ts"
import { jerks, labelAt, strainAt, strainLimits } from "./strain.ts"

export type SplitState = "whole" | "straining" | "splitting" | "split" | "merging"

export interface SplitPillOptions {
  /** The row's settings. */
  params: SplitParams
  /** The column's settings. The shipped column record when absent. */
  column?: SplitParams
  /** False: nothing moves, the pair takes the pill's place. */
  motion: () => boolean
  /** The reader's sound preference. */
  sound: () => boolean
  /** Playback speed, for the lab's slow motion. 1 when absent. */
  rate?: () => number
  /** Called when the state or the moment shown changes. */
  onChange?: () => void
  /** False: a press does not tear the pill. For the lab's switches; read at each press. */
  splits?: () => boolean
  /** False: a held press does not strain. For the lab's switches; read at each press. */
  strains?: () => boolean
  /** False: the pill does not hint by itself. For the lab's switches; read while it waits. */
  hints?: () => boolean
  /** Told what happened to the pill, for the site's own measuring (ADR 0022). Absent: nothing
   *  is measured, as in the labs. The pill never posts by itself. */
  report?: UsageReport
}

export interface SplitPill {
  state(): SplitState
  /** The moment shown, in seconds from the click. */
  time(): number
  /** The motion as worked out for the current size and settings. Absent when there is no gum. */
  timeline(): Timeline | undefined
  split(): void
  merge(): void
  /** Back to the one pill, at once. */
  reset(): void
  /** Holds one moment of the motion. For the lab. */
  seek(time: number): void
  /** Takes new settings for both layouts and measures again. */
  configure(params: SplitParams, column?: SplitParams): void
  /** Plays the ploop now. For the lab. */
  pop(): void
  /** Plays the merge's sound now. For the lab. */
  unpop(): void
  /** Holds the strain without a mouse: true starts it, false lets go off the pill. Returns
   *  whether it is held. For the lab. */
  hold(on: boolean): boolean
  /** The strain is held without a mouse. */
  holding(): boolean
  /** The milliseconds the strain has lasted, while it is on. */
  held(): number | undefined
  /** Shows the strain as it is after `held` milliseconds, frozen; with `after`, the split that
   *  many milliseconds after letting go on the pill at that moment. Exact: a pure function. For
   *  the lab and for stills. */
  strain(held: number, after?: number): void
  /** Runs one round of the hint now, without its wait. For the lab. */
  hintPlay(): void
  /** Holds one moment of the hint's round, in milliseconds from the start of its count. For
   *  the lab and for stills. */
  hintSeek(time: number): void
  /** The moment of the round that runs or is held, in milliseconds. */
  hintTime(): number | undefined
  /** The round says "hold me!": the strain can happen here. For the lab. */
  hintSaysHold(): boolean
}

const SVG = "http://www.w3.org/2000/svg"
/** A frame never advances by more than this, in seconds: a tab that slept does not jump. */
const LONGEST_FRAME_S = 0.05
/** Two boxes are on one row when their tops are this close, in pixels. */
const SAME_ROW_PX = 1
/** Two boxes are in one column when their centres are this close, in pixels: more than a
 *  hovered pill's nudge sideways, so a measure taken under the pointer still finds it. */
const SAME_COLUMN_PX = 4
/** The words of a body are squashed and stretched with it, but no further than this. */
const SQUASH = [0.75, 1.25] as const
/** A strand's pop is the ploop this many times higher. */
const STRAND_PITCH = 1.8

/** Input that shows the reader is still there: it starts the idle count again. */
const ACTIVITY = [
  "pointerdown",
  "pointermove",
  "keydown",
  "focusin",
  "wheel",
  "touchstart",
  "touchmove",
  "scroll",
  "visibilitychange",
]

const live = (state: SplitState): boolean =>
  state === "straining" || state === "splitting" || state === "merging"

/** The presses that can strain: a mouse, a pen and a finger. A finger's long press would open the
 *  system's menu on a link; the pill keeps it for the strain (`contextmenu` below, and
 *  `-webkit-touch-callout` in strm-ui's `split.css`). Jan, 19 Dec 2026: the pill is a control of
 *  the page, not a link to carry away. */
const STRAINING_POINTERS = ["mouse", "pen", "touch"]
/** The pointer is still on the pill within this many pixels of its box when it was pressed. */
const ON_PILL_PX = 2

/** Takes over the split under `root`. Undefined when its markup is not all there. */
export function splitPill(root: HTMLElement, options: SplitPillOptions): SplitPill | undefined {
  const whole = root.querySelector<HTMLElement>(".ui-split__whole")
  const parts = root.querySelector<HTMLElement>(".ui-split__parts")
  const [left, right] = parts?.querySelectorAll<HTMLElement>(".ui-pill") ?? []
  if (!whole || !parts || !left || !right) return undefined
  return enhance({ root, whole, parts, left, right }, options)
}

interface Elements {
  root: HTMLElement
  /** The one pill. */
  whole: HTMLElement
  /** The box of the two pills, and the two. */
  parts: HTMLElement
  left: HTMLElement
  right: HTMLElement
}

function enhance(
  { root, whole, parts, left, right }: Elements,
  options: SplitPillOptions
): SplitPill {
  const labels = [whole, left, right]
  const label = whole.querySelector<HTMLElement>(".ui-split__label")

  let params = options.params
  /** The column's own record. A column plays this, never a mix with the row. */
  let columnParams = options.column ?? COLUMN
  /** The settings the layout in front of us plays. */
  let laid = params
  /** A pointer is down on the pill, or its click has not been handled yet. */
  let fromPointer = false
  /** The open came from a real pointer press. Enter and Space clear it, so a keyboard reader
   *  keeps focus. Kept after the click so a phone tap still drops focus at `ready` (#329). */
  let openedByPointer = false
  let state: SplitState = "whole"
  let timeline: Timeline | undefined
  let geometry: Geometry | undefined
  let clock = 0
  let direction: 1 | -1 = 1
  let request = 0
  let previous = 0
  let stale = false
  let audio: AudioContext | undefined
  let idle: ReturnType<typeof setTimeout> | undefined
  /** The merge's sound has been played on this way back. */
  let sealed = false
  /** A press that can strain is on, from its pointerdown to its pointerup. */
  let pressing = false
  let pressBox: DOMRect | undefined
  let pressTimer: ReturnType<typeof setTimeout> | undefined
  /** The click that ends a press that let go off the pill is not a split and not a link. */
  let swallow = false
  /** Milliseconds the strain has lasted. */
  let heldMs = 0
  /** The strain is kept by the lab, not by a mouse. */
  let manual = false
  /** The way back runs at the strain's return rate, not the merge's. */
  let easing = false
  let creak: Creak | undefined
  /** The split being drawn began as a strain: its label stays until the pull (`labelAt`), and
   *  `heldMs` goes on counting through the tear. */
  let strained = false
  /** Something of the hint is drawn: a twitch, or the words. */
  let hinting = false
  /** The pill's box at rest, in pixels, as read where it is laid out, and its middle in the
   *  root's own coordinates (where the gum is centred). */
  let pillBox = { width: 0, height: 0, x: 0, y: 0 }
  /** The pill's size with each set of the hint's words in it: measured with the words. */
  let hintSize: Pick<HintSize, "pssst" | "hold"> | undefined

  // What is told to `report` (ADR 0022). Only observed: nothing here changes what the pill does.
  const report = options.report
  let presses = 0
  let splits = 0
  let choices = 0
  /** The furthest moment the hint has reached in this visit. */
  let seen: HintSeen = "none"
  /** The pointer of the last press on the pill, for its strain. */
  let pressPointer: string | undefined
  /** When the last press began, for how long it was held. */
  let pressedAt: number | undefined
  /** The pair's pills: the type of the press that a click came from. */
  const pairPress = pressMemory()
  /** An Enter is on its way to the click it makes: that click is not a second press. */
  let keyed = false
  /** What opened the pair that is on its way, and what closes the one that stands. */
  let openVia: "press" | "strain" | "key" | "other" = "other"
  let closeVia: "idle" | "escape" | undefined
  /** When the pair landed, while it stands or merges. */
  let landedAt: number | undefined
  /** When the last press on the whole pill was, until an opening takes it. */
  let lastPressAt: number | undefined
  /** When the press that opened the pair was, from the opening until it is one pill again. */
  let openPressAt: number | undefined
  /** The choices already told in this opening: pressing the same one again is not another. */
  const chosen = new Set<string>()

  /** How long the pair has stood, in whole milliseconds; 0 before it has landed. */
  const standing = (): number => Math.round(performance.now() - (landedAt ?? performance.now()))

  /** An opening begins as the gum starts to tear, and ends as it starts to close. */
  function opening(next: SplitState): void {
    if (next === "splitting" || next === "split") {
      openPressAt ??= lastPressAt
      lastPressAt = undefined
    } else if (next !== "straining") {
      lastPressAt = openPressAt = undefined
      chosen.clear()
    }
  }

  function tellPress(pointer: Pointer, moment = root.dataset.hint): void {
    lastPressAt = performance.now()
    presses += 1
    // `data-hint` is only ever one of the list's words: the hint writes it (`showHint`).
    report?.("pill_press", { pointer, hint: (moment as HintOnScreen) ?? "none", seen, n: presses })
  }

  function tellStrain(end: "tear" | "back" | "escape"): void {
    // Only a press strains (`STRAINING_POINTERS`). The lab's hold has no press, and the lab is
    // not measured.
    // The whole press, from the pointerdown to now, not the strain's own clock (which starts
    // after `strainDelay`).
    report?.("pill_strain", {
      heldMs: Math.round(performance.now() - (pressedAt ?? performance.now())),
      end,
      pointer: pressPointer as "mouse" | "pen" | "touch",
    })
  }

  // The gum: one group at the centre of the one pill, and a path for each thing it can be.
  const svg = document.createElementNS(SVG, "svg")
  svg.classList.add("ui-split__gum")
  svg.setAttribute("aria-hidden", "true")
  const group = document.createElementNS(SVG, "g")
  const path = (name: string): SVGPathElement => {
    const element = document.createElementNS(SVG, "path")
    element.classList.add(name)
    group.append(element)
    return element
  }
  const joinedShape = path("ui-split__fill")
  const leftShape = path("ui-split__fill")
  const lineShape = path("ui-split__line")
  const groundShape = path("ui-split__ground")
  const drainShape = path("ui-split__fill")
  svg.append(group)
  root.prepend(svg)

  /** The pair takes presses once it stands, which is before the motion has died away. */
  const pressable = (): boolean =>
    state === "split" ||
    (state === "splitting" && !!timeline && clock >= timeline.ready * timeline.dt)

  /**
   * A tap on a phone leaves `:focus-visible` on the pair, and that focus holds the idle merge
   * off (`arm`). A wide screen and a keyboard open keep the focus, so it still follows.
   */
  function releasesFocus(): boolean {
    return openedByPointer && window.matchMedia("(max-width: 760px), (pointer: coarse)").matches
  }

  function blurIfInside(): void {
    const active = document.activeElement
    if (active instanceof HTMLElement && root.contains(active)) active.blur()
  }

  /** Starts the count to the merge by itself, if it is not running. It runs only while the pair
   *  stands at rest: the wait begins when the open has landed. */
  function arm(): void {
    if (idle !== undefined || laid.mergeAfter <= 0) return
    idle = setTimeout(() => {
      idle = undefined
      // A pair a keyboard reader is on does not vanish from under them: it waits while they
      // are there.
      if (parts.querySelector(":focus-visible")) return arm()
      // Nor while a mouse rests on it, still, deciding; nor on a page nobody sees. A finger's
      // hover sticks after a tap, so only a screen that hovers counts it.
      if (window.matchMedia("(hover: hover)").matches && parts.querySelector(":hover")) return arm()
      if (document.visibilityState === "hidden") return arm()
      // A frame held by the lab's scrubber is not at rest, so it is not merged.
      if (state === "split") {
        closeVia = "idle"
        merge()
      }
    }, laid.mergeAfter)
  }

  function disarm(): void {
    clearTimeout(idle)
    idle = undefined
  }

  /** Opens or closes the pair to presses and to focus, for the state and the moment shown. */
  function updatePressable(): void {
    const open = pressable()
    if (state === "split") arm()
    else disarm()
    const opening = open && parts.inert
    // Closing the pair while focus is in it would drop focus to the page: hand it to the pill.
    // A phone tap does not keep that focus: it would hold the pair open.
    if (!open && !parts.inert && parts.contains(document.activeElement) && !releasesFocus())
      whole.focus({ preventScroll: true })
    parts.inert = !open
    // While it moves the pills take no pointer (split.css); from `ready` the pair does.
    const during = open && state === "splitting" ? "auto" : ""
    left.style.pointerEvents = right.style.pointerEvents = during
    // Focus follows the object, as soon as there is something to follow.
    if (opening && state === "splitting" && root.contains(document.activeElement)) {
      if (releasesFocus()) blurIfInside()
      else left.focus({ preventScroll: true })
    }
  }

  function setState(next: SplitState): void {
    opening(next)
    state = next
    root.dataset.state = next
    root.dataset.moment = String(Math.round(clock * 1000))
    if (next === "whole") hinter.arm()
    else hinter.stop()
    updatePressable()
    options.onChange?.()
  }

  function clearLabels(): void {
    for (const label of labels) {
      label.style.opacity = ""
      label.style.transform = ""
    }
    root.style.removeProperty("--split-quiet")
  }

  /** Gap, line and hang for the layout about to be measured, and the settings it plays. */
  function sync(column: boolean): void {
    laid = column ? columnParams : params
    root.style.setProperty("--split-gap", `${laid.gap}px`)
    root.style.setProperty("--pill-line-width", `${laid.line}px`)
    root.classList.toggle("is-hanging", column && laid.columnHang >= 0.5)
  }

  /** Measures the three pills where they rest. No gum when the pair is neither one row nor
   *  one column. */
  function measure(): void {
    clearLabels()
    measureHint()
    // The column's gap and hang move the boxes, so they are set before the read. A guess that
    // the read does not confirm is put back and the boxes are read again.
    const guess =
      root.classList.contains("is-column") || window.matchMedia("(max-width: 760px)").matches
    sync(guess)
    if (read() === "column") {
      if (!guess) {
        sync(true)
        read()
      }
      return
    }
    if (guess) {
      sync(false)
      read()
    }
  }

  /** Reads the boxes into `geometry` and the timeline. The chrome is already the layout's. */
  function read(): "row" | "column" | "none" {
    const one = whole.getBoundingClientRect()
    const a = left.getBoundingClientRect()
    const b = right.getBoundingClientRect()
    const box = root.getBoundingClientRect()
    const near = (p: number, q: number): boolean => Math.abs(p - q) <= SAME_ROW_PX
    const middle = (rect: DOMRect): number => (rect.left + rect.right) / 2
    const row = near(a.top, b.top) && near(a.top, one.top)
    // A column: one above the other, centred on the pill, and all three as high.
    const column =
      !row &&
      a.bottom <= b.top + SAME_ROW_PX &&
      Math.abs(middle(a) - middle(one)) <= SAME_COLUMN_PX &&
      Math.abs(middle(b) - middle(one)) <= SAME_COLUMN_PX &&
      near(a.height, one.height) &&
      near(b.height, one.height)
    if (one.width === 0 || (!row && !column)) {
      geometry = undefined
      timeline = undefined
      return "none"
    }
    const cx = middle(one)
    const cy = (one.top + one.bottom) / 2
    pillBox = { width: one.width, height: one.height, x: cx - box.left, y: cy - box.top }
    group.setAttribute("transform", `translate(${cx - box.left} ${cy - box.top})`)
    geometry = row
      ? {
          whole: { x0: one.left - cx, x1: one.right - cx },
          left: { x0: a.left - cx, x1: a.right - cx },
          right: { x0: b.left - cx, x1: b.right - cx },
          height: one.height,
        }
      : {
          axis: "column",
          whole: { x0: one.top - cy, x1: one.bottom - cy },
          left: { x0: a.top - cy, x1: a.bottom - cy },
          right: { x0: b.top - cy, x1: b.bottom - cy },
          height: one.height,
          across: { whole: one.width / 2, left: a.width / 2, right: b.width / 2 },
        }
    timeline = simulate(geometry, laid)
    stale = false
    return column ? "column" : "row"
  }

  function draw(frame: Frame): void {
    if (!geometry) return
    const joined = frame.joined === 1
    joinedShape.style.display = joined ? "" : "none"
    for (const shape of [leftShape, lineShape, groundShape, drainShape]) {
      shape.style.display = joined ? "none" : ""
    }
    if (joined) {
      joinedShape.setAttribute("d", joinedPath(frame, laid))
    } else {
      leftShape.setAttribute("d", bodyPath(frame, "left", laid))
      // The quiet pill, bottom to top: its line, on a path pulled in by half the line; its
      // ground, pulled in by the whole line, which also covers the lines of the stubs where
      // they cross the body; and the fill that drains away over both.
      lineShape.setAttribute("d", bodyPath(frame, "right", laid, laid.line / 2))
      groundShape.setAttribute("d", bodyPath(frame, "right", laid, laid.line))
      drainShape.setAttribute("d", bodyPath(frame, "right", laid))
      drainShape.style.opacity = String(1 - frame.quiet)
    }

    // The labels ride their bodies: each moves with the middle of its body and is squashed
    // with it, so the words are part of the gum and not a layer over it.
    const kept = strained && timeline ? labelAt(heldMs, strainLimits(timeline, laid), laid) : 0
    whole.style.opacity = String(Math.max(frame.one, kept))
    left.style.opacity = right.style.opacity = String(frame.two)
    root.style.setProperty("--split-quiet", String(frame.quiet))
    if (geometry.axis === "column") return drawColumnLabels(frame, geometry)
    const r = geometry.height / 2
    const squash = frame.h / r
    const leftShift = (frame.l0 + frame.cl + r) / 2 - (geometry.left.x0 + geometry.left.x1) / 2
    const rightShift = (frame.cr - r + frame.r1) / 2 - (geometry.right.x0 + geometry.right.x1) / 2
    whole.style.transform = `scaleY(${squash})`
    left.style.transform = `translateX(${leftShift}px) scaleY(${squash})`
    right.style.transform = `translateX(${rightShift}px) scaleY(${squash})`
  }

  /** In a column a body is squashed along the axis: its words go with its height. */
  function drawColumnLabels(frame: Frame, { height, left: upper, right: lower }: Geometry): void {
    const squash = (size: number): number => Math.min(SQUASH[1], Math.max(SQUASH[0], size / height))
    const upperShift = (frame.l0 + frame.cl) / 2 - (upper.x0 + upper.x1) / 2
    const lowerShift = (frame.cr + frame.r1) / 2 - (lower.x0 + lower.x1) / 2
    whole.style.transform = `scaleY(${squash(frame.cl - frame.l0 + frame.r1 - frame.cr)})`
    left.style.transform = `translateY(${upperShift}px) scaleY(${squash(frame.cl - frame.l0)})`
    right.style.transform = `translateY(${lowerShift}px) scaleY(${squash(frame.r1 - frame.cr)})`
  }

  function show(time: number): void {
    if (!timeline) return
    clock = Math.min(timeline.duration, Math.max(0, time))
    root.dataset.moment = String(Math.round(clock * 1000))
    draw(frameAt(timeline, clock))
    updatePressable()
    options.onChange?.()
  }

  function stop(): void {
    cancelAnimationFrame(request)
    request = 0
  }

  function land(next: "whole" | "split"): void {
    stop()
    disarm()
    clock = next === "split" ? (timeline?.duration ?? 0) : 0
    easing = false
    strained = false
    const focusLost =
      document.activeElement === document.body || root.contains(document.activeElement)
    clearLabels()
    if (next === "split") {
      splits += 1
      const layout = geometry ? (geometry.axis === "column" ? "column" : "row") : undefined
      report?.("pill_split", { via: openVia, ...(layout ? { layout } : {}), n: splits })
      landedAt = performance.now()
    } else if (landedAt !== undefined) {
      report?.("pill_merge", {
        via: closeVia ?? "other",
        openMs: standing(),
      })
      landedAt = undefined
    }
    openVia = "other"
    closeVia = undefined
    setState(next)
    if (stale) measure()
    // Focus follows the object: the pair's first button once it is two, the pill once it is one.
    // A reader who has already moved within the pair keeps their place.
    const kept = next === "split" && parts.contains(document.activeElement)
    // A phone tap must not leave focus on the pill: it blocks the idle merge.
    if (releasesFocus()) blurIfInside()
    else if (focusLost && !kept) (next === "split" ? left : whole).focus({ preventScroll: true })
  }

  function tick(now: number): void {
    if (!timeline) return
    const elapsed = Math.min(LONGEST_FRAME_S, (now - previous) / 1000) * (options.rate?.() ?? 1)
    previous = now
    if (strained && direction === 1) heldMs += elapsed * 1000
    const before = clock
    const back = easing ? laid.strainReturn : laid.mergeRate
    const next = clock + elapsed * (direction === 1 ? 1 : -back)
    const snapTime = timeline.snap * timeline.dt
    if (direction === 1 && before < snapTime && next >= snapTime) pop()
    // On the way back the snap is where the sound is: the ploop turned round.
    // It is the ploop played backwards, so it ends where the ploop began: its tear meets the
    // moment the two join. It starts that much before, in the time the merge takes to get there.
    if (direction === -1 && !sealed && before > snapTime) {
      const speed = laid.mergeRate * (options.rate?.() ?? 1)
      const left = (next - snapTime) / speed
      const lead = unploopLead(laid)
      if (left <= lead) {
        sealed = true
        unpop()
      }
    }
    // A strand that lets go before the snap pops too, higher and quieter.
    if (direction === 1 && laid.strandPop > 0) {
      for (const frame of timeline.pops) {
        const at = frame * timeline.dt
        if (before < at && next >= at) pop(laid.strandPop)
      }
    }
    if (next >= timeline.duration && direction === 1) return land("split")
    if (next <= 0 && direction === -1) return land("whole")
    show(next)
    request = requestAnimationFrame(tick)
  }

  function play(towards: 1 | -1): void {
    direction = towards
    sealed = false
    if (towards === 1) easing = false
    setState(towards === 1 ? "splitting" : "merging")
    if (request) return
    previous = performance.now()
    request = requestAnimationFrame(tick)
  }

  function wake(): void {
    if (!options.sound()) return
    try {
      audio ??= new AudioContext()
      if (audio.state !== "running") void audio.resume()
    } catch {
      // No audio here. The pill splits in silence.
    }
  }

  /** The ploop, or with a `share` the small pop of one strand: quieter, higher, no bubble. */
  function pop(share?: number): void {
    wake()
    if (!audio || !options.sound()) return
    if (share === undefined) return ploop(audio, laid)
    ploop(audio, {
      ...laid,
      volume: laid.volume * share,
      toneFrom: laid.toneFrom * STRAND_PITCH,
      toneTo: laid.toneTo * STRAND_PITCH,
      bubble: 0,
    })
  }

  /** The merge's sound: the ploop turned round, at its own share of the volume. */
  function unpop(): void {
    wake()
    if (!audio || !options.sound()) return
    unploop(audio, { ...laid, volume: laid.volume * laid.mergeVolume })
  }

  // --- the strain ------------------------------------------------------------------------

  /** A strain can start: there is gum, motion is allowed, and the reach is not 0. */
  const strainable = (): boolean => !!timeline && options.motion() && laid.strainReach > 0

  function stopCreak(): void {
    creak?.stop()
    creak = undefined
  }

  /** The creak follows the gum: started on the first frame it is wanted, stopped when it is not. */
  function sound(held: number, before: number, tension: number, speed: number, share = 1): void {
    const heard = share === 1 ? laid : { ...laid, creakVolume: laid.creakVolume * share }
    if (!options.sound() || heard.creakVolume <= 0) return stopCreak()
    // Only a context that is already running: the hint has no gesture to start one in.
    if (!creak && audio && audio.state === "running") creak = startCreak(audio)
    if (!creak || !timeline) return
    creak.update(tension, speed, heard)
    for (const jerk of jerks(held, strainLimits(timeline, laid), laid, before)) {
      creak.squeak(jerk.depth, tension, heard)
    }
  }

  // --- the hint --------------------------------------------------------------------------

  // The hint's words stand over the pill's, in a box of their own that takes no room, beside the
  // link and not in it. The server wrote them on the root; a page that wrote none has no hint. They
  // are hidden from readers: the link keeps its text and one name, "Read the CV" (ADR 0018).
  const hintWords = (() => {
    const pssst = root.dataset.hintPssst
    const hold = root.dataset.hintHold
    if (!label || !pssst || !hold) return undefined
    const overlay = document.createElement("span")
    overlay.className = "ui-split__hint"
    overlay.setAttribute("aria-hidden", "true")
    const words = document.createElement("span")
    words.className = "ui-split__hint-words"
    const first = document.createElement("span")
    first.textContent = pssst
    const second = document.createElement("span")
    second.textContent = hold
    words.append(first, second)
    overlay.append(words)
    root.append(overlay)
    return { overlay, words, first, second }
  })()

  /** "hold me!" comes in beside "pssst…", which slides by half of what is added, and the pill
   *  stretches or shrinks to fit each set of words (#399): both are measured here, where the words
   *  are laid out. A width is the words' and the pill's own room at its two ends, which is what the
   *  pill has beyond its own words. */
  function measureHint(): void {
    if (!hintWords || !label) return
    const gap = Number.parseFloat(getComputedStyle(hintWords.words).columnGap) || 0
    root.style.setProperty("--hint-shift", `${(hintWords.second.offsetWidth + gap) / 2}px`)
    const room = whole.getBoundingClientRect().width - label.getBoundingClientRect().width
    const first = hintWords.first.getBoundingClientRect().width
    const second = hintWords.second.getBoundingClientRect().width
    hintSize = { pssst: first + room, hold: first + gap + second + room }
  }

  /** How far a set of words is in: its opacity, and the rise of the cover's own words. */
  function rise(element: HTMLElement, share: number): void {
    element.style.opacity = share >= 1 ? "" : String(share)
    element.style.translate = share >= 1 ? "" : `0 ${(1 - share) * RISE_PX}px`
  }

  /** The wobble's creak: as loud as the pill is moving, through a context that already runs. */
  function twitchSound({ tension, speed }: Twitch): void {
    const heard = { ...laid, creakVolume: laid.creakVolume * laid.hintVolume }
    if (!options.sound() || heard.creakVolume <= 0) return stopCreak()
    // Only a context that is already running: the hint has no gesture to start one in.
    if (!creak && audio && audio.state === "running") creak = startCreak(audio)
    // The creak is at full loudness at half a second of the split a second: a wobble at its
    // quickest is that.
    creak?.update(tension, speed * 0.5, heard)
  }

  /** The pill as the hint draws it: the gum's own body, a pill of the width and height given,
   *  about the middle of the pill's box. */
  function drawRubber({ width, height }: { width: number; height: number }): void {
    for (const shape of [leftShape, lineShape, groundShape, drainShape])
      shape.style.display = "none"
    joinedShape.style.display = ""
    joinedShape.setAttribute("d", pillPath(width, height))
    // The words never stand outside the pill as it is drawn: where the pill has not yet grown to
    // them, or has shrunk past them for a moment, the pill's edge is theirs.
    if (hintWords) {
      hintWords.overlay.style.clipPath = `path("${pillPath(width, height, pillBox.x, pillBox.y)}")`
    }
  }

  function showHint(hint: Hint): void {
    if (!hintWords || !label) return
    hinting = true
    if (hint.moment) root.dataset.hint = hint.moment
    else delete root.dataset.hint
    // A round reaches its moments in order, so a moment is new to this visit exactly when it is
    // further than any before it.
    const reached = furthest(seen, hint.moment)
    if (reached !== seen && reached !== "none") {
      seen = reached
      report?.("pill_hint", { moment: reached, round: hinter.rounds() })
    }
    drawRubber(hint.shape)
    if (hint.twitch) twitchSound(hint.twitch)
    else stopCreak()
    rise(label, hint.pill)
    rise(hintWords.first, hint.pssst)
    rise(hintWords.second, hint.hold)
    root.style.setProperty("--hint-slide", String(hint.slide))
    options.onChange?.()
  }

  /** The one pill, with its own words, at once: nothing of the hint is left. */
  function clearHint(): void {
    if (!hinting || !hintWords || !label) return
    hinting = false
    delete root.dataset.hint
    stopCreak()
    for (const element of [label, hintWords.first, hintWords.second]) rise(element, 1)
    hintWords.overlay.style.clipPath = ""
    root.style.removeProperty("--hint-slide")
    options.onChange?.()
  }

  const hinter = createHinter({
    params: () => laid,
    size: () =>
      timeline && hintSize && pillBox.width > 0
        ? { ...hintSize, width: pillBox.width, height: pillBox.height }
        : undefined,
    ready: () =>
      state === "whole" &&
      !pressing &&
      !manual &&
      !!timeline &&
      options.motion() &&
      document.visibilityState !== "hidden" &&
      getComputedStyle(root).visibility !== "hidden" &&
      root.getClientRects().length > 0,
    enabled: () => !!hintWords && options.hints?.() !== false,
    // Where the strain cannot happen (a layout with no reach, or the page turned it off) the pill
    // does not say to hold it.
    holdMe: () => laid.strainReach > 0 && options.strains?.() !== false,
    rate: () => options.rate?.() ?? 1,
    show: showHint,
    clear: clearHint,
  })

  /** A press on the pill, by any means: the hint ends at once, and the count starts again. */
  function pressed(): void {
    hinter.stop()
    hinter.arm()
  }

  function beginStrain(): void {
    pressTimer = undefined
    if (state !== "whole" || !strainable()) return
    heldMs = 0
    strained = true
    wake()
    setState("straining")
    show(0)
    previous = performance.now()
    request = requestAnimationFrame(strainTick)
  }

  function strainTick(now: number): void {
    if (state !== "straining" || !timeline) return
    // Motion switched off, or the reach set to 0, while it was held: back to the one pill.
    if (!strainable()) {
      endStrain()
      return land("whole")
    }
    const elapsed = Math.min(LONGEST_FRAME_S, (now - previous) / 1000) * (options.rate?.() ?? 1)
    previous = now
    const before = heldMs
    heldMs += elapsed * 1000
    const strain = strainAt(heldMs, strainLimits(timeline, laid), laid)
    show(strain.playhead)
    sound(heldMs, before, strain.tension, strain.speed)
    request = requestAnimationFrame(strainTick)
  }

  /** Leaves the strain: the loop and the creak stop. */
  function endStrain(): void {
    stop()
    stopCreak()
    manual = false
  }

  /** Letting go on the pill: the split plays on from the playhead, with no return to the whole. */
  function tear(): void {
    if (state !== "straining") return
    tellStrain("tear")
    openVia = "strain"
    endStrain()
    // The click that follows may land on the parent and never reach the link: the bookkeeping
    // of a pointer open is done here, not there.
    openedByPointer = true
    play(1)
  }

  /** Letting go anywhere else: the gum eases back to the one pill, and nothing happens. */
  function letGo(end: "back" | "escape" = "back"): void {
    if (state !== "straining") return
    tellStrain(end)
    endStrain()
    easing = true
    play(-1)
  }

  function endPress(): void {
    clearTimeout(pressTimer)
    pressTimer = undefined
    pressing = false
    document.removeEventListener("pointermove", onPressMove)
    document.removeEventListener("pointerup", onPressUp, true)
    document.removeEventListener("pointercancel", onPressCancel, true)
    document.removeEventListener("keydown", onPressKey, true)
    window.removeEventListener("blur", onPressAway)
  }

  /** The window lost focus: the release may never be heard. Let go as if elsewhere. */
  function onPressAway(): void {
    if (state === "straining") {
      swallow = true
      letGo()
    }
    endPress()
  }

  /** The page was hidden or is leaving: nothing may keep straining or creaking, a hold of the
   *  lab's included. */
  function onHidden(): void {
    if (document.visibilityState === "hidden" || document.visibilityState === undefined) away()
    else hinter.arm()
  }
  function away(): void {
    hinter.stop()
    if (state === "straining") {
      if (pressing) swallow = true
      letGo()
    }
    stopCreak()
    endPress()
  }
  document.addEventListener("visibilitychange", onHidden)
  window.addEventListener("pagehide", away)

  const onPill = (event: PointerEvent): boolean =>
    !pressBox ||
    (event.clientX >= pressBox.left - ON_PILL_PX &&
      event.clientX <= pressBox.right + ON_PILL_PX &&
      event.clientY >= pressBox.top - ON_PILL_PX &&
      event.clientY <= pressBox.bottom + ON_PILL_PX)

  function onPressMove(event: PointerEvent): void {
    if (onPill(event)) return
    // Off the pill while held: no strain starts, and one that has started lets go.
    clearTimeout(pressTimer)
    pressTimer = undefined
    if (state === "straining") {
      swallow = true
      letGo()
    }
  }

  function onPressUp(event: PointerEvent): void {
    if (state === "straining") {
      if (onPill(event) && options.splits?.() !== false) {
        // A finger's pointerdown does not let a browser start sound; its pointerup does.
        wake()
        tear()
        // A click that did not reach the link must not leave its press behind for a later
        // click with no pointer event, which follows the link (ADR 0018).
        setTimeout(() => {
          fromPointer = false
        }, 0)
      } else {
        swallow = true
        letGo()
      }
    }
    // The click that follows is in the same task; after it the flag is no longer wanted.
    if (swallow) setTimeout(() => (swallow = false), 0)
    endPress()
  }

  function onPressCancel(): void {
    swallow = false
    letGo()
    endPress()
  }

  function onPressKey(event: KeyboardEvent): void {
    if (event.key !== "Escape" || state !== "straining") return
    swallow = true
    letGo("escape")
  }

  function split(): void {
    if (state === "split" || state === "splitting") return
    if (state === "straining") {
      // The click of a press that strained: on from where the gum got to.
      endStrain()
      return play(1)
    }
    if (!timeline || !options.motion()) return land("split")
    // Inside the click, so the context may start.
    wake()
    if (state === "whole") show(0)
    play(1)
  }

  function merge(): void {
    if (state === "straining") return letGo()
    if (state === "whole" || state === "merging") return
    if (!timeline || !options.motion()) return land("whole")
    if (state === "split") show(timeline.duration)
    play(-1)
  }

  function reset(): void {
    hinter.stop()
    stop()
    stopCreak()
    manual = false
    easing = false
    strained = false
    disarm()
    landedAt = undefined
    clock = 0
    clearLabels()
    setState("whole")
    if (stale) measure()
  }

  function seek(time: number): void {
    if (!timeline) return
    stop()
    stopCreak()
    manual = false
    strained = false
    if (!live(state) || state === "straining") setState("splitting")
    show(time)
  }

  function configure(next: SplitParams, nextColumn?: SplitParams): void {
    params = next
    if (nextColumn) columnParams = nextColumn
    // A new delay counts from now. `measure` picks the layout's own record.
    disarm()
    measure()
    // A held or running frame is drawn again from the new timeline.
    if (live(state)) show(clock)
    else {
      if (state === "split") arm()
      options.onChange?.()
    }
  }

  // Take over. The pill stays the link the server rendered (ADR 0018).
  parts.hidden = false
  parts.setAttribute("role", "group")
  setState("whole")
  configure(params)

  whole.addEventListener("pointerdown", (event) => {
    if (event.button === 0) tellPress(pointerOf(event))
    pressPointer = event.pointerType
    pressedAt = performance.now()
    pressed()
    fromPointer = true
    swallow = false
    endPress()
    const plain = !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    if (
      !STRAINING_POINTERS.includes(event.pointerType) ||
      event.button !== 0 ||
      !plain ||
      state !== "whole" ||
      options.strains?.() === false ||
      !strainable()
    ) {
      return
    }
    // A held press strains it after `strainDelay`; one that ends sooner is a click as before.
    pressing = true
    pressBox = whole.getBoundingClientRect()
    // Inside the press, so the context may start.
    wake()
    pressTimer = setTimeout(beginStrain, laid.strainDelay)
    document.addEventListener("pointermove", onPressMove)
    document.addEventListener("pointerup", onPressUp, true)
    document.addEventListener("pointercancel", onPressCancel, true)
    document.addEventListener("keydown", onPressKey, true)
    window.addEventListener("blur", onPressAway)
  })
  // A link is dragged by the mouse, and lifted by a finger that stays; while a press is on, it
  // is held and not dragged.
  whole.addEventListener("dragstart", (event) => {
    if (pressing) event.preventDefault()
  })
  // A finger that stays opens the system's menu on a link. Here it is the strain, so the menu
  // does not open; a mouse's right click and the menu key keep theirs.
  whole.addEventListener("contextmenu", (event) => {
    const own = (event as PointerEvent).pointerType
    if (own === "touch" || (pressing && pressPointer === "touch")) event.preventDefault()
  })
  whole.addEventListener("pointercancel", () => {
    fromPointer = false
  })
  whole.addEventListener("click", (event) => {
    const moment = root.dataset.hint
    const afterKey = keyed
    keyed = false
    pressed()
    // The click of a press that let go off the pill, or after Escape: nothing, not the link.
    if (swallow) {
      swallow = false
      fromPointer = false
      event.preventDefault()
      return
    }
    // A modified click still opens the link: a new tab, a download.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return
    const pointer = fromPointer
    // Clear once the click is handled, so a later click with no pointer event navigates.
    fromPointer = false
    // Enter and a click with no preceding pointer event follow the link. A pointer press
    // splits, however short it was: a touchpad's tap lasts no longer than a reader's
    // synthesized press, and it must not lose the split (ADR 0018, amended).
    if (!pointer) {
      // A click with no press before it is a reader's; Enter's press was told at its key.
      if (!afterKey) tellPress("key", moment)
      const to = navTo(whole.getAttribute("href"))
      report?.("nav", { from: "pill", ...(to ? { to } : {}) })
      return
    }
    if (options.splits?.() === false) return event.preventDefault()
    // A tear has already said "strain", and while the pair stands the pill is not there.
    if (state !== "splitting") openVia = state === "straining" ? "strain" : "press"
    openedByPointer = true
    event.preventDefault()
    split()
  })
  whole.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      if (!event.repeat) tellPress("key")
      keyed = event.key === "Enter"
      if (event.key === " " && state !== "splitting") openVia = "key"
      pressed()
      swallow = false
      fromPointer = false
      openedByPointer = false
    }
    if (event.key !== " ") return
    event.preventDefault()
    if (options.splits?.() !== false) split()
  })
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (state === "split" || state === "splitting") closeVia = "escape"
      merge()
    }
  })

  // A choice from the pair. The pair is laid out by the page with the game first and the CV
  // second (SplitPill.astro: `left`, `right`), which is what the list's words name.
  for (const [pill, choice] of [
    [left, "fun"],
    [right, "cv"],
  ] as const) {
    pill.addEventListener("pointerdown", pairPress.note, { passive: true })
    pill.addEventListener("click", (event) => {
      const pointer = pairPress.of(event)
      // A second press on the same pill of one opening (the game still loading under it, #442)
      // is not a second choice.
      if (chosen.has(choice)) return
      chosen.add(choice)
      choices += 1
      report?.("pill_choice", {
        choice,
        pointer,
        openMs: standing(),
        // A choice made while the pair still tears has stood 0 ms; this is from the press.
        ...(openPressAt === undefined
          ? {}
          : { pressMs: Math.round(performance.now() - openPressAt) }),
        n: choices,
      })
    })
  }

  // Any input, inside the pair or outside it, starts the pair's idle count again. The hint does
  // not listen: it comes whatever the visitor is doing.
  const restart = (): void => {
    if (idle === undefined) return
    disarm()
    if (state === "split") arm()
  }
  // Capture: a scroll inside a box does not bubble, and it is input too.
  for (const type of ACTIVITY)
    document.addEventListener(type, restart, { passive: true, capture: true })

  // The pills change size with the viewport and when the font arrives. At rest, measure at
  // once; while the gum moves, at the landing.
  const remeasure = (): void => {
    if (live(state)) stale = true
    else {
      measure()
      options.onChange?.()
    }
  }
  new ResizeObserver(remeasure).observe(root)
  void document.fonts?.ready.then(remeasure)

  return {
    state: () => state,
    time: () => clock,
    timeline: () => timeline,
    split,
    merge,
    reset,
    seek,
    configure,
    pop: () => pop(),
    unpop,
    hold(on) {
      if (!on) {
        if (manual) letGo()
        return false
      }
      if (state === "straining" && manual && request) return true
      if (state !== "whole") reset()
      if (!strainable()) return false
      manual = true
      beginStrain()
      return state === "straining"
    },
    holding: () => manual && state === "straining",
    held: () => (state === "straining" ? heldMs : undefined),
    strain(held, after = 0) {
      if (!timeline) return
      stop()
      stopCreak()
      manual = false
      const strain = strainAt(held, strainLimits(timeline, laid), laid)
      heldMs = held + Math.max(0, after)
      strained = true
      setState(after > 0 ? "splitting" : "straining")
      show(strain.playhead + Math.max(0, after) / 1000)
    },
    hintPlay: () => hinter.play(),
    hintSeek: (time) => hinter.seek(time),
    hintTime: () => hinter.time(),
    hintSaysHold: () => laid.strainReach > 0,
  }
}
