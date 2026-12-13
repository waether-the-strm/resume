// Text entrances: how a short title arrives. Two kinds, both for a line of a few words.
//
//   split-flap  each letter flips through a few random glyphs and lands, left to right (an
//               airport board). Best in the mono face; any face keeps its width, because each
//               letter's final glyph is laid out (hidden) while the flipping one overlays it.
//   rise        the words come up from a slight blur and half a line below, one after another.
//
//   const entrance = enter(element, "First, only words.", { kind: "split-flap" })
//   entrance.cancel() // lands on the final text at once
//
// No dependency, no knowledge of the site. Markup, classes and looks: components/entrance.css.
//
// Accessibility: while it runs the element holds the final text once, visually hidden, for
// assistive technology, and the animated glyphs in an `aria-hidden` copy. When it ends (or is
// cancelled) the element holds nothing but the final text node.
//
// Reduced motion: the final text at once, nothing animated. `data-motion="reduced"` on <html>,
// or the system setting unless `data-motion="full"`, as in the token profile (semantic.css).
//
// A new `enter` on the same element cancels the one in flight, so a title that arrives while
// another is still flipping simply replaces it. One call is one arrival: nothing repeats.

/**
 * Timings, in milliseconds. These are the rhythm of the entrance, not the duration of a state
 * change, so they are constants of the module (the rise takes its own durations from the
 * `--entrance-*` tokens, which the reduced profile zeroes).
 */
export const TIMING = {
  flap: {
    /** Between the start of one letter and the next. */
    stagger: 28,
    /** Fewest and most random glyphs a letter shows before it lands. */
    flipsMin: 4,
    flipsMax: 8,
    /** Between two flips of one letter. */
    step: 55,
    /** One flip's vertical flap. */
    flap: 70,
  },
}

/** The glyphs a flipping letter passes through. */
export const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"

/** What the vertical flap looks like: squashed and raised, then flat. */
const FLAP_FRAMES = [
  { transform: "scaleY(0.35) translateY(-0.12em)", opacity: 0.55 },
  { transform: "scaleY(1) translateY(0)", opacity: 1 },
]

/** The entrance running on each element, so a new one can cancel it. */
const running = new WeakMap()

/** Does the reader want no motion? The same rule as the token profile. */
export function reducedMotion(doc = globalThis.document) {
  const mode = doc?.documentElement?.getAttribute?.("data-motion")
  if (mode === "reduced") return true
  if (mode === "full") return false
  const query = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")
  return Boolean(query?.matches)
}

/**
 * Plays an entrance of `text` in `element`.
 *
 * @param {HTMLElement} element
 * @param {string} text the final text
 * @param {{
 *   kind?: "split-flap" | "rise",
 *   reduced?: boolean,
 *   random?: () => number,
 *   timers?: { setTimeout(callback: () => void, ms: number): unknown, clearTimeout(id: unknown): void },
 *   onDone?: () => void,
 * }} [options] `reduced` and `random` and `timers` exist for tests; the defaults are the page's.
 * @returns {{ cancel(): void, readonly running: boolean }}
 */
export function enter(element, text, options = {}) {
  running.get(element)?.cancel()

  const doc = element.ownerDocument
  const kind = options.kind ?? "split-flap"
  // `reduced` can only add reduction: it never forces motion on over the reader's setting.
  const reduced = options.reduced === true || reducedMotion(doc)
  const random = options.random ?? Math.random
  const timers = options.timers ?? {
    setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
    clearTimeout: (id) => globalThis.clearTimeout(id),
  }

  let live = true
  const pending = []
  const entrance = {
    cancel() {
      if (!live) return
      finish(false)
    },
    get running() {
      return live
    },
  }

  /** Lands on the final text: only a text node left in the element. */
  function finish(natural) {
    live = false
    for (const id of pending) timers.clearTimeout(id)
    pending.length = 0
    if (running.get(element) === entrance) running.delete(element)
    element.replaceChildren(doc.createTextNode(text))
    if (natural) options.onDone?.()
  }

  if (reduced || text.trim() === "") {
    finish(true)
    return entrance
  }
  running.set(element, entrance)

  // The final text, once, for assistive technology; the animated copy is hidden from it.
  const sr = doc.createElement("span")
  sr.className = "ui-entrance__text"
  sr.textContent = text
  const visual = doc.createElement("span")
  visual.className = `ui-entrance__visual is-${kind}`
  visual.setAttribute("aria-hidden", "true")
  element.replaceChildren(sr, visual)

  const words = text.split(" ")

  if (kind === "rise") {
    words.forEach((word, index) => {
      const span = doc.createElement("span")
      span.className = "ui-entrance__word"
      span.style.setProperty("--i", String(index))
      span.textContent = word
      if (index > 0) visual.append(doc.createTextNode(" "))
      visual.append(span)
    })
    // The animation is CSS, timed by tokens; the element is plain text again when the last
    // word has finished. (The delays and durations are the tokens; this only has to wait.)
    const final = String(words.length - 1)
    const done = (event) => {
      const word = event.target
      if (word.className !== "ui-entrance__word" || word.style.getPropertyValue("--i") !== final)
        return
      visual.removeEventListener?.("animationend", done)
      if (live) finish(true)
    }
    visual.addEventListener?.("animationend", done)
    // Without the event (reduced motion at the CSS level, a hidden tab) a timer lands it.
    pending.push(timers.setTimeout(() => live && finish(true), riseBudget(words.length)))
    return entrance
  }

  // split-flap
  const f = TIMING.flap
  let index = 0
  let last = 0
  words.forEach((word, w) => {
    if (w > 0) visual.append(doc.createTextNode(" "))
    const holder = doc.createElement("span")
    holder.className = "ui-entrance__word"
    for (const char of word) {
      const slot = doc.createElement("span")
      slot.className = "ui-entrance__ch"
      const fixed = doc.createElement("span")
      fixed.className = "ui-entrance__slot"
      fixed.textContent = char
      const flip = doc.createElement("span")
      flip.className = "ui-entrance__flip"
      flip.textContent = "·"
      slot.append(fixed, flip)
      holder.append(slot)

      const flips = f.flipsMin + Math.floor(random() * (f.flipsMax - f.flipsMin + 1))
      const start = index * f.stagger
      for (let n = 0; n <= flips; n++) {
        const at = start + n * f.step
        last = Math.max(last, at)
        pending.push(
          timers.setTimeout(() => {
            if (!live) return
            if (n === flips) {
              slot.className = "ui-entrance__ch is-landed"
              flip.remove?.()
              return
            }
            flip.textContent = GLYPHS[Math.floor(random() * GLYPHS.length)]
            flip.animate?.(FLAP_FRAMES, {
              duration: f.flap,
              easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
            })
          }, at)
        )
      }
      index++
    }
    visual.append(holder)
  })
  // The last letter has landed: plain text again.
  pending.push(timers.setTimeout(() => live && finish(true), last + f.flap))
  return entrance
}

/**
 * A ceiling for the rise, in ms: the animation's own end (`animationend`) ends it, this only
 * covers an event that never comes. Generous on purpose, so a slowed animation clock (devtools,
 * a review at 0.1x) is not cut short; the cost of waiting is a hidden duplicate for a few seconds.
 */
function riseBudget(words) {
  return 6000 + words * 85
}
