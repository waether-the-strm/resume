// LAB (lab/intro): the opening question. Plays by itself on the first frame: the question
// flips in, the stars and the line rise, then the invitation. The first input while it plays
// lands it at once; the first input after that lets it go: the stars fall into the cursor,
// the words lift away, and the tour takes its first step.
//
// Lab switches in the address: intro=0 (today's start), entrance=rise, stars=0.
import { enter } from "@strm/ui/text-entrance.js"
import type { TourPart } from "./types"

const lab = new URLSearchParams(location.search)
export const introOn = lab.get("intro") !== "0"

type Phase = "playing" | "ready" | "leaving" | "gone"
const listeners = new Set<(phase: Phase) => void>()
/** The island listens: it shows itself, and pulses, when the intro is ready. */
export function onIntro(listener: (phase: Phase) => void): void {
  listeners.add(listener)
}
let phase: Phase = introOn ? "playing" : "gone"
export const introPhase = () => phase
function set(next: Phase): void {
  phase = next
  if (next === "gone") document.documentElement.removeAttribute("data-intro")
  else document.documentElement.setAttribute("data-intro", next)
  for (const listener of listeners) listener(next)
}

function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

export const intro: TourPart = ({ store, settle }) => {
  const root = document.querySelector<HTMLElement>(".intro")
  if (!root || !settle || !introOn || store.get().position > 0.001) {
    set("gone")
    return
  }
  const reduced = document.documentElement.getAttribute("data-motion") === "reduced" ||
    (document.documentElement.getAttribute("data-motion") !== "full" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches)
  const flap = lab.get("entrance") !== "rise"
  const stars = lab.get("stars") !== "0"

  const question = root.querySelector<HTMLElement>(".intro__question")!
  const starsLine = root.querySelector<HTMLElement>(".intro__stars")!
  const invite = root.querySelector<HTMLElement>(".intro__invite")!
  const sky = root.querySelector<HTMLElement>(".intro__sky")!

  // The sky: a few dozen points, the same every time.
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
  at(flap ? 5000 : 4200, () => set("ready"))

  const land = () => {
    for (const t of timers) clearTimeout(t)
    for (const el of [question, starsLine, invite]) {
      if (!el.textContent) el.textContent = el.dataset.text ?? ""
    }
    for (const r of running) r.cancel()
    if (stars) root.classList.add("has-stars")
    set("ready")
  }

  const leave = () => {
    set("leaving")
    root.classList.add("is-leaving")
    removeEventListener("keydown", onKey, true)
    removeEventListener("wheel", onWheel, true)
    removeEventListener("touchmove", onTouch, true)
    window.setTimeout(
      () => {
        root.hidden = true
        set("gone")
        settle.step(1)
      },
      reduced ? 0 : 1050
    )
  }

  /** One gesture: lands the intro while it plays, lets it go once it waits. */
  let lastGesture = 0
  const gesture = () => {
    const now = performance.now()
    if (now - lastGesture < 450) return
    lastGesture = now
    if (phase === "playing") land()
    else if (phase === "ready") leave()
  }
  const forward = new Set(["ArrowDown", "PageDown", " ", "Enter", "ArrowRight"])
  const onKey = (event: KeyboardEvent) => {
    if (phase === "leaving" || phase === "gone") return
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (!forward.has(event.key) && event.key !== "Escape") return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.key === "Escape") {
      if (phase === "playing") land()
      else leave()
      return
    }
    gesture()
  }
  const onWheel = (event: WheelEvent) => {
    if (phase === "gone") return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.deltaY > 4) gesture()
  }
  let touchY = 0
  const onTouchStart = (event: TouchEvent) => {
    touchY = event.touches[0]?.clientY ?? 0
  }
  const onTouch = (event: TouchEvent) => {
    if (phase === "gone") return
    event.preventDefault()
    const y = event.touches[0]?.clientY ?? 0
    if (touchY - y > 24) gesture()
  }
  addEventListener("keydown", onKey, true)
  addEventListener("wheel", onWheel, { capture: true, passive: false })
  addEventListener("touchstart", onTouchStart, { capture: true, passive: true })
  addEventListener("touchmove", onTouch, { capture: true, passive: false })
  root.addEventListener("click", gesture)
  /** The island's ▾ is the same gesture. */
  ;(window as unknown as { __introGesture?: () => void }).__introGesture = gesture
}
