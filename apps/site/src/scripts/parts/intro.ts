// LAB (lab/intro): the opening question. Plays by itself on the first frame: the question
// flips in, the stars and the line rise, the invitation, then the arrow keys below it. The
// first input while it plays lands it at once; the first input after that lets it go: the
// stars fall into the cursor, the keys fly to their place beside the blob, the tour takes its
// first step. Back at the very top, it comes back, landed.
//
// Lab switches in the address: intro=0 (today's start), entrance=rise, stars=0.
import { enter } from "@strm/ui/text-entrance.js"
import type { TourPart } from "./types"

const lab = new URLSearchParams(location.search)
export const introOn = lab.get("intro") !== "0"

export type Phase = "playing" | "ready" | "leaving" | "gone"
const listeners = new Set<(phase: Phase) => void>()
/** The island listens: it stands in the middle while the intro waits, beside the blob after. */
export function onIntro(listener: (phase: Phase) => void): void {
  listeners.add(listener)
}
let phase: Phase = introOn ? "playing" : "gone"
export const introPhase = () => phase

/** A change of phase that moves things on screen: a view transition where there is one. */
function set(next: Phase, morph = false): void {
  const apply = () => {
    phase = next
    if (next === "gone") document.documentElement.removeAttribute("data-intro")
    else document.documentElement.setAttribute("data-intro", next)
    for (const listener of listeners) listener(next)
  }
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
  if (morph && doc.startViewTransition && !reducedMotion()) doc.startViewTransition(apply)
  else apply()
}

function reducedMotion(): boolean {
  const motion = document.documentElement.getAttribute("data-motion")
  return (
    motion === "reduced" ||
    (motion !== "full" && matchMedia("(prefers-reduced-motion: reduce)").matches)
  )
}

function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

/** The island's ▾ (and ▴ back at the top) is the same gesture as a key or a wheel. */
export let introGesture: (direction: 1 | -1) => boolean = () => false

export const intro: TourPart = ({ store, settle }) => {
  const root = document.querySelector<HTMLElement>(".intro")
  if (!root || !settle || !introOn || store.get().position > 0.001) {
    set("gone")
    return
  }
  const reduced = reducedMotion()
  const flap = lab.get("entrance") !== "rise"
  const stars = lab.get("stars") !== "0"

  const question = root.querySelector<HTMLElement>(".intro__question")!
  const starsLine = root.querySelector<HTMLElement>(".intro__stars")!
  const invite = root.querySelector<HTMLElement>(".intro__invite")!
  const sky = root.querySelector<HTMLElement>(".intro__sky")!

  // The sky: a few dozen points, the same every time. They fall into the cursor.
  if (stars) {
    const r = rand(7)
    const w = innerWidth
    const h = innerHeight
    const count = w < 760 ? 34 : 64
    for (let i = 0; i < count; i++) {
      const s = document.createElement("i")
      s.className = "intro__star" + (i % 13 === 0 ? " is-accent" : "")
      const x = r() * w
      const y = r() * h * 0.92
      s.style.cssText = `left:${x}px;top:${y}px;--s:${(1.4 + r() * 2.2).toFixed(1)}px;--o:${(0.35 + r() * 0.6).toFixed(2)};--d:${Math.round(r() * 1400)}ms;--to-x:${(w / 2 - x).toFixed(0)}px;--to-y:${(h / 2 - y).toFixed(0)}px`
      sky.append(s)
    }
  }

  root.hidden = false
  set("playing")
  const timers: number[] = []
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, reduced ? 0 : ms))
  const running: { cancel(): void }[] = []
  const play = (el: HTMLElement, kind: "split-flap" | "rise") => {
    running.push(enter(el, el.dataset.text ?? "", { kind }))
  }

  at(350, () => play(question, flap ? "split-flap" : "rise"))
  at(flap ? 2300 : 1500, () => {
    play(starsLine, "rise")
    if (stars) root.classList.add("has-stars")
  })
  at(flap ? 3900 : 3100, () => play(invite, "rise"))
  at(flap ? 4900 : 4100, () => set("ready"))

  const landWords = () => {
    for (const el of [question, starsLine, invite]) {
      if (!el.textContent) el.textContent = el.dataset.text ?? ""
    }
  }
  const land = () => {
    for (const t of timers) clearTimeout(t)
    timers.length = 0
    for (const r of running) r.cancel()
    landWords()
    if (stars) root.classList.add("has-stars")
    set("ready")
  }

  let leaveTimer = 0
  const leave = () => {
    root.classList.add("is-leaving")
    set("leaving", true)
    leaveTimer = window.setTimeout(
      () => {
        root.hidden = true
        set("gone")
        settle.step(1)
      },
      reduced ? 0 : 1050
    )
  }

  // Back at the very top: the question again, landed, and the stars come out of the cursor.
  const back = () => {
    window.clearTimeout(leaveTimer)
    landWords()
    root.hidden = false
    // One frame with the stars still gathered in the cursor, then they spread back out.
    requestAnimationFrame(() => {
      root.classList.remove("is-leaving")
      set("ready", true)
    })
  }
  let topTimer = 0
  store.subscribe(() => {
    if (phase !== "gone") return
    window.clearTimeout(topTimer)
    if (store.get().position > 0.004) return
    topTimer = window.setTimeout(() => {
      if (phase === "gone" && store.get().position <= 0.004) back()
    }, 220)
  })

  /** One gesture: lands the intro while it plays, lets it go once it waits. */
  let lastGesture = 0
  const gesture = (direction: 1 | -1): boolean => {
    if (phase === "gone" || phase === "leaving") return false
    const now = performance.now()
    if (now - lastGesture < 450) return true
    lastGesture = now
    if (phase === "playing") land()
    else if (direction === 1) leave()
    return true
  }
  introGesture = gesture

  const forward = new Set(["ArrowDown", "PageDown", " ", "Enter"])
  const backward = new Set(["ArrowUp", "PageUp", "Home"])
  addEventListener(
    "keydown",
    (event) => {
      if (phase === "gone" || event.metaKey || event.ctrlKey || event.altKey) return
      if (phase === "leaving") {
        event.preventDefault()
        event.stopImmediatePropagation()
        return
      }
      const dir = forward.has(event.key) ? 1 : backward.has(event.key) ? -1 : 0
      if (!dir && event.key !== "Escape") return
      event.preventDefault()
      event.stopImmediatePropagation()
      gesture(event.key === "Escape" ? 1 : (dir as 1 | -1))
    },
    true
  )
  addEventListener(
    "wheel",
    (event) => {
      if (phase === "gone") return
      event.preventDefault()
      event.stopImmediatePropagation()
      if (Math.abs(event.deltaY) > 4) gesture(event.deltaY > 0 ? 1 : -1)
    },
    { capture: true, passive: false }
  )
  let touchY = 0
  addEventListener("touchstart", (e) => (touchY = e.touches[0]?.clientY ?? 0), {
    capture: true,
    passive: true,
  })
  addEventListener(
    "touchmove",
    (event) => {
      if (phase === "gone") return
      event.preventDefault()
      const y = event.touches[0]?.clientY ?? 0
      if (Math.abs(touchY - y) > 24) gesture(touchY - y > 0 ? 1 : -1)
    },
    { capture: true, passive: false }
  )
  root.addEventListener("click", () => gesture(1))
}
