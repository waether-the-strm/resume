// The guide's titles and the arrival around them (#207): which title is said, how it arrives
// (a split-flap entrance in the middle, a melt from the corner), and the one number the tour
// writes for the arrival, `--arrive` on <html>. A module of its own: it, and the entrance it pulls
// in (script and styles), are fetched on the first scroll and not with the home page's script,
// because the first title is several screens away and the performance budget counts that script
// (scripts/tour.ts loads this, and at once when the page starts on or after the first title).
// Title 0 (#237) is said by the same engine as the other three: it is scene 0's arrival, and the
// guide says it from the arrival until the equation is gone. The questions folding into signs
// (scripts/fold.ts) is here too, for the same reason.
import entranceCss from "@strm/ui/components/entrance.css?inline"
import {
  defaultThresholds,
  equationAt,
  phaseOf,
  type Stage,
  type State,
  type Store,
} from "@strm/narrative"
import { enter, reducedMotion } from "@strm/ui/text-entrance.js"
import growCss from "../styles/guide-grows.css?inline"
import zeroCss from "../styles/guide-zero.css?inline"
import { createFold, type Fold } from "./fold.ts"
import { levelsAt, moveBetween, split, type Grow, type StopRef } from "./grow.ts"
import { CUT_SHARE, isNotch, lay, type Laid } from "./handover.ts"

import { startIntro } from "./intro.ts"

/** What the guide can say: the title of a scene, title 0 (the questions), or none (0). */
type Step = Stage | "zero"

export interface Guide {
  /** Say the title of this scene (0: none, or title 0 where the reader is). The one leaving goes first. */
  say(step: Stage): void
  /** The reader's place changed: write `--arrive`, and glide when it was cut. */
  paint(state: State, previous: State): void
}

// The entrance's styles come with this module and not with the page: only a reader who scrolls
// to the first title needs them (a stylesheet imported here would be bundled into every page).
const styles = document.createElement("style")
styles.textContent = entranceCss + growCss + zeroCss
document.head.append(styles)

/** A title leaves this long before the next arrives (the prototype's 400 ms; CSS `melt-out`). */
const LEAVE_MS = 400
/** Left on top of the glide's token, so the marker is not taken off in its last frame. */
const GLIDE_SLACK_MS = 60
/** The words a title has just gained stay in the accent this long after they land (#239). */
const ACCENT_MS = 1000
/** A ceiling for the melt, in ms: `animationend` lands it, this covers a clock slowed to a crawl. */
const MELT_CEILING_MS = 6000
/** A settle glide runs 900 ms at most (narrative/settle.ts); a held title is released after it. */
const GLIDE_CEILING_MS = 1000

/** A duration token, in ms (the reduced profile makes it 0). */
function tokenMs(name: string): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return (parseFloat(value) || 0) * (value.endsWith("ms") ? 1 : 1000)
}

/**
 * @param animate false for a moment frozen by the URL: a still, not an arrival, so no entrance
 * and no glide.
 * @param glideToStop the stop a glide (a rail jump, a step) is on its way to, or -1. Only that stop's
 * scene says its title on the way; the scenes crossed stay silent.
 * @param stops the track's stops, in order (their ids and scenes).
 */
