// The arrow keys in the corner (#235): the `ui-keys` column. They step the tour, light a key when
// the reader presses one (a key, the wheel, a click or a tap), call the first step with a
// breathing down key while the first frame has been still for a while, and fade out while the blob is
// folded to one row (the look), and come back when it unfolds. Their size is the stylesheet's:
// they never take it from the blob. Not `keys.ts`: that one is the keyboard's registry.
import { keyBindings } from "@strm/narrative"
import type { TourPart } from "./types"

/** How long a lit key stays lit after a key press or a wheel tick. */
export const LIT_MS = 220
/** One wheel tick lights the key once per this long, so a trackpad's stream is not a strobe. */
export const WHEEL_GAP_MS = 260
/** The down key calls on the first frame: from here down, it does not. Two numbers, so it does not flicker. */
export const CALL_BELOW = 0.06
export const CALL_ABOVE = 0.08

/** The step a key press makes, from the engine's registry. 0 when the key steps nowhere. */
export function pressedDirection(event: {
  key: string
  shiftKey: boolean
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
}): 1 | -1 | 0 {
  if (event.metaKey || event.ctrlKey || event.altKey) return 0
  for (const binding of keyBindings) {
    if (binding.action.type !== "step") continue
    const hit = binding.keys.find(
      (pattern) =>
        pattern.key === event.key &&
        (pattern.shift === undefined || pattern.shift === event.shiftKey)
    )
    if (hit) return binding.action.direction
  }
  return 0
}

/** Which way a wheel tick goes. Under 4px it is a resting hand, not a turn. */
export function wheelDirection(deltaY: number): 1 | -1 | 0 {
  if (Math.abs(deltaY) < 4) return 0
  return deltaY > 0 ? 1 : -1
}

/** Whether the down key should be calling, given where the page is and whether it was already. */
export function callsAt(position: number, calling: boolean): boolean {
  return position < (calling ? CALL_ABOVE : CALL_BELOW)
}

/** A computed time: `1.4s`, `1400ms`, or anything that does not parse. */
export function cssMilliseconds(value: string): number {
  const trimmed = value.trim()
  const amount = Number.parseFloat(trimmed)
  if (!Number.isFinite(amount)) return 0
  if (trimmed.endsWith("ms")) return amount
  if (trimmed.endsWith("s")) return amount * 1000
  return amount
}

/** `--key-call-wait` is a calc of a custom property. Reading it as a real time resolves it. */
function readWait(element: HTMLElement): number {
  element.style.animationDelay = "var(--key-call-wait)"
  const read = getComputedStyle(element).animationDelay
  element.style.removeProperty("animation-delay")
  return cssMilliseconds(read)
}

export const keycaps: TourPart = ({ store, settle, track }) => {
  const nav = document.querySelector<HTMLElement>(".ui-keys")
  const up = nav?.querySelector<HTMLButtonElement>("[data-step='-1']")
  const down = nav?.querySelector<HTMLButtonElement>("[data-step='1']")
  // A moment frozen by the URL has nothing to step: the keys are not on that page.
  if (!nav || !up || !down || !settle) {
    nav?.remove()
    return
  }
  const stepper = settle
  document.documentElement.setAttribute("data-keys", "")
  nav.hidden = false

  const flash = (key: HTMLElement) => {
    key.classList.remove("is-pressed")
    void key.offsetWidth
    key.classList.add("is-pressed")
    window.setTimeout(() => key.classList.remove("is-pressed"), LIT_MS)
  }
  const keyFor = (direction: 1 | -1) => (direction > 0 ? down : up)

  // The first call, and any later one, stops for good once the reader has used the keys.
  let used = false
  let calling = false
  const setCalling = (on: boolean) => {
    calling = on
    nav.classList.toggle("is-calling", on)
  }
  const use = () => {
    used = true
    setCalling(false)
  }

  const press = (direction: 1 | -1) => {
    use()
    flash(keyFor(direction))
    stepper.step(direction)
  }
  up.addEventListener("click", () => press(-1))
  down.addEventListener("click", () => press(1))

  addEventListener(
    "keydown",
    (event) => {
      const direction = pressedDirection(event)
      if (direction === 0) return
      use()
      flash(keyFor(direction))
    },
    true
  )
  let lastWheel = -Infinity
  addEventListener(
    "wheel",
    (event) => {
      const now = performance.now()
      const direction = wheelDirection(event.deltaY)
      if (direction === 0 || now - lastWheel < WHEEL_GAP_MS) return
      lastWheel = now
      use()
      flash(keyFor(direction))
    },
    { passive: true, capture: true }
  )

  // Nothing above the first stop.
  const first = track.stops[0]
  const atTop = () => store.get().position <= (first ? first.to : 0) + 0.01
  const sync = () => {
    up.disabled = atTop()
    if (calling && !callsAt(store.get().position, true)) setCalling(false)
  }
  store.subscribe(sync)
  sync()

  // The blob folds to one row at the look: the path is walked, the keys fade, and come back
  // when it unfolds.
  const blob = document.querySelector<HTMLElement>(".blob .ui-blob")
  if (blob) {
    const follow = () => nav.classList.toggle("is-away", blob.classList.contains("is-slim"))
    new MutationObserver(follow).observe(blob, { attributes: true, attributeFilter: ["class"] })
    follow()
  }

  // A still first frame: after a pause the down key calls. The pause is a motion role, so under
  // reduced motion it is 0 and the down key never does.
  const wait = readWait(nav)
  if (wait > 0) {
    window.setTimeout(() => {
      if (!used && callsAt(store.get().position, false)) setCalling(true)
    }, wait)
  }
}
