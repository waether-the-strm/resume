// The questions of scene 0 as sentences, and their fold into signs (#237). The page's finished
// state is the signs (`what?`, `why?`, `who?`) with their answers; the sentences are the opening
// state of the tour, so everything that makes them lives here, in the guide's module, and the
// page's own script and styles carry none of it. Without this module, without JavaScript, and
// where the tour does not run, the page is the finished state.
//
// Markup (components/Equation.astro): each question holds its sign and `.rest`, what follows the
// sign in the sentence; each answer holds `.a-s` (the sentence's answer, only where the language
// has one) and `.a-n` (the sign's answer). The parts of the state that is not shown are `hidden`.
import { defaultThresholds, phaseOf, type State } from "@strm/narrative"
import foldCss from "../styles/equation-fold.css?inline"

/** `how?` appears: from this phase of the scene on the questions are signs. */
const SIGNS_FROM = 9

export interface Fold {
  /** The reader's place changed: the sentences fold into signs, or unfold, at the crossing. */
  paint(state: State, previous: State): void
}

/** @param animate false for a moment frozen by the URL: a still, so no fold. */
export function createFold(root: HTMLElement, animate: boolean): Fold | null {
  const rows = [...root.querySelectorAll<HTMLElement>(".above .row")]
  if (rows.length === 0) return null
  const parts = rows.map((row) => ({
    question: row.querySelector<HTMLElement>(".q")!,
    rest: row.querySelector<HTMLElement>(".rest")!,
    sentence: row.querySelector<HTMLElement>(".a-s"),
    sign: row.querySelector<HTMLElement>(".a-n")!,
  }))
  const styles = document.createElement("style")
  styles.textContent = foldCss
  document.head.append(styles)

  let sentences: boolean | null = null
  const html = document.documentElement

  /** The state, at once. */
  const show = (on: boolean) => {
    root.toggleAttribute("data-sentences", on)
    for (const part of parts) {
      part.rest.hidden = !on
      if (part.sentence) part.sentence.hidden = !on
      part.sign.hidden = on && part.sentence !== null
    }
  }

  /** The same, and the three questions fly between their two shapes (View Transitions). */
  const fold = (on: boolean) => {
    const doc = document as Document & {
      startViewTransition?: (update: () => void) => { finished: Promise<unknown> }
    }
    if (!doc.startViewTransition) return show(on)
    parts.forEach((part, index) => (part.question.style.viewTransitionName = `eq-q-${index}`))
    html.setAttribute("data-fold", "")
    void doc
      .startViewTransition(() => show(on))
      .finished.finally(() => {
        html.removeAttribute("data-fold")
        for (const part of parts) part.question.style.removeProperty("view-transition-name")
      })
  }

  return {
    paint(state, previous) {
      const on = state.stage === 0 && phaseOf(defaultThresholds, state.t) < SIGNS_FROM
      if (on === sentences) return
      const first = sentences === null
      sentences = on
      // Only a crossing inside scene 0 is seen: a jump from another scene lands on the state, and
      // the scene's own transition is the only one running.
      const seen = animate && !first && previous.stage === 0 && state.stage === 0
      if (seen && !matchMedia("(prefers-reduced-motion: reduce)").matches) fold(on)
      else show(on)
    },
  }
}
