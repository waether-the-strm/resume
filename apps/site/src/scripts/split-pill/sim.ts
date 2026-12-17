// The motion of the pill that splits, worked out ahead of time. Pure: geometry and settings in,
// a list of frames out. No DOM, no clock, no randomness, so the same settings always give the
// same motion, the moment of the snap is known before anything moves (the sound is scheduled
// from it), and any frame can be shown on its own (the lab's scrubber). Merging is the same
// frames played backwards.
//
// The model. The pill is two bodies joined by a neck. Each body is a capsule between its outer
// edge and its inner base, the point where its straight sides end. While the two are joined,
// the neck runs from one inner base to the other and thins as it gets longer. When it has
// thinned to a thread it snaps: each body is left with a torn end, which springs back into a
// round cap while the body springs back to where its button rests.
//
// The neck is one band, or several: with more than one strand it is a sheet of them, like the
// cheese between two slices of pizza. Holes open between the strands and lengthen with the
// pull; each strand thins on its own and lets go at its own moment, and the last one is the
// snap. A strand that has let go is two stubs, which draw back into the
// bodies.
//
// On top of that the bodies swell (their straight edges bow out or in), and from the snap a
// wave runs out along both of them. Those two are not shapes of their own: they are numbers in
// the frame, and shape.ts bends the outline by them.
//
// Units are CSS pixels and seconds. x runs from the centre of the one pill, to the right.
//
// The column. Where the pair stands one above the other (a phone), the split runs along the
// vertical axis. That is not the row turned round: the bodies are still horizontal capsules, and
// the neck joins their long flat edges, so it is a wide sheet of strands from the start. The
// same model runs with its axis turned: "along" is then y, down, and "across" is x, and each
// body has a width of its own, since the one pill is narrower than the two it becomes. The
// fields keep their names: l0 and cl are the upper body's top and its flat lower edge, cr and r1
// the lower body's flat upper edge and its bottom, h and h2 half the width of each.
//
// A column can tear from the middle of the pair, both halves leaving it alike, or hang from the
// top: the pill rests where the upper pill does (the page puts it there), the upper half stays
// and the lower one drops away. Either way the upper half's own pull can be shifted: dragged
// down by the lower half before the snap, or tearing away upward on energy of its own.

import type { SplitParams } from "./params.ts"

/** A span on the x axis. */
export interface Span {
  x0: number
  x1: number
}

/**
 * What the page measures: the one pill, and the two pills it becomes, as spans along the axis
 * of the split from the centre of the one pill. On a row they are x spans; in a column they are
 * y spans, the left one the upper.
 */
export interface Geometry {
  whole: Span
  left: Span
  right: Span
  /** The pills' height. */
  height: number
  /** "row" when absent. */
  axis?: "row" | "column"
  /** In a column: half the width of each pill. */
  across?: { whole: number; left: number; right: number }
}

/** One strand of the sheet. The two stubs of a torn strand mirror each other. */
export interface StrandFrame {
  /** 1 while the strand holds, 0 once it has let go. */
  joined: number
  /** Half its thickness at the middle, while it holds. */
  w: number
  /** A stub: how far it reaches from the body, half its thickness at its end, and the height
   *  of its end's centre. Only once the strand has let go. */
  d: number
  e: number
  ty: number
  /** How much of its slot the stub's root still fills: 1 as it lets go, 0 when it is gone. */
  root: number
  /** How deep the body's end has caved in behind the stub, in pixels. */
  bite: number
}