export function createGuide(
  sign: HTMLElement,
  root: HTMLElement,
  animate: boolean,
  glideToStop: () => number,
  stops: readonly StopRef[],
  store: Store
): Guide {
  const glideTo = () => stops[glideToStop()]?.stage ?? -1
  // The opening question (#236) shares this module, so that the page asks for one chunk on its
  // first frame. It starts only where the page set `data-intro` before its first paint.
  startIntro()
  const equation = document.querySelector<HTMLElement>(".equation")
  const fold: Fold | null = equation ? createFold(equation, animate) : null
  /** Title 0's card: the arrival of scene 0. Its title stands from there until the equation is gone. */
  const opening = stops.find((stop) => stop.stage === 0 && stop.arrival)
  /** The reader is in the stretch of scene 0 that title 0 labels. */
  let zero = false
  /** The scene the tour last asked the guide to say (0: none, or title 0 when `zero`). */
  let asked: Stage = 0
  const titleFor = (step: Stage): Step => (step === 0 && zero ? "zero" : step)
  /** The reader's arrival, as the last sample said. */
  let latest = 0
  /** What it was before that sample: the title that is leaving stays where it was. */
  let before = 0
  let stage = 0
  /** The title of this scene waits for the glide to end (a scene crossed, or the glide stopped). */
  let held = -1
  let leaveTo: Step = 0
  let leaving = 0
  let leaves = false
  let gliding = 0
  let releasing = 0
  /**
   * A notch is in flight: `--arrive` catches the scroll at a limited rate instead of jumping
   * with whatever frame the browser delivered.
   */
  let catching: { shown: number; last: number; until: number } | null = null
  /** The text of each title, read once: while an entrance runs, the element holds it twice. */
  const texts = new Map<HTMLElement, string>()

  // Scene 2's title grows with its stops (#239): the states and the stops they belong to come
  // from the guide's content (on the title) and the track (on `.track`), not from this file.
  const growing = sign.querySelector<HTMLElement>('.step[data-for="2"] .title')
  const grows = JSON.parse(growing?.dataset["grows"] ?? "[]") as Grow[]
  const levels = levelsAt(stops, grows)
  const firstTitle = growing?.textContent ?? ""
  /** The state the reader's place calls for, and the one the title shows. */
  let level = 0
  let shown = 0
  let accent = 0
  let melting = 0

  /** The title in a state, at once (what is in flight is cancelled). Returns the added words. */
  function render(state: number): HTMLElement | null {
    window.clearTimeout(accent)
    window.clearTimeout(melting)
    melting = 0
    shown = state
    const grow = grows[state - 1]
    // Lands any entrance of the whole title, so it cannot overwrite what is built next.
    enter(growing!, grow?.text ?? firstTitle, { reduced: true })
    if (!grow) return null
    const parts = split(grow)
    const added = document.createElement("span")
    added.className = "grow"
    added.textContent = parts.added
    growing!.replaceChildren(parts.head, added, parts.tail)
    return added
  }

  /** The title gains its words: they flap in at the end and hold the accent a moment. */
  function add(state: number): void {
    const added = render(state)
    if (!added) return
    const text = added.textContent ?? ""
    if (!animate || reducedMotion()) return
    added.classList.add("is-new")
    enter(added, text, {
      kind: "split-flap",
      onDone: () => {
        accent = window.setTimeout(() => added.classList.remove("is-new"), ACCENT_MS)
      },
    })
  }

  /** The title loses its last words: they melt away, then the shorter title stands. */
  function melt(state: number): void {
    const added = shown === state + 1 ? growing!.querySelector<HTMLElement>(".grow") : null
    const gone = added ?? render(state + 1)
    const ms = animate && !reducedMotion() ? tokenMs("--motion-enter") : 0
    if (!gone || ms === 0) {
      render(state)
      return
    }
    gone.classList.remove("is-new")
    gone.classList.add("is-melting")
    window.clearTimeout(melting)
    // The animation's own end lands it (so a slowed clock is not cut short); the timer only
    // covers an event that never comes.
    const done = (event: AnimationEvent) => {
      if (event.target !== gone) return
      gone.removeEventListener("animationend", done)
      if (melting) render(state)
    }
    gone.addEventListener("animationend", done)
    melting = window.setTimeout(() => {
      gone.removeEventListener("animationend", done)
      render(state)
    }, MELT_CEILING_MS)
  }

  /** The reader's place calls for another state of the title. */
  function follow(next: number): void {
    level = next
    if (!growing || sign.dataset["step"] !== "2" || leaves) return
    if (next === shown && melting) {
      // Turned round while the words were melting: they stay.
      render(next)
      return
    }
    const move = animate ? moveBetween(shown, next) : "set"
    if (move === "add") add(next)
    else if (move === "melt") melt(next)
    else if (move === "set") render(next)
  }

  function introduce(step: Step): void {
    const title = sign.querySelector<HTMLElement>(`.step[data-for="${step}"] .title`)
    if (!title) return
    if (!texts.has(title)) texts.set(title, title.textContent ?? "")
    // Scene 2's title says the state the reader is in, not always its first sentence.
    if (title === growing && level > 0) {
      sign.toggleAttribute("data-melt", true)
      render(level)
      return
    }
    if (title === growing) shown = 0
    // The title arrives with an entrance when it arrives in the middle. Said again from the
    // corner (the reader came back up), it melts in as the sentences did. The entrance follows
    // the page's motion setting: it is only ever told to do less.
    const arriving = animate && latest > 0
    sign.toggleAttribute("data-melt", !arriving)
    enter(title, texts.get(title) ?? "", {
      kind: "split-flap",
      ...(arriving ? {} : { reduced: true }),
    })
  }

  /** The content, veil and guide glide for as long as their transitions run. */
  function glide(): void {
    root.setAttribute("data-jump", "")
    window.clearTimeout(gliding)
    gliding = window.setTimeout(
      () => root.removeAttribute("data-jump"),
      tokenMs("--motion-move") + GLIDE_SLACK_MS
    )
  }

  /**
   * A full hand-over (arrive 1 → 0) takes `--motion-move`. One frame therefore cannot carry
   * a quarter of it, and a notch still takes longer than a cut, however the browser spreads
   * the pixels.
   */
  function catchUp(): void {
    if (!catching) return
    const now = performance.now()
    const dur = Math.max(tokenMs("--motion-move"), 1)
    const cap = Math.max(0, now - catching.last) / dur
    catching.last = now
    const delta = latest - catching.shown
    if (Math.abs(delta) > 0.0005) {
      catching.shown += Math.sign(delta) * Math.min(Math.abs(delta), cap)
    }
    root.style.setProperty("--arrive", catching.shown.toFixed(3))
    if (now < catching.until || Math.abs(latest - catching.shown) > 0.0005) {
      requestAnimationFrame(catchUp)
      return
    }
    catching = null
    root.style.setProperty("--arrive", latest.toFixed(3))
    publishGuideHeight()
  }

  function screenPx(): number {
    const stage = document.querySelector<HTMLElement>(".stage")
    return stage?.offsetHeight || window.innerHeight
  }

  function readPosition(screen: number): number {
    const track = document.querySelector<HTMLElement>(".track")
    if (!track || screen <= 0) return 0
    const top = track.getBoundingClientRect().top + window.scrollY
    return (window.scrollY - top) / screen
  }

  /** The track does not change at runtime, so the JSON is parsed on the first wheel, then kept. */
  let laid: Laid | null = null
  function readTrack(): Laid | null {
    if (laid) return laid
    const raw = document.querySelector<HTMLElement>(".track")?.dataset.track
    if (!raw) return null
    const data = JSON.parse(raw) as {
      stops: { stage: number; travel: number; hold: number; arrival?: boolean }[]
    }
    laid = lay(data.stops)
    return laid
  }

  // One notch, judged on the event. The per-frame check below never sees it: the browser
  // spreads the pixels out, and each frame stays under the share.
  window.addEventListener(
    "wheel",
    (event) => {
      if (!animate || reducedMotion()) return
      const screen = screenPx()
      const laid = readTrack()
      if (!laid || screen <= 0) return
      const delta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * screen
            : event.deltaY
      if (!isNotch(laid, readPosition(screen), delta, screen)) return
      if (catching) return
      const dur = Math.max(tokenMs("--motion-move"), 1)
      const now = performance.now()
      catching = { shown: latest, last: now, until: now + dur }
      requestAnimationFrame(catchUp)
    },
    { passive: true }
  )

  function set(): void {
    leaves = false
    sign.removeAttribute("data-leaving")
    sign.style.removeProperty("--arrive")
    sign.dataset.step = String(leaveTo)
    if (leaveTo !== 0) introduce(leaveTo)
    // The title takes its place from where the leaving one stood: the glide is still to run.
    if (root.hasAttribute("data-jump")) glide()
  }

  function speak(step: Step): void {
    const from = sign.dataset.step ?? "0"
    if (from === String(step)) {
      window.clearTimeout(leaving)
      leaves = false
      sign.removeAttribute("data-leaving")
      sign.style.removeProperty("--arrive")
      return
    }
    // A title already leaving only changes what comes next: the leave is not restarted.
    leaveTo = step
    if (leaves) return
    if (from === "0") {
      set()
      return
    }
    leaves = true
    // An addition still flapping (or a melt) is landed: the title leaves as it stands.
    if (growing && from === "2" && (shown > 0 || melting)) render(melting ? level : shown)
    sign.setAttribute("data-leaving", "")
    sign.style.setProperty("--arrive", before.toFixed(3))
    leaving = window.setTimeout(set, LEAVE_MS)
  }

  /**
   * The corner stack's bottom, in screen pixels (#247). The payoff is out of the flow, so the
   * guide's own box is only the title; the scene reads `--guide-h` and starts one snug step
   * below it. In the middle the title is large and centred, and that box is not the corner, so
   * the property goes. If that inset pushes the call out of the stage, the look scales down from
   * its top, only as far as the call needs, in whichever language wrapped.
   */
  let fitFrame = 0
  function publishGuideHeight(): void {
    const arrive = Number(root.style.getPropertyValue("--arrive"))
    if (arrive > 0.02) {
      root.style.removeProperty("--guide-h")
    } else {
      let bottom = sign.getBoundingClientRect().bottom
      const pay = sign.querySelector(".pay")
      if (pay) {
        const box = pay.getBoundingClientRect()
        if (box.height > 0) bottom = Math.max(bottom, box.bottom)
      }
      root.style.setProperty("--guide-h", `${Math.ceil(bottom)}px`)
    }
    // The padding is read on the frame after it is written: this frame has not laid it out yet.
    // The scene itself follows a heading after a beat, so the call is measured once that lands.
    cancelAnimationFrame(fitFrame)
    fitFrame = requestAnimationFrame(() => {
      fitFrame = requestAnimationFrame(() => fitCall(0))
    })
  }
  function fitCall(tries: number): void {
    const message = document.querySelector<HTMLElement>(".message")
    if (Number(root.style.getPropertyValue("--arrive")) > 0.02) {
      message?.style.removeProperty("scale")
      return
    }
    const stage = document.querySelector<HTMLElement>(".stage")
    const pill = message?.querySelector("a.ui-pill")
    if (
      !stage ||
      !message ||
      !pill ||
      message.dataset.skin !== "look" ||
      stage.dataset.scene !== "3"
    ) {
      if (tries < 60) fitFrame = requestAnimationFrame(() => fitCall(tries + 1))
      return
    }
    const overflow = pill.getBoundingClientRect().bottom - stage.getBoundingClientRect().bottom
    if (overflow <= 0.5) return
    message.style.transformOrigin = "top center"
    const span = pill.getBoundingClientRect().bottom - message.getBoundingClientRect().top
    const fit = Number(message.style.scale || "1")
    const next = Math.max(0.75, (fit * (span - overflow)) / span)
    if (!(span > 0) || next >= fit - 0.004) return
    message.style.scale = next.toFixed(3)
    fitFrame = requestAnimationFrame(() => fitCall(tries + 1))
  }
  new ResizeObserver(publishGuideHeight).observe(sign)
  const stageEl = document.querySelector(".stage")
  const messageEl = document.querySelector(".message")
  if (stageEl)
    new MutationObserver(publishGuideHeight).observe(stageEl, {
      attributes: true,
      attributeFilter: ["data-scene"],
    })
  if (messageEl)
    new MutationObserver(publishGuideHeight).observe(messageEl, {
      attributes: true,
      attributeFilter: ["data-skin"],
    })
  addEventListener("resize", publishGuideHeight)
  void document.fonts.ready.then(publishGuideHeight)

  /** The glide is over (or stopped): the scene the reader is in says its title, if still unsaid. */
  function release(): void {
    window.clearTimeout(releasing)
    const wanted = held
    held = -1
    if (wanted >= 0 && wanted === stage) speak(titleFor(wanted as Stage))
  }

  const guide: Guide = {
    // A title of the guide leaves before the next one arrives, or before none is left (back to
    // the equation). While it leaves it stays where it was, in the middle or in its corner, so
    // `how` does not jump to the middle on its own. On a glide across several scenes (the rail)
    // the scenes crossed say nothing, and the title in the corner leaves at the first of them;
    // the destination speaks as the glide lands.
    say(step) {
      asked = step
      const to = animate ? glideTo() : -1
      if (to >= 0 && step !== to) {
        held = step
        window.clearTimeout(releasing)
        releasing = window.setTimeout(release, GLIDE_CEILING_MS)
        speak(0)
        return
      }
      held = -1
      window.clearTimeout(releasing)
      speak(titleFor(step))
    },
    // A change of scene, or a cut in the hand-over, moves the guide, the content and the chrome
    // with a short glide, once; between those they follow the scroll one to one.
    paint(state, previous) {
      before = previous.arrive
      latest = state.arrive
      stage = state.stage
      // A notch writes `--arrive` itself. A frame of the wheel must not overwrite it, or glide.
      if (!catching) root.style.setProperty("--arrive", state.arrive.toFixed(3))
      // Title 0 comes with its arrival and stays through the questions and the equation. It is a
      // place in scene 0, not a scene of its own, so the paint says it (the tour's `heading` only
      // speaks when the scene changes).
      const labels =
        opening !== undefined &&
        state.stage === 0 &&
        state.position >= (opening.from ?? 0) &&
        !equationAt(phaseOf(defaultThresholds, state.t)).hidden
      if (labels !== zero) {
        zero = labels
        if (asked === 0 && held < 0) speak(titleFor(0))
      }
      fold?.paint(state, previous)
      if (
        !catching &&
        animate &&
        (state.stage !== previous.stage || Math.abs(state.arrive - previous.arrive) > CUT_SHARE)
      ) {
        glide()
      }
      if (held >= 0 && glideTo() < 0) release()
      // The title of scene 2 follows the stop the reader is at, or is on the way to: a rail jump
      // lands on its state, and only a step of one gains or loses words.
      const target = animate ? glideToStop() : -1
      const wanted = levels[target >= 0 ? target : state.nearest]
      if (wanted !== undefined && wanted !== level) {
        // A glide on to another scene only passes through the title's states: it gains nothing on
        // the way out (the state is kept for when the title is said again).
        if (target >= 0 && glideTo() !== 2) level = wanted
        else follow(wanted)
      }
      publishGuideHeight()
    },
  }
  // The first frame is the guide's own, so that the page's script does not carry it: it paints
  // the place the reader is at and says the scene they are in.
  // A moment frozen at the first stop (`?stage=0&t=0`) would be an empty page: `start` has nothing
  // on it, and a frozen moment has no intro to show. It is title 0 instead, the stop after it. The
  // fix lives here, in the lazy module: the home script has no bytes to spare.
  const first = store.get()
  if (!animate && opening?.t !== undefined && first.stage === 0 && !first.t)
    store.freeze({ kind: "moment", stage: 0, t: opening.t })
  const now = store.get()
  guide.paint(now, now)
  guide.say(now.stage)
  return guide
}
