// The opening question (#236): the page asks "How to build a website?" before it says anything
// else. It plays by itself on the first frame: the question flips in, the line about the stars
// rises with a sky behind it, the invitation, then the arrow keys as a podium under it. The first
// input lands it at once; the next one lets it go: the words lift away, the stars gather into the
// cursor in the middle, the keys fly to their corner, the blob and the rail come in, and the tour
// takes its first step. A full scroll back to the very top brings it back, landed.
//
// A module of its own, like the guide's titles: it, its words, its styles and the entrance it pulls
// in are fetched where the intro plays, and not with the home page's script (the performance budget
// counts that script). scripts/tour.ts loads it when the page set `data-intro` before its first
// paint (an inline script in components/Home.astro); the one rule the page keeps for it, styles/
// tour.css, hides the body until this module has the page. Without JavaScript, or under reduced
// motion, `data-intro` is never set and the page is the finished page.
import entranceCss from "@strm/ui/components/entrance.css?inline"
import podiumCss from "@strm/ui/components/keys-podium.css?inline"
import { enter, type Entrance } from "@strm/ui/text-entrance.js"
import { introCopy } from "../i18n/intro"
import introCss from "../styles/intro.css?inline"

type Phase = "playing" | "ready" | "leaving" | "gone"

/** The question, the line about the stars, the invitation: when each begins (ms from the start). */
const QUESTION_AT = 350
const STARS_AT = 2300
const INVITE_AT = 3900
/** The invitation has risen and the keys come in: the intro waits for the reader. */
const READY_AT = 4900
/** The words leave, the stars gather and the keys fly this long; then the tour has the page. */
const LEAVE_MS = 1050
/** One wheel tick or swipe is one gesture; the rest of its inertia is not another. */
const GESTURE_GAP_MS = 450
/** The very top, in px, and how long the page stays there before the intro comes back. */
const TOP = 3
const TOP_WAIT_MS = 220
/** The sky: a few dozen points, fewer on a phone. */
const STARS = 64
const STARS_NARROW = 34
const NARROW_PX = 760

/** The same sequence every time, so the same sky. */
function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function sideKey(side: "left" | "right", path: string): HTMLElement {
  const key = document.createElement("span")
  key.className = `ui-keys__key ui-keys__key--${side}`
  key.setAttribute("aria-hidden", "true")
  key.innerHTML = `<svg viewBox="0 0 6 10"><path d="${path}"></path></svg>`
  return key
}

