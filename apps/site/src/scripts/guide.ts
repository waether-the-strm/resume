// The guide's titles and the arrival around them (#207): which title is said, how it arrives
// (a split-flap entrance in the middle, a melt from the corner), and the one number the tour
// writes for the arrival, `--arrive` on <html>. A module of its own: it, and the entrance it pulls
// in, are fetched on the first scroll and not with the home page's script, because the first title
// is several screens away and the performance budget counts that script (scripts/tour.ts loads
// this, and at once when the page starts on or after the first title).
import type { Stage, State } from "@strm/narrative"
import { enter } from "@strm/ui/text-entrance.js"

export interface Guide {
  /** Say the title of this scene (0: none). The one leaving goes first. */
  say(step: Stage): void
  /** The reader's place changed: write `--arrive`, and glide when the scene changed. */
  paint(state: State, previous: State): void
}

/**
 * @param animate false for a moment frozen by the URL: a still, not an arrival, so no entrance
 * and no glide.
 */
export function createGuide(sign: HTMLElement, root: HTMLElement, animate: boolean): Guide {
  /** The reader's arrival, as the last sample said. */
  let latest = 0
  /** What it was before that sample: the title that is leaving stays where it was. */
  let before = 0
  let leaving = 0
  let gliding = 0
  /** The text of each title, read once: while an entrance runs, the element holds it twice. */
  const texts = new Map<HTMLElement, string>()

  function introduce(step: Stage): void {
    const title = sign.querySelector<HTMLElement>(`.step[data-for="${step}"] .title`)
    if (!title) return
    if (!texts.has(title)) texts.set(title, title.textContent ?? "")
    // The title arrives with an entrance when it arrives in the middle. Said again from the
    // corner (the reader came back up), it melts in as the sentences did.
    const arriving = animate && latest > 0
    sign.toggleAttribute("data-melt", !arriving)
    enter(title, texts.get(title) ?? "", { kind: "split-flap", reduced: !arriving })
  }

  return {
    // A title of the guide leaves before the next one arrives (the prototype's 400 ms), or before
    // none is left (back to the equation). While it leaves it stays where it was, in the middle or
    // in its corner, so `how` does not jump to the middle on its own.
    say(step) {
      window.clearTimeout(leaving)
      const from = sign.dataset.step ?? "0"
      const set = () => {
        sign.removeAttribute("data-leaving")
        sign.style.removeProperty("--arrive")
        sign.dataset.step = String(step)
        if (step > 0) introduce(step)
      }
      if (from === String(step)) {
        sign.removeAttribute("data-leaving")
        sign.style.removeProperty("--arrive")
      } else if (from === "0") {
        set()
      } else {
        sign.setAttribute("data-leaving", "")
        sign.style.setProperty("--arrive", before.toFixed(3))
        leaving = window.setTimeout(set, 400)
      }
    },
    // A change of scene moves the guide, the content and the chrome with a short glide, once;
    // between changes they follow the scroll one to one.
    paint(state, previous) {
      before = previous.arrive
      latest = state.arrive
      root.style.setProperty("--arrive", state.arrive.toFixed(3))
      if (animate && state.stage !== previous.stage) {
        root.setAttribute("data-jump", "")
        window.clearTimeout(gliding)
        gliding = window.setTimeout(() => root.removeAttribute("data-jump"), 700)
      }
    },
  }
}
