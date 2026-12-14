// When feedback may appear. The tour ends at the engine's last stop and the card.
// The still page (reduced motion, or a frozen moment) ends at the bottom.
// One full pass sets the flag; nothing before that opens the button.

export type EndSignal = "look-stop" | "card" | "bottom"

export interface EndState {
  /** The live tour is driving the page (`data-tour="on"`). */
  tour: boolean
  lookStop: boolean
  card: boolean
  bottom: boolean
}

/** Strict: the tour needs the last stop and the card. The still page needs the bottom. */
export function reachedEnd(state: EndState): boolean {
  if (state.tour) return state.lookStop && state.card
  return state.bottom
}

/** Milliseconds since the testing session started. Missing or junk stamps count as now. */
export function sessionElapsed(startedAt: string | null, now: number): number {
  const started = Number(startedAt)
  if (!Number.isFinite(started) || started <= 0) return 0
  return Math.max(0, Math.round(now - started))
}

/**
 * The lock's three nudges, then the open. Times are from the moment the burst starts,
 * matching the approved lab (11 Dec 2026): a small nudge at 0.2 s, then two larger
 * ones, and the shackle springing open at 2.3 s as the confetti finishes falling.
 */
export const lockBeats = [
  { at: 200, deg: 3, jit: 0, ms: 420 },
  { at: 850, deg: 7, jit: 0.4, ms: 480 },
  { at: 1550, deg: 12, jit: 0.9, ms: 520 },
] as const

export const LOCK_OPEN_AT = 2300
export const CARD_STAY_MS = 8000
export const CONFETTI_COUNT = 30

export interface Point {
  x: number
  y: number
}

export interface ArrowCurve {
  /** One quadratic, then a two-stroke head along the tangent at the tip. */
  d: string
  start: Point
  control: Point
  tip: Point
}

/**
 * A single curve from the card to the button's top edge. `bend` is the fraction of
 * the chord the control point sits off the straight line (negative bends the other way).
 */
export function arrowCurve(start: Point, tip: Point, bend: number): ArrowCurve {
  const dx = tip.x - start.x
  const dy = tip.y - start.y
  const length = Math.hypot(dx, dy) || 1
  const mid = { x: (start.x + tip.x) / 2, y: (start.y + tip.y) / 2 }
  const control = {
    x: mid.x - (dy / length) * length * bend,
    y: mid.y + (dx / length) * length * bend,
  }
  const tx = tip.x - control.x
  const ty = tip.y - control.y
  const tangent = Math.hypot(tx, ty) || 1
  const ux = tx / tangent
  const uy = ty / tangent
  const head = 9
  const spread = 0.5
  const side = (sign: number): Point => ({
    x: tip.x - head * (ux * Math.cos(sign * spread) - uy * Math.sin(sign * spread)),
    y: tip.y - head * (uy * Math.cos(sign * spread) + ux * Math.sin(sign * spread)),
  })
  const left = side(1)
  const right = side(-1)
  const n = (value: number) => value.toFixed(1)
  const d = `M${n(start.x)},${n(start.y)} Q${n(control.x)},${n(control.y)} ${n(tip.x)},${n(tip.y)} M${n(left.x)},${n(left.y)} L${n(tip.x)},${n(tip.y)} L${n(right.x)},${n(right.y)}`
  return { d, start, control, tip }
}

/** Where the card sits relative to the button: beside it on a wide screen, above it on a phone. */
export function achievementOrigin(
  button: { left: number; top: number; width: number },
  cardWidth: number,
  viewWidth: number,
  phone: boolean
): Point {
  const margin = 16
  const rawX = phone ? margin : button.left - cardWidth - 70
  const rawY = phone ? button.top - 150 : button.top - 120
  const maxX = Math.max(margin, viewWidth - cardWidth - margin)
  return {
    x: Math.round(Math.min(maxX, Math.max(margin, rawX))),
    y: Math.round(Math.max(margin, rawY)),
  }
}

/** The lab leaves the arrowhead this far above the button's top edge, so it stays visible. */
export const ARROW_TIP_GAP = 10

/**
 * The curve's ends. The tip sits just above the button's top edge, in from the
 * left corner. The start leaves the card's right side, or its bottom on a phone.
 * `button.top` is the edge after the arrival spring, not a frame of its scale.
 */
export function arrowEnds(
  card: { left: number; top: number; width: number; height: number; right: number; bottom: number },
  button: { left: number; top: number; width: number },
  phone: boolean
): { start: Point; tip: Point; bend: number } {
  const gap = 8
  const start = phone
    ? { x: card.left + card.width * 0.62, y: card.bottom + gap }
    : { x: card.right + gap, y: card.top + card.height * 0.55 }
  const tip = {
    x: button.left + button.width * (phone ? 0.36 : 0.2),
    y: button.top - ARROW_TIP_GAP,
  }
  return { start, tip, bend: phone ? -0.22 : -0.3 }
}
