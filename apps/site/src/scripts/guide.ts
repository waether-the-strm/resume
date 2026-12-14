// The guide's titles and the arrival around them (#207): which title is said, how it arrives
// (a split-flap entrance in the middle, a melt from the corner), and the one number the tour
// writes for the arrival, `--arrive` on <html>. A module of its own: it, and the entrance it pulls
// in (script and styles), are fetched on the first scroll and not with the home page's script,
// because the first title is several screens away and the performance budget counts that script
// (scripts/tour.ts loads this, and at once when the page starts on or after the first title).
import entranceCss from "@strm/ui/components/entrance.css?inline"
import type { Stage, State } from "@strm/narrative"
import { enter } from "@strm/ui/text-entrance.js"

import { startIntro } from "./intro.ts"

export interface Guide {
  /** Say the title of this scene (0: none). The one leaving goes first. */
  say(step: Stage): void
  /** The reader's place changed: write `--arrive`, and glide when it was cut. */
  paint(state: State, previous: State): void
}

// The entrance's styles come with this module and not with the page: only a reader who scrolls
// to the first title needs them (a stylesheet imported here would be bundled into every page).
const styles = document.createElement("style")
styles.textContent = entranceCss
document.head.append(styles)

/** A title leaves this long before the next arrives (the prototype's 400 ms; CSS `melt-out`). */
const LEAVE_MS = 400
/**
 * The hand-over moves over more than this share between two samples: a wheel notch, a key, the
 * settle, not a finger. Scrolling by hand is under it (a finger at 1000 px/s moves about 0.1 of
 * the hand-over a frame), and follows the scroll one to one. A cut glides (`data-jump`).
 */
const CUT_SHARE = 0.15
/** Left on top of the glide's token, so the marker is not taken off in its last frame. */
const GLIDE_SLACK_MS = 60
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
 * @param glideTo the scene a glide (a rail jump) is on its way to, or -1. Only that scene's title
 * is said on the way; the scenes crossed stay silent.
 */
export function createGuide(
  sign: HTMLElement,
  root: HTMLElement,
  animate: boolean,
  glideTo: () => number
): Guide {
  // The opening question (#236) shares this module, so that the page asks for one chunk on its
  // first frame. It starts only where the page set `data-intro` before its first paint.
  startIntro()
  /** The reader's arrival, as the last sample said. */
  let latest = 0
  /** What it was before that sample: the title that is leaving stays where it was. */
  let before = 0
  let stage = 0
  /** The title of this scene waits for the glide to end (a scene crossed, or the glide stopped). */
  let held = -1
  let leaveTo: Stage = 0
  let leaving = 0
  let leaves = false
  let gliding = 0
  let releasing = 0
  /** The text of each title, read once: while an entrance runs, the element holds it twice. */
  const texts = new Map<HTMLElement, string>()

  function introduce(step: Stage): void {
    const title = sign.querySelector<HTMLElement>(`.step[data-for="${step}"] .title`)
    if (!title) return
    if (!texts.has(title)) texts.set(title, title.textContent ?? "")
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

  function set(): void {
    leaves = false
    sign.removeAttribute("data-leaving")
    sign.style.removeProperty("--arrive")
    sign.dataset.step = String(leaveTo)
    if (leaveTo > 0) introduce(leaveTo)
    // The title takes its place from where the leaving one stood: the glide is still to run.
    if (root.hasAttribute("data-jump")) glide()
  }

  function speak(step: Stage): void {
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
    sign.setAttribute("data-leaving", "")
    sign.style.setProperty("--arrive", before.toFixed(3))
    leaving = window.setTimeout(set, LEAVE_MS)
  }

  /** The glide is over (or stopped): the scene the reader is in says its title, if still unsaid. */
  function release(): void {
    window.clearTimeout(releasing)
    const wanted = held
    held = -1
    if (wanted >= 0 && wanted === stage) speak(wanted as Stage)
  }

  return {
    // A title of the guide leaves before the next one arrives, or before none is left (back to
    // the equation). While it leaves it stays where it was, in the middle or in its corner, so
    // `how` does not jump to the middle on its own. On a glide across several scenes (the rail)
    // the scenes crossed say nothing, and the title in the corner leaves at the first of them;
    // the destination speaks as the glide lands.
    say(step) {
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
      speak(step)
    },
    // A change of scene, or a cut in the hand-over, moves the guide, the content and the chrome
    // with a short glide, once; between those they follow the scroll one to one.
    paint(state, previous) {
      before = previous.arrive
      latest = state.arrive
      stage = state.stage
      root.style.setProperty("--arrive", state.arrive.toFixed(3))
      if (
        animate &&
        (state.stage !== previous.stage || Math.abs(state.arrive - previous.arrive) > CUT_SHARE)
      ) {
        glide()
      }
      if (held >= 0 && glideTo() < 0) release()
    },
  }
}
