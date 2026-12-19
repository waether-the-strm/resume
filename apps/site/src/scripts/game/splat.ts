// The flood as a splat of paint (#317, round 2): an irregular blob grown from the pressed pill,
// with a few droplets thrown just ahead of its front. Pure: a seed and the board in, a shape
// out; the controller draws it as `clip-path: path()` and asks it which words the paint reached.
//
// The edge is a radius made of a few sine harmonics of the angle, each with a seeded phase.
// Low harmonics (3, 4, 5) give broad lobes; high ones (9, 11, 13) give a splash's fingers;
// `splatSplash` blends the two. Each harmonic breathes a little over time (`splatWobble`), so the
// edge moves while it grows. The base radius is chosen so that even the deepest dent of the edge
// is past the farthest corner when the growth ends: at k = 1 the view is covered.

import { scaleOf, type Juice } from "./params.ts"
import { seeded } from "./sim.ts"

export type SplatLook = Pick<
  Juice,
  "splatLumps" | "splatSplash" | "splatWobble" | "splatDrops" | "splatDrop"
>

interface Harmonic {
  /** Lobes around the edge. */
  n: number
  /** Share of the radius. */
  amp: number
  phase: number
  /** How fast it breathes, in Hz, and where. */
  hz: number
  beat: number
}

interface Drop {
  angle: number
  /** How far ahead of the front it lands, as a share of the front's radius then. */
  lead: number
  /** The growth (0 to 1) at which it lands. */
  at: number
  /** Its radius in px. */
  r: number
}

export interface Splat {
  cx: number
  cy: number
  /** The base radius at the end of the growth: past every corner, dents included. */
  full: number
  harmonics: Harmonic[]
  drops: Drop[]
  wobble: number
}

const BROAD = [3, 4, 5]
const SHARP = [9, 11, 13]
/** A droplet takes this share of the growth to swell to its size once it lands. */
const DROP_SWELL = 0.08
/** The ease of the growth: fast out of the pill, slowing as it reaches the edges. */
export const ease = (k: number): number => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3

export function makeSplat(
  cx: number,
  cy: number,
  width: number,
  height: number,
  seed: number,
  look: SplatLook
): Splat {
  const random = seeded(seed)
  const far = Math.max(
    Math.hypot(cx, cy),
    Math.hypot(width - cx, cy),
    Math.hypot(cx, height - cy),
    Math.hypot(width - cx, height - cy)
  )
  const splash = Math.min(1, Math.max(0, look.splatSplash))
  const wobble = Math.max(0, look.splatWobble)
  // The lumps are shared out: the broad lobes take what the splash leaves, the fingers the rest,
  // each set falling off with its number so the edge stays one shape.
  const harmonics: Harmonic[] = []
  const share = (set: number[], total: number): void => {
    const weights = set.map((_, i) => 1 / (i + 1))
    const sum = weights.reduce((a, b) => a + b, 0)
    set.forEach((n, i) => {
      const amp = (total * (weights[i] ?? 0)) / sum
      if (amp <= 0) return
      harmonics.push({
        n,
        amp,
        phase: random() * Math.PI * 2,
        hz: 0.8 + random() * 1.4,
        beat: random() * Math.PI * 2,
      })
    })
  }
  share(BROAD, look.splatLumps * (1 - splash * 0.6))
  share(SHARP, look.splatLumps * splash * 0.6)
  const dent = harmonics.reduce((sum, h) => sum + h.amp * (1 + wobble), 0)
  const full = (far / Math.max(0.2, 1 - dent)) * 1.02
  const unit = scaleOf(width, height)
  const drops: Drop[] = Array.from({ length: Math.max(0, Math.round(look.splatDrops)) }, () => ({
    angle: random() * Math.PI * 2,
    lead: 0.08 + random() * 0.22,
    at: 0.06 + random() * 0.55,
    r: unit * look.splatDrop * (0.35 + random() * 0.65),
  }))
  return { cx, cy, full, harmonics, drops, wobble }
}

/** The front's base radius at growth `k` (0 to 1). */
export const frontOf = (s: Splat, k: number): number => s.full * ease(k)

/** The edge's radius in the direction `angle`, at growth `k` and `t` seconds. */
export function radiusAt(s: Splat, angle: number, k: number, t: number): number {
  let lumps = 0
  for (const h of s.harmonics) {
    const breathe = 1 + s.wobble * Math.sin(2 * Math.PI * h.hz * t + h.beat)
    lumps += h.amp * breathe * Math.sin(h.n * angle + h.phase)
  }
  return frontOf(s, k) * (1 + lumps)
}

/** Each droplet that has landed by `k`: its centre and its radius now. */
export function dropsAt(s: Splat, k: number): { x: number; y: number; r: number }[] {
  const out: { x: number; y: number; r: number }[] = []
  for (const d of s.drops) {
    if (k < d.at) continue
    const swell = Math.min(1, (k - d.at) / DROP_SWELL)
    const dist = frontOf(s, d.at) * (1 + d.lead)
    out.push({
      x: s.cx + Math.cos(d.angle) * dist,
      y: s.cy + Math.sin(d.angle) * dist,
      r: d.r * ease(swell),
    })
  }
  return out
}

/** Whether the paint covers a point: inside the edge, or inside a droplet. */
export function covers(s: Splat, x: number, y: number, k: number, t: number): boolean {
  const dx = x - s.cx
  const dy = y - s.cy
  if (Math.hypot(dx, dy) <= radiusAt(s, Math.atan2(dy, dx), k, t)) return true
  return dropsAt(s, k).some((d) => Math.hypot(x - d.x, y - d.y) <= d.r)
}

const f = (n: number): string => (Math.round(n * 10) / 10).toString()

/**
 * The splat as path data, in the board's pixels: the edge as one smooth closed curve (through
 * `points` points, Catmull-Rom turned into cubic Bezier curves), then each droplet as a circle. Every
 * part turns the same way, so under the default fill rule they paint as one.
 */
export function splatPath(s: Splat, k: number, t: number, points = 64): string {
  if (frontOf(s, k) < 0.5) return "M0 0Z"
  const pts: [number, number][] = []
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2
    const r = Math.max(0, radiusAt(s, a, k, t))
    pts.push([s.cx + Math.cos(a) * r, s.cy + Math.sin(a) * r])
  }
  const at = (i: number): [number, number] => pts[(i + points) % points] ?? [s.cx, s.cy]
  const [x0, y0] = at(0)
  let d = `M${f(x0)} ${f(y0)}`
  for (let i = 0; i < points; i++) {
    const [ax, ay] = at(i - 1)
    const [bx, by] = at(i)
    const [cx, cy] = at(i + 1)
    const [ex, ey] = at(i + 2)
    d += `C${f(bx + (cx - ax) / 6)} ${f(by + (cy - ay) / 6)} ${f(cx - (ex - bx) / 6)} ${f(cy - (ey - by) / 6)} ${f(cx)} ${f(cy)}`
  }
  d += "Z"
  for (const drop of dropsAt(s, k)) {
    if (drop.r < 0.5) continue
    // Clockwise on screen (sweep 1), like the edge.
    d += `M${f(drop.x - drop.r)} ${f(drop.y)}a${f(drop.r)} ${f(drop.r)} 0 1 1 ${f(drop.r * 2)} 0a${f(drop.r)} ${f(drop.r)} 0 1 1 ${f(-drop.r * 2)} 0Z`
  }
  return d
}
