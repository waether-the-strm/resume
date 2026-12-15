// The arrow keys in the corner (#235): the `ui-keys` column. They step the tour, light a key when
// the reader presses one (a key, the wheel, a click or a tap), call the first step with a
// breathing down key while the first frame has been still for a while, and fade out while the blob is
// folded to one row (the look), and come back when it unfolds (`blob.ts` toggles `is-away`). Their size is the stylesheet's:
// they never take it from the blob. Not `keys.ts`: that one is the keyboard's registry.
import { keyBindings } from "@strm/narrative"
import type { TourPart } from "./types"

/** How long a lit key stays lit after a key press or a wheel tick. */
export const LIT_MS = 220
/** One wheel tick lights the key once per this long, so a trackpad's stream is not a strobe. */
export const WHEEL_GAP_MS = 260
/** How long after a wheel tick the page is asked whether it moved. */
export const WHEEL_SETTLE_MS = 90
/** The down key calls on the first frame: from here down, it does not. Two numbers, so it does not flicker. */
export const CALL_BELOW = 0.06
export const CALL_ABOVE = 0.08

/** The step a key press makes, from the engine's registry. 0 when the key steps nowhere. A chord never
 * gets here: the registry does not use it, so the event is not prevented. */
export function pressedDirection(event: { key: string; shiftKey: boolean }): 1 | -1 | 0 {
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

export const keycaps: TourPart = ({ store, settle, track }) => {
  const group = document.querySelector<HTMLElement>(".ui-keys")
  const [up, down] = (group?.children ?? []) as unknown as HTMLButtonElement[]
  // A moment frozen by the URL has nothing to step: the keys are not on that page.
  if (!group || !up || !down || !settle) {
    group?.remove()
    return
  }
  const stepper = settle
  const root = document.documentElement
  root.setAttribute("data-keys", "")
  group.hidden = false
  // The blob glides when the keys go and come back (Keys.astro, #262), not when they first arrive:
  // the glide is switched on after the first frame, so the page opens with the blob in its place.
  requestAnimationFrame(() => requestAnimationFrame(() => root.setAttribute("data-keys-glide", "")))

  const flash = (key: HTMLElement) => {
    key.classList.remove("is-pressed")
    void key.offsetWidth
    key.classList.add("is-pressed")
    window.setTimeout(() => key.classList.remove("is-pressed"), LIT_MS)
  }

  // The call stops for good once the reader has used the keys.
  const setCalling = (on: boolean) => group.classList.toggle("is-calling", on)

  const light = (direction: 1 | -1) => {
    setCalling(false)
    flash(direction > 0 ? down : up)
  }
  const press = (direction: 1 | -1) => {
    light(direction)
    stepper.step(direction)
  }
  up.addEventListener("click", () => press(-1))
  down.addEventListener("click", () => press(1))

  // Bubble phase, after `keys` (it starts first): a key lights only when the registry used it
  // and called `preventDefault`. Typing in a field, or a key on a link, lights nothing.
  addEventListener("keydown", (event) => {
    if (!event.defaultPrevented) return
    const direction = pressedDirection(event)
    if (direction !== 0) light(direction)
  })
  let lastWheel = -Infinity
  addEventListener(
    "wheel",
    (event) => {
      const now = performance.now()
      const direction = wheelDirection(event.deltaY)
      if (direction === 0 || now - lastWheel < WHEEL_GAP_MS) return
      lastWheel = now
      // Lit only if the page moved: a turn over an overlay that scrolls on its own, or at the
      // end of the page, moves nothing and lights nothing.
      const from = scrollY
      window.setTimeout(() => scrollY !== from && light(direction), WHEEL_SETTLE_MS)
    },
    { passive: true, capture: true }
  )

  // Nothing above the first stop.
  const first = track.stops[0]
  const atTop = () => store.get().position <= (first ? first.to : 0) + 0.01
  const sync = () => {
    up.disabled = atTop()
    if (group.classList.contains("is-calling") && !callsAt(store.get().position, true))
      setCalling(false)
  }
  store.subscribe(sync)
  sync()

  // A still first frame: the down key calls. The pause before it breathes is the stylesheet's
  // `--key-call-wait`, a motion role: under reduced motion the call has no time and shows nothing.
  setCalling(callsAt(store.get().position, false))
}