export function startIntro(): void {
  const html = document.documentElement
  const nav = document.querySelector<HTMLElement>(".ui-keys")
  const up = nav?.querySelector<HTMLButtonElement>(".ui-keys__key--up")
  const down = nav?.querySelector<HTMLButtonElement>(".ui-keys__key--down")
  // The page may have been asked for deep (a restored scroll), or have given up waiting for us.
  if (!nav || !up || !down || !html.hasAttribute("data-intro") || scrollY > TOP) {
    html.removeAttribute("data-intro")
    return
  }

  // The styles come with this module, not with the page.
  const styles = document.createElement("style")
  styles.textContent = entranceCss + podiumCss + introCss
  document.head.append(styles)

  const copy = introCopy(html.lang)
  const root = document.createElement("div")
  root.className = "intro"
  root.setAttribute("aria-live", "polite")
  root.innerHTML =
    '<div class="intro__sky" aria-hidden="true"></div><div class="intro__words">' +
    '<h2 class="intro__question"></h2><p class="intro__line"></p><p class="intro__line intro__invite"></p></div>'
  const sky = root.querySelector<HTMLElement>(".intro__sky")
  const [question, starsLine, invite] = [...root.querySelectorAll<HTMLElement>(".intro__words > *")]
  if (!sky || !question || !starsLine || !invite) return

  const random01 = random(7)
  const count = innerWidth < NARROW_PX ? STARS_NARROW : STARS
  for (let i = 0; i < count; i++) {
    const star = document.createElement("i")
    star.className = "intro__star" + (i % 13 === 0 ? " is-accent" : "")
    star.style.cssText =
      `--x:${(random01() * 100).toFixed(2)}vw;--y:${(random01() * 92).toFixed(2)}vh;` +
      `--s:${(1.4 + random01() * 2.2).toFixed(1)}px;--o:${(0.35 + random01() * 0.6).toFixed(2)};` +
      `--d:${Math.round(random01() * 1400)}ms`
    sky.append(star)
  }
  document.body.append(root)

  // The keys: a podium under the invitation where there is a keyboard, the column elsewhere.
  const podium = matchMedia("(pointer: fine) and (min-width: 761px)").matches
  const left = sideKey("left", "M5 1 1 5l4 4")
  const right = sideKey("right", "M1 1l4 4-4 4")
  const standInMiddle = (on: boolean) => {
    nav.classList.toggle("is-podium", on && podium)
    if (on && podium) {
      up.after(left)
      down.after(right)
    } else {
      left.remove()
      right.remove()
    }
  }

  let phase: Phase = "playing"
  const timers: number[] = []
  const entrances: Entrance[] = []

  /** What the page shows for a phase. The keys move between the middle and the corner as one object. */
  const paint = (next: Phase) => {
    if (next === "gone") html.removeAttribute("data-intro")
    else html.setAttribute("data-intro", next)
    standInMiddle(next === "playing" || next === "ready")
  }
  const doc = document as Document & {
    startViewTransition?: (update: () => void) => { finished: Promise<unknown> }
  }
  const show = (next: Phase, fly = false) => {
    if (!fly) return paint(next)
    if (doc.startViewTransition) {
      html.setAttribute("data-fly", "")
      void doc
        .startViewTransition(() => paint(next))
        .finished.finally(() => html.removeAttribute("data-fly"))
    } else {
      // No view transitions: the keys fade out where they were and in where they go.
      nav.classList.add("is-away")
      const ms = parseFloat(getComputedStyle(html).getPropertyValue("--motion-enter")) || 0
      window.setTimeout(() => {
        paint(next)
        nav.classList.remove("is-away")
      }, ms)
    }
  }

  const say = (line: HTMLElement, text: string, kind: "split-flap" | "rise") =>
    entrances.push(enter(line, text, { kind }))
  const at = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms))
  const stop = () => {
    for (const timer of timers) clearTimeout(timer)
    timers.length = 0
    for (const entrance of entrances) entrance.cancel()
    entrances.length = 0
  }
  const landWords = () => {
    question.textContent = copy.question
    starsLine.textContent = copy.stars
    invite.textContent = copy.invite
  }
  const waits = (on: boolean) => {
    nav.classList.toggle("is-waiting", on)
    nav.classList.toggle("is-calling", !on && phase === "ready")
  }

  // It plays by itself.
  root.hidden = false
  nav.classList.remove("is-calling")
  paint("playing")
  waits(true)
  at(QUESTION_AT, () => say(question, copy.question, "split-flap"))
  at(STARS_AT, () => {
    say(starsLine, copy.stars, "rise")
    root.classList.add("has-stars")
  })
  at(INVITE_AT, () => say(invite, copy.invite, "rise"))
  at(READY_AT, () => ready())

  function ready() {
    stop()
    landWords()
    root.classList.add("has-stars")
    phase = "ready"
    show("ready")
    waits(false)
  }

  let leaveTimer = 0
  const leave = () => {
    phase = "leaving"
    root.classList.add("is-leaving")
    nav.classList.remove("is-calling")
    show("leaving", true)
    leaveTimer = window.setTimeout(() => {
      root.hidden = true
      phase = "gone"
      show("gone")
      // The reader's next move is the tour's: the same key press, and the tour takes its first step.
      dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", cancelable: true }))
    }, LEAVE_MS)
  }

  /** Something else moved the page (a scrollbar, a link): the intro lets go without a word. */
  const dismiss = () => {
    stop()
    root.hidden = true
    nav.classList.remove("is-waiting", "is-calling")
    phase = "gone"
    paint("gone")
  }

  // Back at the very top: the question again, landed, the stars out of the cursor, the keys back.
  const back = () => {
    window.clearTimeout(leaveTimer)
    landWords()
    root.hidden = false
    phase = "ready"
    requestAnimationFrame(() => {
      root.classList.remove("is-leaving")
      show("ready", true)
      waits(false)
    })
  }
  /**
   * The intro's place is the track's first stop, the one before title 0: the page rests in the
   * middle of that stop's hold (a few px down, not at 0), so stepping back from title 0 lands
   * inside it. Its hold is read from the track, the same number the engine lays out.
   */
  const track = document.querySelector<HTMLElement>(".track")
  const stage = document.querySelector<HTMLElement>(".stage")
  const hold = Number(
    (JSON.parse(track?.dataset.track ?? "null") as { stops: { hold: number }[] } | null)?.stops[0]
      ?.hold ?? 0
  )
  const atStart = () => scrollY <= Math.max(TOP, hold * (stage?.offsetHeight ?? 0))
  let topTimer = 0
  addEventListener(
    "scroll",
    () => {
      if (phase === "playing" || phase === "ready") {
        if (!atStart()) dismiss()
        return
      }
      if (phase !== "gone") return
      window.clearTimeout(topTimer)
      if (!atStart()) return
      topTimer = window.setTimeout(() => {
        if (phase === "gone" && atStart()) back()
      }, TOP_WAIT_MS)
    },
    { passive: true }
  )

  // One gesture: it lands the intro while it plays, and lets it go once it waits.
  let lastGesture = -Infinity
  const gesture = (direction: 1 | -1, spaced = true) => {
    if (phase === "gone" || phase === "leaving") return
    const now = performance.now()
    if (spaced && now - lastGesture < GESTURE_GAP_MS) return
    lastGesture = now
    const key = direction > 0 ? down : up
    key.classList.remove("is-pressed")
    void key.offsetWidth
    key.classList.add("is-pressed")
    window.setTimeout(() => key.classList.remove("is-pressed"), 220)
    nav.classList.remove("is-calling")
    if (phase === "playing") ready()
    else if (direction > 0) leave()
  }

  const direction = (event: KeyboardEvent): 1 | -1 | 0 => {
    switch (event.key) {
      case "ArrowDown":
      case "PageDown":
      case "Enter":
        return 1
      case "ArrowUp":
      case "PageUp":
      case "Home":
        return -1
      case " ":
        return event.shiftKey ? -1 : 1
      default:
        return 0
    }
  }
  // Capture, ahead of the tour's own keys, wheel and touch: while the intro stands they are its.
  addEventListener(
    "keydown",
    (event) => {
      if (phase === "gone" || event.metaKey || event.ctrlKey || event.altKey) return
      const step = direction(event)
      if (!step) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) gesture(step, false)
    },
    true
  )
  addEventListener(
    "wheel",
    (event) => {
      if (phase === "gone" || event.ctrlKey) return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (Math.abs(event.deltaY) > 4) gesture(event.deltaY > 0 ? 1 : -1)
    },
    { capture: true, passive: false }
  )
  // One finger down is one gesture, however slowly it travels (a slow drag outlasts the gap).
  let touchFrom = 0
  let touchSpent = false
  addEventListener(
    "touchstart",
    (event) => {
      touchFrom = event.touches[0]?.clientY ?? 0
      touchSpent = false
    },
    { capture: true, passive: true }
  )
  addEventListener(
    "touchmove",
    (event) => {
      if (phase === "gone") return
      event.preventDefault()
      const to = event.touches[0]?.clientY ?? 0
      if (touchSpent || Math.abs(touchFrom - to) <= 24) return
      touchSpent = true
      gesture(touchFrom - to > 0 ? 1 : -1)
    },
    { capture: true, passive: false }
  )
  // A tap on the paper, or on a key: the same gesture. The keys' own click steps the tour, which
  // is not what a tap on them means while the intro stands.
  root.addEventListener("click", () => gesture(1))
  nav.addEventListener(
    "click",
    (event) => {
      if (phase === "gone") return
      event.stopImmediatePropagation()
      const key = (event.target as Element).closest("button")
      if (key) gesture(key === up ? -1 : 1, false)
    },
    true
  )
}