/** One moment of the motion. Every field is a number, so two frames can be blended. */
export interface Frame {
  /** 1 while the two bodies are one shape, 0 once the last thread has snapped. */
  joined: number
  /** The outer edge of the left body, and of the right. */
  l0: number
  r1: number
  /** The inner base of the left body, and of the right: where the straight sides end. */
  cl: number
  cr: number
  /** Half the height of the bodies. In a column: half the width of the upper body. */
  h: number
  /** In a column: half the width of the lower body. On a row, the same as h. */
  h2: number
  /** 1 in a column, 0 on a row. Every field is a number, so frames blend. */
  column: number
  /** Half the height of the pills at rest: the radius of their ends. */
  radius: number
  /** Half the thickness of the neck at its middle. Only while joined, with one strand. */
  n: number
  /** The torn end of the left body: how far it reaches past the base, how round it is (0 a
   *  thread, 1 a cap), and half its thickness at the very end. After the snap, one strand. */
  dl: number
  rl: number
  el: number
  /** The same for the right body. */
  dr: number
  rr: number
  er: number
  /** How far the right body has emptied to its line: 0 filled, 1 the quiet pill. */
  quiet: number
  /** The opacity of the one label, and of the two that replace it. */
  one: number
  two: number

  /** How much the bodies' straight edges bow: a share of the height, out when positive. */
  bulge: number
  /** The wave from the snap: its height now, in pixels, the seconds since the snap, and
   *  where the thread let go: on the x axis on a row; across, from the middle, in a column. */
  ripple: number
  since: number
  tear: number

  /** The pull so far: 0 not pulled, 1 the snap. It stays where the snap left it. */
  stretch: number
  /** The sheet of strands: half its height at the middle. Several strands only. */
  nb: number
  /** How far into each body the neck's shoulders start. Several strands only. */
  wall: number
  /** How far each body's flat end has rounded into a cap: 0 to 1. Several strands only. In a
   *  column: how far the corners at the flat edge have rounded. */
  cap: number
  /** The strands, top to bottom. Empty when the neck is one band. */
  strands: StrandFrame[]
}

export interface Timeline {
  frames: Frame[]
  /** Seconds between frames. */
  dt: number
  /** The index of the first frame after the snap. */
  snap: number
  /** The frames at which a strand let go before the snap. */
  pops: number[]
  /** The first frame from which the two pills can be pressed: torn, their words in, and every
   *  edge of both bodies within `readyPx` of where its button rests, for good. The wave and the
   *  jelly may still run under them. */
  ready: number
  /** Seconds from the first frame to the last. */
  duration: number
}

/** Frames per second of the timeline. Playback blends between frames, so this is not the
 *  display's rate. */
export const RATE = 120
/** Steps of the integrator inside one frame. */
const SUBSTEPS = 4
/** The pull is cut off here if the thread never gets thin enough, in seconds. */
const PULL_LIMIT_S = 2.5
/** In a column the wind-up presses the pill this much flatter, as a share of `squeeze`, and
 *  half of `squeeze` wider: a pill is much wider than it is high. */
const COLUMN_SQUEEZE = 0.25
/** The whole motion never runs longer than this, in seconds. */
const LIMIT_S = 6
/** A spring is at rest this close to its target, in pixels, and this slow, in pixels a second. */
const REST_PX = 0.05
const REST_SPEED = 2
/** The same for a spring that is a share and not a length. */
const REST_SHARE = 0.01
const REST_SHARE_SPEED = 0.3
/** A stub's root narrows faster than the stub shortens: this power of the length it has left. */
const ROOT_CURVE = 0.7
/** The wave is over when it is this low, in pixels. */
const REST_RIPPLE_PX = 0.2

interface Spring {
  x: number
  v: number
}

const spring = (x: number): Spring => ({ x, v: 0 })

/** One step of a damped spring towards `target`: semi-implicit Euler. */
function pullTowards(s: Spring, target: number, hz: number, damping: number, dt: number): void {
  const w = 2 * Math.PI * hz
  s.v += (-w * w * (s.x - target) - 2 * damping * w * s.v) * dt
  s.x += s.v * dt
}

const settled = (s: Spring, target: number, near = REST_PX, slow = REST_SPEED): boolean =>
  Math.abs(s.x - target) < near && Math.abs(s.v) < slow

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** 0 to 1 over `length` seconds from `start`, eased at both ends. A length of 0 is a step. */
function ramp(time: number, start: number, length: number): number {
  if (length <= 0) return time >= start ? 1 : 0
  const t = clamp((time - start) / length, 0, 1)
  return t * t * (3 - 2 * t)
}

