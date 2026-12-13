// LAB (lab/intro): the island beside the blob. The arrow keys, drawn: it lights the key the
// reader presses (or the way the wheel turns), so it teaches the keys without words, and its
// two keys can be clicked or tapped, so a touch screen and a mouse can step too.
// Desktop: the inverted T of a keyboard (left and right drawn, not used). Touch: up over down.
// Lab switch: island=0 hides it and brings back the mouse hint.
import { introPhase, onIntro } from "./intro"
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

  // Beside the blob, as tall as the blob.
  const place = () => {
    if (!blob) return
    const r = blob.getBoundingClientRect()
    el.style.setProperty("--island-h", `${Math.round(r.height)}px`)
    el.style.left = `${Math.round(r.right + 8)}px`
    el.style.bottom = `${Math.round(innerHeight - r.bottom)}px`
  }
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
    const gesture = (window as unknown as { __introGesture?: () => void }).__introGesture
    if (introPhase() !== "gone" && direction === 1 && gesture) gesture()
    else settle.step(direction)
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

  // The ends: nothing above the first stop, nothing below the last.
  const last = track.stops.length - 1
  const ends = () => {
    const { position } = store.get()
    const first = track.stops[0]
    const atTop = position <= (first ? first.to : 0) + 0.01 && introPhase() === "gone"
    up.disabled = atTop
    void last
  }
  store.subscribe(ends)
  onIntro(() => ends())
  ends()

  // The call: ▾ breathes once the intro waits (or, without the intro, after a short pause on
  // the first frame), until the reader moves.
  const call = () => {
    if (store.get().position < 0.06) el.classList.add("is-calling")
  }
  onIntro((phase) => {
    if (phase === "ready") call()
    if (phase === "leaving") el.classList.remove("is-calling")
  })
  if (introPhase() === "gone") window.setTimeout(call, 1800)
  store.subscribe(() => {
    if (store.get().position > 0.08) el.classList.remove("is-calling")
  })
}
