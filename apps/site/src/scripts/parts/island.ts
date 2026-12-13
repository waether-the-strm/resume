// LAB (lab/intro): the arrow keys. While the intro waits they stand in the middle under the
// invitation, drawn as the keyboard's inverted T on a desktop. When the intro goes they fly to
// their place beside the blob, up over down. They light when the reader presses the keys (or
// turns the wheel), so they teach the keys without words, and they can be clicked or tapped.
// Lab switch: island=0 hides them and brings back the mouse hint.
import { introGesture, introPhase, onIntro } from "./intro"
import type { TourPart } from "./types"

const lab = new URLSearchParams(location.search)
export const islandOn = lab.get("island") !== "0"

export const island: TourPart = ({ store, settle, track }) => {
  const el = document.querySelector<HTMLElement>(".island")
  if (!el || !islandOn || !settle) {
    el?.remove()
    return
  }
  document.documentElement.setAttribute("data-island", "")
  const up = el.querySelector<HTMLButtonElement>("[data-step='-1']")!
  const down = el.querySelector<HTMLButtonElement>("[data-step='1']")!
  const blob = document.querySelector<HTMLElement>(".blob .ui-blob")

  // Docked: beside the blob, bottoms aligned. A fixed size (the blob's two rows, from the
  // stylesheet): the blob grows when open and folds at the look; the keys do neither.
  const place = () => {
    if (!blob) return
    const r = blob.getBoundingClientRect()
    el.style.setProperty("--dock-left", `${Math.round(r.right + 8)}px`)
    el.style.setProperty("--dock-bottom", `${Math.round(innerHeight - r.bottom)}px`)
    // The blob folded to one row: the path is walked, the keys have done their job.
    el.classList.toggle("is-done", blob.classList.contains("is-slim") && introPhase() === "gone")
  }
  if (blob) new MutationObserver(place).observe(blob, { attributes: true, attributeFilter: ["class"] })
  if (blob) new ResizeObserver(place).observe(blob)
  addEventListener("resize", place)
  place()
  el.hidden = false

  const flash = (key: HTMLElement) => {
    key.classList.remove("is-pressed")
    void key.offsetWidth
    key.classList.add("is-pressed")
    window.setTimeout(() => key.classList.remove("is-pressed"), 220)
  }
  const press = (direction: 1 | -1) => {
    el.classList.remove("is-calling")
    if (!introGesture(direction)) settle.step(direction)
  }
  up.addEventListener("click", () => press(-1))
  down.addEventListener("click", () => press(1))

  addEventListener(
    "keydown",
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === "ArrowDown" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) flash(down)
      else if (e.key === "ArrowUp" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) flash(up)
      else if (e.key === "ArrowLeft") flash(el.querySelector(".island__key--left")!)
      else if (e.key === "ArrowRight") flash(el.querySelector(".island__key--right")!)
      el.classList.remove("is-calling")
    },
    true
  )
  let lastWheel = 0
  addEventListener(
    "wheel",
    (e) => {
      const now = performance.now()
      if (now - lastWheel < 260 || Math.abs(e.deltaY) < 4) return
      lastWheel = now
      flash(e.deltaY > 0 ? down : up)
      el.classList.remove("is-calling")
    },
    { passive: true, capture: true }
  )

  // Nothing above the first stop once the intro has gone.
  const first = track.stops[0]
  const ends = () => {
    const atTop = store.get().position <= (first ? first.to : 0) + 0.01
    up.disabled = atTop && introPhase() === "gone"
  }
  store.subscribe(ends)

  // Where the keys stand follows the intro: the middle while it waits, the dock after.
  const call = () => {
    if (store.get().position < 0.06) el.classList.add("is-calling")
  }
  const follow = (phase: string) => {
    el.dataset.at = phase === "ready" || phase === "playing" ? "centre" : "dock"
    el.classList.toggle("is-waiting", phase === "playing")
    if (phase === "ready") call()
    if (phase === "leaving") el.classList.remove("is-calling")
    ends()
  }
  onIntro(follow)
  onIntro(() => place())
  follow(introPhase())
  if (introPhase() === "gone") window.setTimeout(call, 1800)
  store.subscribe(() => {
    if (store.get().position > 0.08) el.classList.remove("is-calling")
  })
}