/**
 * How thick the neck is, as a share of the body, at `stretch` (0 not pulled, 1 about to snap).
 * It falls from 1 to the thread; a higher curve drops sooner and stays thin for longer.
 */
export function neckShare(stretch: number, curve: number, threadShare: number): number {
  const u = clamp(stretch, 0, 1)
  return threadShare + (1 - threadShare) * (1 - u) ** curve
}

/**
 * How far back into a body a shoulder starts. It starts at the base, unless the drop to the
 * neck is steep for the neck's length: a short neck that is already thin would be a notch cut
 * into the pill. Then the start moves back, as far as `room` allows. The least run grows with
 * the root of the drop, as the chord of a circle does with its depth, so a shallow dip is wide
 * and soft and a deep one is not much wider; `spread` scales it. A round cap needs none of
 * this, so the rule fades out as the end rounds off.
 */
export function shoulderRoom(
  spread: number,
  h: number,
  end: number,
  round: number,
  reach: number,
  room: number
): number {
  const drop = Math.max(0, h - end)
  const wanted = spread * Math.sqrt(drop * h) * (1 - clamp(round, 0, 1))
  return clamp(wanted - reach, 0, Math.max(0, room))
}

/** Where strand `index` of `count` sits across a height of `half` each way: its centre. */
export const strandCentre = (index: number, count: number, half: number): number =>
  half * ((2 * index + 1) / count - 1)

/**
 * The share of the pull at which each strand lets go: the first at `first`, the last at 1, the
 * snap. From the edges in, the outer strands go first and the last thread is in the middle,
 * where the one band's would be. From the middle out, the middle goes first and leaves one
 * long hole between the outer strands. Of two strands as far out as each other, the upper
 * goes first.
 */
function breakPoints(count: number, first: number, edgesFirst: boolean): number[] {
  const middle = (count - 1) / 2
  const out = (index: number): number => Math.abs(index - middle)
  const order = Array.from({ length: count }, (_, index) => index).sort(
    (a, b) => (edgesFirst ? out(b) - out(a) : out(a) - out(b)) || a - b
  )
  const points = new Array<number>(count).fill(1)
  order.forEach((index, rank) => {
    points[index] = count === 1 ? 1 : first + ((1 - first) * rank) / (count - 1)
  })
  return points
}

interface Strand {
  joined: boolean
  at: number
  w: number
  d: Spring
  e: Spring
  ty: Spring
  /** How far the stub reached as it let go. */
  from: number
  bite: Spring
}

export function simulate(geometry: Geometry, params: SplitParams): Timeline {
  const { whole, left, right } = geometry
  const r = geometry.height / 2
  const dt = 1 / RATE
  const sub = dt / SUBSTEPS
  const column = geometry.axis === "column"
  // How wide each body is, across the axis: half of it. On a row, half the height.
  const across = (column && geometry.across) || { whole: r, left: r, right: r }

  // Where everything rests once it is two pills. On a row the inner base is where a body's
  // straight sides end, a radius in from its end; in a column it is the flat edge itself.
  const rest = column
    ? { l0: left.x0, cl: left.x1, cr: right.x0, r1: right.x1 }
    : { l0: left.x0, cl: left.x1 - r, cr: right.x0 + r, r1: right.x1 }
  // The neck forms where the gap will be, as long as that is inside the one pill. In a column
  // it forms across the middle of the pill, so a pill that hangs from the top tears in two
  // halves too, and not along its lower edge.
  const middle = column
    ? (whole.x0 + whole.x1) / 2
    : clamp((left.x1 + right.x0) / 2, whole.x0 + r, whole.x1 - r)
  // How far past its rest each body is pulled. In a column the upper one has a pull of its own:
  // none when it hangs, and shifted by the balance. Below 0 the lower body drags it down, and
  // goes as much further itself, so the neck still stretches as far. Above 0 the upper body
  // tears away upward as well, and the neck reaches its length, and snaps, sooner.
  const pull = column ? params.columnPull : params.pull
  const upperOwn = column && params.columnHang >= 0.5 ? 0 : pull
  const balance = column ? params.columnBalance * pull : 0
  const upperPull = upperOwn + balance
  const lowerPull = pull + Math.max(0, -balance)

  const l0 = spring(whole.x0)
  const cl = spring(middle)
  const cr = spring(middle)
  const r1 = spring(whole.x1)
  const h = spring(across.whole)
  const h2 = spring(across.whole)
  const dl = spring(0)
  const rl = spring(0)
  const el = spring(0)
  const dr = spring(0)
  const rr = spring(0)
  const er = spring(0)
  const bulge = spring(0)
  const wall = spring(0)
  const cap = spring(0)

  const count = Math.max(1, Math.round(params.strands))
  // A column's neck is always a sheet, even of one strand: it joins two flat edges.
  const sheet = column || count > 1
  const strands: Strand[] = sheet
    ? breakPoints(count, params.cheeseFirst, params.edgesFirst >= 0.5).map((at) => ({
        joined: true,
        at,
        w: across.whole / count,
        d: spring(0),
        e: spring(0),
        ty: spring(0),
        from: 1,
        bite: spring(0),
      }))
    : []

  // The neck's length at the end of the full pull, and the length at which it snaps.
  const fullLength = Math.max(1, rest.cr - rest.cl + upperOwn + pull)
  const breakLength = Math.max(1, params.breakAt * fullLength)
  const threadShare = clamp(params.thread / 2 / r, 0, 1)
  const wholeWidth = whole.x1 - whole.x0
  const windup = params.squeeze > 0 ? params.windup / 1000 : 0
  const jelly = 2 * Math.PI * params.tipHz

  const frames: Frame[] = []
  const pops: number[] = []
  let joined = true
  let snap = -1
  let snapTime = Number.POSITIVE_INFINITY
  let tear = middle
  let n = r
  let nb = r
  let stretch = 0

  const frame = (): Frame => ({
    joined: joined ? 1 : 0,
    l0: l0.x,
    r1: r1.x,
    cl: cl.x,
    cr: cr.x,
    h: h.x,
    h2: column ? h2.x : h.x,
    column: column ? 1 : 0,
    radius: r,
    n,
    dl: dl.x,
    rl: rl.x,
    el: Math.max(0, el.x),
    dr: dr.x,
    rr: rr.x,
    er: Math.max(0, er.x),
    quiet: 0,
    one: 1,
    two: 0,
    bulge: bulge.x,
    ripple: 0,
    since: 0,
    tear,
    stretch: clamp(stretch, 0, 1),
    nb,
    wall: Math.max(0, wall.x),
    cap: Math.max(0, cap.x),
    strands: strands.map((strand) => ({
      joined: strand.joined ? 1 : 0,
      w: strand.w,
      d: Math.max(0, strand.d.x),
      e: Math.max(0, strand.e.x),
      ty: strand.ty.x,
      root: strand.joined ? 1 : clamp(strand.d.x / strand.from, 0, 1) ** ROOT_CURVE,
      bite: Math.max(0, strand.bite.x),
    })),
  })

  /** A strand lets go: its two halves become stubs, and leave with the speed of the pull. */
  const letGo = (strand: Strand, index: number): void => {
    strand.joined = false
    strand.d.x = (cr.x - cl.x) / 2 + wall.x
    strand.d.v = (cr.v - cl.v) / 2
    strand.from = Math.max(1, strand.d.x)
    strand.e.x = strand.w
    strand.ty.x = strandCentre(index, count, nb)
  }
  /** Half the width across of the two bodies together: the sheet hangs between them. */
  const span = (): number => (column ? (h.x + h2.x) / 2 : h.x)

  frames.push(frame())

  for (let index = 1; index * dt <= LIMIT_S; index++) {
    const time = index * dt
    for (let step = 0; step < SUBSTEPS; step++) {
      if (joined && time <= windup && column) {
        // The wind-up, in a column: the pill is pressed flatter, and spreads.
        const flatter = Math.min(params.squeeze * COLUMN_SQUEEZE, r / 2)
        const wider = across.whole + params.squeeze / 2
        pullTowards(l0, whole.x0 + flatter, params.pullHz * 2, 1, sub)
        pullTowards(r1, whole.x1 - flatter, params.pullHz * 2, 1, sub)
        pullTowards(h, wider, params.pullHz * 2, 1, sub)
        pullTowards(h2, wider, params.pullHz * 2, 1, sub)
      } else if (joined && time <= windup) {
        // The wind-up: the ends come in and the pill fattens to keep its area.
        const squeezed = Math.max(geometry.height, wholeWidth - 2 * params.squeeze)
        pullTowards(l0, whole.x0 + params.squeeze, params.pullHz * 2, 1, sub)
        pullTowards(r1, whole.x1 - params.squeeze, params.pullHz * 2, 1, sub)
        pullTowards(h, (r * wholeWidth) / squeezed, params.pullHz * 2, 1, sub)
      } else if (joined) {
        // The pull: both bodies leave for a place past where they will rest.
        const pulled = clamp((cr.x - cl.x) / breakLength, 0, 1)
        pullTowards(l0, rest.l0 - upperPull, params.pullHz, params.pullDamping, sub)
        pullTowards(cl, rest.cl - upperPull, params.pullHz, params.pullDamping, sub)
        pullTowards(cr, rest.cr + lowerPull, params.pullHz, params.pullDamping, sub)
        pullTowards(r1, rest.r1 + lowerPull, params.pullHz, params.pullDamping, sub)
        // The bodies get thinner as they are pulled. In a column that is their width, which
        // also goes from the one pill's to their own.
        const thinner = 1 - params.squash * pulled
        pullTowards(h, across.left * thinner, params.pullHz * 2, 1, sub)
        if (column) pullTowards(h2, across.right * thinner, params.pullHz * 2, 1, sub)
        pullTowards(bulge, params.swellPull * pulled, params.pullHz * 2, 1, sub)
      } else {
        // The recoil: the bodies go back to where they rest. The jelly: their height, their
        // swell and their torn ends spring back to a capsule, on a looser spring of their own.
        pullTowards(l0, rest.l0, params.recoilHz, params.recoilDamping, sub)
        pullTowards(cl, rest.cl, params.recoilHz, params.recoilDamping, sub)
        pullTowards(cr, rest.cr, params.recoilHz, params.recoilDamping, sub)
        pullTowards(r1, rest.r1, params.recoilHz, params.recoilDamping, sub)
        pullTowards(h, across.left, params.tipHz, params.tipDamping, sub)
        if (column) pullTowards(h2, across.right, params.tipHz, params.tipDamping, sub)
        pullTowards(bulge, 0, params.tipHz, params.tipDamping, sub)
        pullTowards(cap, 1, params.tipHz, params.tipDamping, sub)
        pullTowards(wall, 0, params.tipHz * 1.5, 1, sub)
        for (const [reach, round, end] of [
          [dl, rl, el],
          [dr, rr, er],
        ] as const) {
          pullTowards(reach, r, params.tipHz, params.tipDamping, sub)
          pullTowards(round, 1, params.tipHz, params.tipDamping, sub)
          // The end of the thread closes at once, without a bounce.
          pullTowards(end, 0, params.tipHz * 2.5, 1, sub)
        }
      }
      // The stubs of every strand that has let go draw back into the bodies.
      strands.forEach((strand, at) => {
        if (strand.joined) return
        pullTowards(strand.d, 0, params.tipHz, params.tipDamping, sub)
        pullTowards(strand.e, 0, params.tipHz * 2.5, 1, sub)
        pullTowards(strand.ty, strandCentre(at, count, span()), params.tipHz, 1, sub)
        // While the others hold, the body's end caves in where this one was rooted, and the
        // hole it leaves has a round end. After the snap the end fills out again, into a cap.
        const bite = joined ? (params.holeRound * r) / count : 0
        pullTowards(strand.bite, bite, params.tipHz * 1.5, 1, sub)
      })
    }

    if (joined) {
      stretch = (cr.x - cl.x) / breakLength
      n = h.x * neckShare(stretch, params.neckCurve, threadShare)
      if (sheet) {
        // The sheet narrows less than the one band would: its strands do the thinning.
        nb = span() * (1 - params.cheesePinch * (1 - neckShare(stretch, params.neckCurve, 0)))
        const slot = nb / count
        const strandThread = clamp(params.thread / 2 / slot, 0, 1)
        strands.forEach((strand, at) => {
          if (!strand.joined) return
          // A strand slims to its share of the slot as the holes open, and thins with the
          // pull. It is slim already, so it thins more evenly than the one band does: half
          // the curve, or it would be a hair long before it lets go.
          const slim = 1 - (1 - params.strandWidth) * ramp(stretch, 0, params.holeOpen)
          const curve = Math.max(1, params.neckCurve / 2)
          strand.w = slot * slim * neckShare(stretch / strand.at, curve, strandThread / slim)
          if (stretch < strand.at || strand.at >= 1) return
          letGo(strand, at)
          pops.push(index)
        })
        // A column's flat edges need no room for shoulders: the sheet is as wide as they are.
        if (!column) {
          const outer = strands[0]
          const silhouette = nb * (1 - 1 / count) + (outer?.joined ? outer.w : 0)
          const room = cl.x - l0.x - Math.min(h.x, cl.x - l0.x)
          wall.x = shoulderRoom(params.spread, h.x, silhouette, 0, (cr.x - cl.x) / 2, room)
        }
      }
      if (stretch >= 1 || time - windup > PULL_LIMIT_S) {
        // The snap. Each body keeps its half of the thread as a torn end.
        strands.forEach((strand, at) => {
          if (strand.joined) letGo(strand, at)
        })
        joined = false
        snap = index
        snapTime = time
        // On a row the wave starts where the thread let go; in a column it runs across the
        // bodies from the last strand.
        const last = strands.findIndex((strand) => strand.at >= 1)
        tear = column ? strandCentre(Math.max(0, last), count, nb) : (cl.x + cr.x) / 2
        dl.x = (cr.x - cl.x) / 2
        dr.x = dl.x
        // The torn ends leave with the speed the thread was stretching at.
        dl.v = (cr.v - cl.v) / 2
        dr.v = dl.v
        el.x = n
        er.x = n
        // The snap kicks the bodies' swell, and the jelly spring rings it out.
        bulge.v += params.swellSnap * jelly
      }
    }

    frames.push(frame())

    if (!joined) {
      const bodiesRest =
        settled(l0, rest.l0) &&
        settled(cl, rest.cl) &&
        settled(cr, rest.cr) &&
        settled(r1, rest.r1) &&
        settled(h, across.left) &&
        (!column || settled(h2, across.right)) &&
        settled(bulge, 0, REST_SHARE / 4, REST_SHARE_SPEED)
      const tipsRest = sheet
        ? settled(cap, 1, REST_SHARE, REST_SHARE_SPEED) &&
          settled(wall, 0) &&
          strands.every(
            (strand) =>
              strand.d.x < REST_PX && Math.abs(strand.d.v) < REST_SPEED && strand.bite.x < REST_PX
          )
        : settled(dl, r) &&
          settled(dr, r) &&
          settled(rl, 1, REST_SHARE, REST_SHARE_SPEED) &&
          settled(rr, 1, REST_SHARE, REST_SHARE_SPEED)
      const since = time - snapTime
      const fadesDone =
        since >= (params.drainDelay + params.drain) / 1000 &&
        since >= (params.labelDelay + params.labelIn) / 1000 &&
        time >= params.labelOut / 1000 &&
        rippleAt(since, params) < REST_RIPPLE_PX
      if (bodiesRest && tipsRest && fadesDone) break
    }
  }

  // The last frame is rest itself, so the hand-over to the real buttons shows nothing.
  const last = frames[frames.length - 1]
  if (last && snap >= 0) {
    Object.assign(last, {
      l0: rest.l0,
      cl: rest.cl,
      cr: rest.cr,
      r1: rest.r1,
      h: across.left,
      h2: column ? across.right : across.left,
      dl: r,
      dr: r,
      rl: 1,
      rr: 1,
      el: 0,
      er: 0,
      bulge: 0,
      wall: 0,
      cap: 1,
    })
    for (const strand of last.strands) Object.assign(strand, { d: 0, e: 0, root: 0, bite: 0 })
  }

  // The fades and the wave are tied to the click and to the snap, so they are laid over the
  // frames last.
  frames.forEach((each, index) => {
    const time = index * dt
    const since = Math.max(0, time - snapTime)
    each.one = 1 - ramp(time, 0, params.labelOut / 1000)
    each.two = ramp(time, snapTime + params.labelDelay / 1000, params.labelIn / 1000)
    each.quiet = ramp(time, snapTime + params.drainDelay / 1000, params.drain / 1000)
    each.tear = tear
    each.since = since
    each.ripple = time >= snapTime ? rippleAt(since, params) : 0
  })
  if (last && snap >= 0) Object.assign(last, { one: 0, two: 1, quiet: 1, ripple: 0 })

  return {
    frames,
    dt,
    snap,
    pops,
    ready: readyFrom(frames, snap, params.readyPx, column),
    duration: (frames.length - 1) * dt,
  }
}

/**
 * The first frame after the snap from which the words of the pair are in and the bodies stay
 * within `near` pixels of where they rest, to the end. Read from the end backwards, so a body
 * that swings out again later is not ready yet.
 */
function readyFrom(frames: Frame[], snap: number, near: number, column: boolean): number {
  const last = frames[frames.length - 1]
  if (!last || snap < 0) return frames.length - 1
  let ready = frames.length - 1
  for (let index = frames.length - 1; index >= snap; index--) {
    const frame = frames[index]!
    const still =
      frame.two >= 1 &&
      Math.abs(frame.l0 - last.l0) < near &&
      Math.abs(frame.cl - last.cl) < near &&
      Math.abs(frame.cr - last.cr) < near &&
      Math.abs(frame.r1 - last.r1) < near &&
      // In a column the bodies' width is an edge of a button too.
      (!column || (Math.abs(frame.h - last.h) < near && Math.abs(frame.h2 - last.h2) < near))
    if (!still) break
    ready = index
  }
  return ready
}

/** The height of the wave `since` seconds after the snap: it dies away, it does not stop. */
function rippleAt(since: number, params: SplitParams): number {
  if (params.wave <= 0 || params.waveDecay <= 0) return 0
  return params.wave * Math.exp(-since / (params.waveDecay / 1000))
}

const blend = <T extends object>(a: T, b: T, t: number): T => {
  const blended = { ...a }
  for (const key of Object.keys(a) as (keyof T)[]) {
    const [from, to] = [a[key], b[key]]
    if (typeof from === "number" && typeof to === "number") {
      blended[key] = (from + (to - from) * t) as T[keyof T]
    }
  }
  return blended
}

/** The frame at `time` seconds, blended between the two stored frames around it. */
export function frameAt(timeline: Timeline, time: number): Frame {
  const { frames, dt } = timeline
  const position = clamp(time / dt, 0, frames.length - 1)
  const index = Math.floor(position)
  const a = frames[index]
  const b = frames[Math.min(index + 1, frames.length - 1)]
  if (!a || !b) throw new Error("The timeline has no frames")
  // Across a tear the two frames are different shapes: the earlier one stands.
  const torn =
    a.joined !== b.joined || a.strands.some((strand, at) => strand.joined !== b.strands[at]?.joined)
  if (a === b || torn) return a
  const t = position - index
  return {
    ...blend(a, b, t),
    strands: a.strands.map((strand, at) => blend(strand, b.strands[at] ?? strand, t)),
  }
}
