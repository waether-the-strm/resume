// The outline of the pill that splits, as SVG path data. Pure: a frame in, strings out.
//
// A shape is built in two steps. First the contours: closed runs of lines and cubics. Then the
// trace, which writes them out. At rest the trace writes the cubics as they are, so the last
// frame is exactly a capsule. While the bodies swell or the wave runs, it walks each contour in
// small steps and bends every point by one field, a function of where the point is; then
// straight edges bow and ripple too, and every contour bends the same way, so the pieces of a
// shape stay together.
//
// One band. A body's outer end is a quarter-ellipse pair. Its inner end is one curve family
// that covers the whole life of the tear: while joined it is the shoulder running into the
// neck; after the snap it is the torn end, which goes from a thread (it arrives flat, along the
// axis) to a round cap (it arrives upright) as its roundness goes from 0 to 1.
//
// Several strands. The neck is a sheet: each strand is a contour of its own, laid over its
// neighbours and over the bodies, and the fill is their union. A strand is rooted in a slot of
// the body's flat end, as high as the end divided by the number of strands, so together the
// roots cover the end. Where two strands part, a hole opens between them: fused for a stretch
// at each body, then open, with ends that can be pointed or round. A strand that has let go is
// two stubs on the same roots. After the snap the flat ends round into caps and swallow them.
// All contours of one path run the same way round, so the fill is their union under the
// non-zero rule.
//
// y is down, as in SVG, and 0 is the pill's centre line.
//
// The column. The shapes are built in a turned frame, x along the split (down the page) and y
// across it, so the strands and holes are the same code; the trace turns them back. A body there
// is a capsule lying across the axis: its flat outer edge, its round ends, and the flat edge the
// sheet hangs from, whose corners round off after the snap. The swell and the wave bend the
// bodies along the axis, as a function of the place across.

import type { SplitParams } from "./params.ts"
import { shoulderRoom, strandCentre, type Frame, type StrandFrame } from "./sim.ts"

/** The settings that shape the outline. */
export type Look = Pick<
  SplitParams,
  | "shoulder"
  | "waist"
  | "spread"
  | "holeOpen"
  | "holeSpan"
  | "holeRound"
  | "waveLength"
  | "waveSpeed"
  | "waveSway"
>

/** The handle length that makes a cubic a quarter circle. */
const QUARTER = 0.5523
/** A strand's root reaches this far into its body, so no seam shows between them. */
const OVERLAP_PX = 1
/** Two fused strands lie this far over each other, for the same reason. */
const SEAM_PX = 0.6
/** A bent outline is walked in steps of about this many pixels. */
const STEP_PX = 2.5
/** A stub shorter than this is not drawn. */
const STUB_PX = 0.05

type Point = [number, number]
type Cubic = [number, number, number, number, number, number]
type Segment = Point | Cubic

interface Contour {
  start: Point
  segments: Segment[]
}

/** Bends a point: where the point at (x, y) goes. */
type Field = (x: number, y: number) => Point

const begin = (x: number, y: number): Contour => ({ start: [x, y], segments: [] })
const line = (contour: Contour, x: number, y: number): void => {
  contour.segments.push([x, y])
}
const curve = (contour: Contour, cubic: Cubic): void => {
  contour.segments.push(cubic)
}
/** The cubic that runs from `from` to the contour's last point, walked the other way. */
const curveBack = (contour: Contour, from: Point, cubic: Cubic): void => {
  contour.segments.push([cubic[2], cubic[3], cubic[0], cubic[1], from[0], from[1]])
}

/** The same contour, walked the other way round. */
function reversed(contour: Contour): Contour {
  const starts: Point[] = []
  let at = contour.start
  for (const segment of contour.segments) {
    starts.push(at)
    at = segment.length === 2 ? segment : [segment[4], segment[5]]
  }
  const back = begin(at[0], at[1])
  for (let index = contour.segments.length - 1; index >= 0; index--) {
    const segment = contour.segments[index]
    const from = starts[index]
    if (!segment || !from) continue
    if (segment.length === 2) line(back, from[0], from[1])
    else curveBack(back, from, segment)
  }
  return back
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

// --- one band ----------------------------------------------------------------------------

/**
 * An inner end, from its start on the body's edge to its end point, for a body on the left of
 * the end (`side` 1) or on the right (`side` -1). `top` is -1 for the top edge, 1 for the
 * bottom. The cubic starts at (from, top * h).
 */
function innerEnd(
  from: number,
  side: 1 | -1,
  top: 1 | -1,
  h: number,
  reach: number,
  round: number,
  end: number,
  look: Look
): Cubic {
  const x = (along: number): number => from + side * along
  return [
    x(reach * (look.shoulder + (QUARTER - look.shoulder) * round)),
    top * h,
    x(reach - look.waist * reach * (1 - round)),
    top * (end + round * QUARTER * (h - end)),
    x(reach),
    top * end,
  ]
}

/** An outer end: a half ellipse from one edge round to the other, `radius` wide. */
function outerEnd(
  contour: Contour,
  edge: number,
  side: 1 | -1,
  from: 1 | -1,
  h: number,
  radius: number
): void {
  const inner = edge - side * radius
  const handle = edge - side * radius * (1 - QUARTER)
  curve(contour, [handle, from * h, edge, from * h * QUARTER, edge, 0])
  curve(contour, [edge, -from * h * QUARTER, handle, -from * h, inner, -from * h])
}

/** How wide an outer cap is: the radius, or less when the body is shorter than that. */
const capRadius = (h: number, length: number): number => Math.max(0, Math.min(h, length))

/**
 * A body: its outer cap, its straight edges as far as `from`, and an inner end from there.
 * Clockwise for a left body, anticlockwise for a right one.
 */
function body(
  side: 1 | -1,
  outer: number,
  from: number,
  h: number,
  reach: number,
  round: number,
  end: number,
  look: Look
): Contour {
  const cap = capRadius(h, side * (from - outer))
  const top = innerEnd(from, side, -1, h, reach, round, end, look)
  const bottom = innerEnd(from, side, 1, h, reach, round, end, look)
  const contour = begin(outer + side * cap, -h)
  line(contour, from, -h)
  curve(contour, top)
  line(contour, bottom[4], bottom[5])
  curveBack(contour, [from, h], bottom)
  line(contour, outer + side * cap, h)
  outerEnd(contour, outer, -side as 1 | -1, 1, h, cap)
  return contour
}

/** The two bodies and the one band between them, as one contour. */
function joinedBand(frame: Frame, look: Look): Contour {
  const { l0, cl, cr, r1, h, n } = frame
  const half = (cr - cl) / 2
  const capL = capRadius(h, cl - l0)
  const capR = capRadius(h, r1 - cr)
  const extraL = shoulderRoom(look.spread, h, n, 0, half, cl - l0 - capL)
  const extraR = shoulderRoom(look.spread, h, n, 0, half, r1 - cr - capR)
  const [fromL, fromR] = [cl - extraL, cr + extraR]
  const topL = innerEnd(fromL, 1, -1, h, half + extraL, 0, n, look)
  const topR = innerEnd(fromR, -1, -1, h, half + extraR, 0, n, look)
  const bottomR = innerEnd(fromR, -1, 1, h, half + extraR, 0, n, look)
  const bottomL = innerEnd(fromL, 1, 1, h, half + extraL, 0, n, look)
  const contour = begin(l0 + capL, -h)
  line(contour, fromL, -h)
  curve(contour, topL)
  curveBack(contour, [fromR, -h], topR)
  line(contour, r1 - capR, -h)
  outerEnd(contour, r1, 1, -1, h, capR)
  line(contour, fromR, h)
  curve(contour, bottomR)
  curveBack(contour, [fromL, h], bottomL)
  line(contour, l0 + capL, h)
  outerEnd(contour, l0, -1, 1, h, capL)
  return contour
}

/** One body with its torn end, after the snap. */
function tornBody(frame: Frame, side: 1 | -1, look: Look, inset: number): Contour {
  const left = side === 1
  const outer = (left ? frame.l0 : frame.r1) + side * inset
  const base = left ? frame.cl : frame.cr
  const h = Math.max(0, frame.h - inset)
  const reach = Math.max(0, (left ? frame.dl : frame.dr) - inset)
  const round = left ? frame.rl : frame.rr
  const end = Math.max(0, (left ? frame.el : frame.er) - inset)
  const room = side * (base - outer) - capRadius(h, side * (base - outer))
  const extra = shoulderRoom(look.spread, h, end, round, reach, room)
  return body(side, outer, base - side * extra, h, reach + extra, round, end, look)
}

// --- several strands ---------------------------------------------------------------------

/** One edge of half a strand: from its root on the body to its tip. */
interface Edge {
  root: Point
  /** Where the stretch fused to the next strand ends and the hole begins. */
  web: Point | undefined
  /** From the web's end, or from the root, to the tip. */
  cubic: Cubic
}

const forward = (contour: Contour, edge: Edge): void => {
  if (edge.web) line(contour, edge.web[0], edge.web[1])
  curve(contour, edge.cubic)
}
const backward = (contour: Contour, edge: Edge): void => {
  curveBack(contour, edge.web ?? edge.root, edge.cubic)
  if (edge.web) line(contour, edge.root[0], edge.root[1])
}

/**
 * How far the hole at boundary `k` (between strand k - 1 and strand k) has opened: 0 shut,
 * 1 open. The holes near the middle open first.
 */
function holeOpenness(stretch: number, k: number, count: number, look: Look): number {
  const late = Math.abs(k - count / 2) * 0.2 * look.holeOpen
  const t = clamp((stretch - late) / look.holeOpen, 0, 1)
  return t * t * (3 - 2 * t)
}

/** What a strand's half needs to be drawn: where it is rooted and where its tip is. */
interface Half {
  side: 1 | -1
  /** The x of the body's flat end. */
  wall: number
  /** From the wall to the tip. */
  reach: number
  /** Which strand, of how many. */
  index: number
  count: number
  /** Half the height of the body, and of the sheet at the tip. */
  h: number
  sheet: number
  /** The tip: the height of its centre, and half its thickness. */
  tip: number
  thick: number
  stretch: number
  /** How much of its slot the root fills: 1 for a strand that holds, less for a stub. */
  root: number
  /** How far the root is sunk into the body: the depth of the bite behind a stub. */
  sunk: number
}

/**
 * One edge of half a strand. An outer edge (the top of the top strand, the bottom of the
 * bottom one) is the pill's own silhouette: a shoulder, flat at both ends. An inner edge faces
 * a hole: it runs fused along the boundary with its neighbour, then leaves it for the tip, and
 * how it leaves is the shape of the hole's end.
 */
function strandEdge(half: Half, top: 1 | -1, look: Look): Edge {
  const { side, wall, reach, index, count, h } = half
  const tipX = wall + side * reach
  const outer = top === -1 ? index === 0 : index === count - 1
  if (outer) {
    const tipY = half.tip + top * half.thick
    return {
      root: [wall, top * h],
      web: undefined,
      cubic: [
        wall + side * reach * look.shoulder,
        top * h,
        tipX - side * reach * look.waist,
        tipY,
        tipX,
        tipY,
      ],
    }
  }
  const k = top === -1 ? index : index + 1
  const open = holeOpenness(half.stretch, k, count, look)
  const seam = top * SEAM_PX
  // A stub's root narrows: towards the pill's edge for an outer strand, which stays a horn on
  // the corner, and towards the middle of its slot for the others.
  const anchor = index === 0 ? -h : index === count - 1 ? h : strandCentre(index, count, h)
  const rootY = anchor + (h * ((2 * k) / count - 1) - anchor) * half.root + seam
  // The boundary at the tip, and the strand's own edge there: the hole is what lies between.
  const boundary = half.tip + (top * half.sheet) / count
  const tipY = boundary + (half.tip + top * half.thick - boundary) * open + seam * (1 - open)
  // A stub is fused to nothing: what was fused goes with its root, and it is left a plain taper.
  const fused = (1 - look.holeSpan * (0.35 + 0.65 * open)) * half.root
  const webX = wall + side * reach * fused
  const webY = rootY + (boundary + seam - rootY) * fused
  const length = tipX - webX
  const round = look.holeRound * half.root
  return {
    root: [wall, rootY],
    web: fused > 0.001 ? [webX, webY] : undefined,
    cubic: [
      webX + length * look.shoulder * (1 - round),
      webY + round * QUARTER * (tipY - webY),
      tipX - length * (look.waist + (QUARTER - look.waist) * round),
      tipY,
      tipX,
      tipY,
    ],
  }
}

/** A strand that holds: from one body to the other. Clockwise. */
function heldStrand(left: Half, right: Half, look: Look): Contour {
  const [topL, topR] = [strandEdge(left, -1, look), strandEdge(right, -1, look)]
  const [bottomL, bottomR] = [strandEdge(left, 1, look), strandEdge(right, 1, look)]
  const contour = begin(left.wall - OVERLAP_PX, topL.root[1])
  line(contour, topL.root[0], topL.root[1])
  forward(contour, topL)
  backward(contour, topR)
  line(contour, right.wall + OVERLAP_PX, topR.root[1])
  line(contour, right.wall + OVERLAP_PX, bottomR.root[1])
  line(contour, bottomR.root[0], bottomR.root[1])
  forward(contour, bottomR)
  backward(contour, bottomL)
  line(contour, left.wall - OVERLAP_PX, bottomL.root[1])
  return contour
}

/** A stub: half a strand that has let go. Clockwise on a left body, anticlockwise on a right. */
function stub(half: Half, look: Look): Contour | undefined {
  if (half.reach < STUB_PX) return undefined
  const top = strandEdge(half, -1, look)
  const bottom = strandEdge(half, 1, look)
  const inside = half.wall - half.side * (half.sunk + OVERLAP_PX)
  const contour = begin(inside, top.root[1])
  line(contour, top.root[0], top.root[1])
  forward(contour, top)
  line(contour, bottom.cubic[4], bottom.cubic[5])
  backward(contour, bottom)
  line(contour, inside, bottom.root[1])
  return contour
}

const stubHalf = (
  frame: Frame,
  strand: StrandFrame,
  index: number,
  side: 1 | -1,
  wall: number,
  h: number,
  inset: number
): Half => ({
  side,
  wall,
  reach: Math.max(0, strand.d - inset),
  index,
  count: frame.strands.length,
  h,
  sheet: frame.nb,
  tip: strand.ty,
  thick: Math.max(0, strand.e - inset),
  stretch: frame.stretch,
  root: strand.root,
  sunk: strand.bite,
})

/**
 * How deep the bite behind strand `index` is at height `y`. Behind an inner strand it is half
 * an ellipse across its slot: it leaves the slot's edges along the axis, the way the strands
 * next to it leave their roots, so the hole's end is one round turn. Behind an outer one it rounds the pill's corner, flat into the
 * pill's edge and upright into the rest of the end: the first step towards the cap.
 */
function biteAt(y: number, index: number, count: number, h: number, depth: number): number {
  if (depth <= 0) return 0
  const slot = h / count
  if (index === 0 || index === count - 1) {
    const t = (index === 0 ? y + h : h - y) / (2 * slot)
    return t >= 1 ? 0 : depth * (1 - Math.sqrt(1 - (1 - Math.max(0, t)) ** 2))
  }
  const t = (y - strandCentre(index, count, h)) / slot
  return Math.abs(t) >= 1 ? 0 : depth * Math.sqrt(1 - t * t)
}

/**
 * A body of the sheet: its outer cap, its straight edges, and an inner end walked from top to
 * bottom. The end is flat while the strands hold; it caves in behind each strand that has let
 * go; after the snap it bows out by `cap`, from flat (0) to the half circle of the capsule (1).
 * Clockwise for a left body, anticlockwise for a right one.
 */
function sheetEnd(
  frame: Frame,
  side: 1 | -1,
  outer: number,
  wall: number,
  h: number,
  cap: number
): Contour {
  const count = frame.strands.length
  const radius = capRadius(h, side * (wall - outer))
  const contour = begin(outer + side * radius, -h)
  // Finer than the rest of a bent outline: a bite is a small curve.
  const steps = Math.max(8, Math.ceil(2 * h))
  for (let step = 0; step <= steps; step++) {
    const y = -h + (2 * h * step) / steps
    let out = cap * Math.sqrt(Math.max(0, h * h - y * y))
    frame.strands.forEach((strand, index) => {
      out -= biteAt(y, index, count, h, strand.bite)
    })
    line(contour, wall + side * out, y)
  }
  line(contour, outer + side * radius, h)
  outerEnd(contour, outer, -side as 1 | -1, 1, h, radius)
  return contour
}

/** The two bodies with flat ends and the sheet of strands between them. All clockwise. */
function joinedSheet(frame: Frame, look: Look): Contour[] {
  const { l0, cl, cr, r1 } = frame
  const column = frame.column === 1
  const [hL, hR] = [frame.h, column ? frame.h2 : frame.h]
  const count = frame.strands.length
  const [wallL, wallR] = [cl - frame.wall, cr + frame.wall]
  const reach = (wallR - wallL) / 2
  const contours = column
    ? [
        columnBody(frame, 1, l0, wallL, hL, 0, 0),
        reversed(columnBody(frame, -1, r1, wallR, hR, 0, 0)),
      ]
    : [sheetEnd(frame, 1, l0, wallL, hL, 0), reversed(sheetEnd(frame, -1, r1, wallR, hR, 0))]
  frame.strands.forEach((strand, index) => {
    if (strand.joined === 1) {
      const held = {
        reach,
        index,
        count,
        sheet: frame.nb,
        tip: strandCentre(index, count, frame.nb),
        thick: strand.w,
        stretch: frame.stretch,
        root: 1,
        sunk: 0,
      }
      contours.push(
        heldStrand(
          { ...held, side: 1, wall: wallL, h: hL },
          { ...held, side: -1, wall: wallR, h: hR },
          look
        )
      )
      return
    }
    const [spanL, spanR] = column
      ? [stubSpan(frame, hL, 0, 0), stubSpan(frame, hR, 0, 0)]
      : [hL, hR]
    const leftStub = stub(stubHalf(frame, strand, index, 1, wallL, spanL, 0), look)
    const rightStub = stub(stubHalf(frame, strand, index, -1, wallR, spanR, 0), look)
    if (leftStub) contours.push(leftStub)
    if (rightStub) contours.push(reversed(rightStub))
  })
  return contours
}

/** One body after the snap: its end rounding into a cap, and the stubs still on it. */
function sheetBody(frame: Frame, side: 1 | -1, look: Look, inset: number): Contour[] {
  const left = side === 1
  const outer = (left ? frame.l0 : frame.r1) + side * inset
  const wall = (left ? frame.cl : frame.cr) - side * frame.wall
  const h = Math.max(0, (left || frame.column !== 1 ? frame.h : frame.h2) - inset)
  // At rest the end is the exact cap, in cubics. Before that it is walked point by point.
  const rest = frame.cap === 1 && frame.strands.every((strand) => strand.bite === 0)
  const contours = [
    frame.column === 1
      ? columnBody(frame, side, outer, wall - side * inset, h, frame.cap, inset)
      : rest
        ? body(side, outer, wall, h, h, 1, 0, look)
        : sheetEnd(frame, side, outer, wall, h, frame.cap),
  ]
  const span = frame.column === 1 ? stubSpan(frame, h, frame.cap, inset) : h
  frame.strands.forEach((strand, index) => {
    const contour = stub(stubHalf(frame, strand, index, side, wall, span, inset), look)
    if (contour) contours.push(contour)
  })
  return contours
}

// --- the column --------------------------------------------------------------------------

/**
 * How far each corner of a column's body at its flat edge has rounded, the one at -h and the
 * one at +h: 0 square, 1 the capsule's. All of them round after the snap (`cap`); before it, a
 * corner rounds as the outer strand rooted there lets go and draws back, so the body has no
 * square corner where the sheet has gone.
 */
function cornerRound(frame: Frame, cap: number): [number, number] {
  const gone = (strand: StrandFrame | undefined): number =>
    strand && strand.joined === 0 ? 1 - strand.root : 0
  const round = clamp(cap, 0, 1)
  return [
    Math.max(round, gone(frame.strands[0])),
    Math.max(round, gone(frame.strands[frame.strands.length - 1])),
  ]
}

/** Where a column body's stubs are rooted, across: inside its rounded corners. */
function stubSpan(frame: Frame, h: number, cap: number, inset: number): number {
  const radius = Math.max(0, Math.min(frame.radius - inset, h))
  return Math.max(0, h - radius * Math.max(...cornerRound(frame, cap)))
}

/**
 * A body of the column, in the turned frame: x along the split, y across. It runs from its flat
 * outer edge at `outer` to the flat edge the sheet hangs from at `wall`, and is `h` wide each
 * way across, with round ends. The corners at the outer edge are always round; those at the
 * wall round off (`cornerRound`). Behind each inner strand that has let go the wall caves in. A
 * body shorter than its two radii flattens them, so the one pill at the start is exactly a
 * capsule cut in half. Clockwise for the upper body (`side` 1), anticlockwise for the lower.
 */
function columnBody(
  frame: Frame,
  side: 1 | -1,
  outer: number,
  wall: number,
  h: number,
  cap: number,
  inset: number
): Contour {
  const at = (t: number): number => outer + side * t
  const length = Math.max(0, side * (wall - outer))
  const radius = Math.max(0, Math.min(frame.radius - inset, h))
  const [roundTop, roundBottom] = cornerRound(frame, cap)
  // The radii along the axis, flattened together when the body is shorter than they are.
  const fit = Math.min(1, length / Math.max(1e-6, radius * (1 + Math.max(roundTop, roundBottom))))
  const run = radius * fit
  const [alongTop, acrossTop] = [radius * roundTop * fit, radius * roundTop]
  const [alongBottom, acrossBottom] = [radius * roundBottom * fit, radius * roundBottom]
  const count = frame.strands.length
  // The outer strands round the corners instead of biting into them.
  const depth = (y: number): number => {
    let sunk = 0
    frame.strands.forEach((strand, index) => {
      if (index === 0 || index === count - 1) return
      sunk += biteAt(y, index, count, h, Math.max(0, strand.bite - inset))
    })
    return Math.min(sunk, length)
  }
  const bitten = frame.strands.some(
    (strand, index) => index > 0 && index < count - 1 && strand.bite > inset
  )
  const q = QUARTER

  const contour = begin(at(run), -h)
  line(contour, at(length - alongTop), -h)
  curve(contour, [
    at(length - alongTop * (1 - q)),
    -h,
    at(length),
    -h + acrossTop * (1 - q),
    at(length),
    -h + acrossTop,
  ])
  // The wall, walked across where something has bitten into it.
  if (bitten) {
    const [from, to] = [-h + acrossTop, h - acrossBottom]
    const steps = Math.max(8, Math.ceil((to - from) / 1.5))
    for (let step = 1; step < steps; step++) {
      const y = from + ((to - from) * step) / steps
      line(contour, at(length - depth(y)), y)
    }
  }
  line(contour, at(length), h - acrossBottom)
  curve(contour, [
    at(length),
    h - acrossBottom * (1 - q),
    at(length - alongBottom * (1 - q)),
    h,
    at(length - alongBottom),
    h,
  ])
  line(contour, at(run), h)
  curve(contour, [at(run * (1 - q)), h, at(0), h - radius * (1 - q), at(0), h - radius])
  line(contour, at(0), -h + radius)
  curve(contour, [at(0), -h + radius * (1 - q), at(run * (1 - q)), -h, at(run), -h])
  return contour
}

// --- the bend ----------------------------------------------------------------------------

/**
 * The field that bends a frame's outline, or nothing when the frame is at rest. Two things
 * add up. The swell scales each body's height along its length, most at its middle and not at
 * all at its ends, so its straight edges bow. The wave starts where the thread let go and
 * travels out along both bodies: it reaches a point when it has had the time to get there, and
 * it either scales the height there (the body pulses), shifts it (the body sways), or both.
 */
function bend(frame: Frame, look: Look): Field | undefined {
  const swell = Math.abs(frame.bulge) > 0.0005
  const wave = frame.ripple > 0.01
  if (!swell && !wave) return undefined
  if (frame.column === 1) return bendColumn(frame, look, swell, wave)
  const { l0, r1, h } = frame
  // A body, for the swell, is from its outer edge to the end of its cap.
  const reach = frame.joined === 1 ? 0 : h
  const leftEnd = frame.cl + reach
  const rightStart = frame.cr - reach
  const travelled = look.waveSpeed * frame.since
  return (x, y) => {
    let scale = 1
    let shift = 0
    if (swell) {
      const along =
        x <= leftEnd
          ? (x - l0) / Math.max(1, leftEnd - l0)
          : x >= rightStart
            ? (r1 - x) / Math.max(1, r1 - rightStart)
            : 0
      if (along > 0 && along < 1) scale += frame.bulge * Math.sin(Math.PI * along) ** 2
    }
    if (wave) {
      const distance = Math.abs(x - frame.tear)
      const arrived = clamp((travelled - distance) / (look.waveLength / 2), 0, 1)
      const height =
        frame.ripple *
        arrived *
        arrived *
        (3 - 2 * arrived) *
        Math.sin((2 * Math.PI * (distance - travelled)) / look.waveLength)
      scale += ((1 - look.waveSway) * height) / Math.max(1, h)
      shift += look.waveSway * height
    }
    return [x, y * scale + shift]
  }
}

/**
 * The same in a column, in the turned frame. A body's flat edges are its long ones, so the
 * swell bows them along the axis, most at the middle across and not at all at the round ends,
 * and the wave runs across the bodies from where the last strand let go. While the bodies are
 * joined only their outer edges move, so the sheet stays fastened to them; once they are two,
 * each bends about its own middle.
 */
function bendColumn(frame: Frame, look: Look, swell: boolean, wave: boolean): Field {
  const joined = frame.joined === 1
  const middle = (frame.cl + frame.cr) / 2
  const travelled = look.waveSpeed * frame.since
  return (x, y) => {
    const upper = x <= middle
    const h = upper ? frame.h : frame.h2
    const wall = upper ? frame.cl : frame.cr
    // The sheet itself does not bend.
    if (joined && (upper ? x > wall : x < wall)) return [x, y]
    const anchor = joined ? wall : upper ? (frame.l0 + frame.cl) / 2 : (frame.cr + frame.r1) / 2
    let scale = 1
    let shift = 0
    if (swell) {
      const across = (y + h) / Math.max(1, 2 * h)
      if (across > 0 && across < 1) scale += frame.bulge * Math.sin(Math.PI * across) ** 2
    }
    if (wave) {
      const distance = Math.abs(y - frame.tear)
      const arrived = clamp((travelled - distance) / (look.waveLength / 2), 0, 1)
      const height =
        frame.ripple *
        arrived *
        arrived *
        (3 - 2 * arrived) *
        Math.sin((2 * Math.PI * (distance - travelled)) / look.waveLength)
      scale += ((1 - look.waveSway) * height) / Math.max(1, frame.radius)
      shift += look.waveSway * height
    }
    return [anchor + (x - anchor) * scale + shift, y]
  }
}

// --- the trace ---------------------------------------------------------------------------

const f = (value: number): string => (Math.round(value * 100) / 100).toString()

/** A point written out; turned back from the column's frame when `turn` is set. */
const xy = (x: number, y: number, turn: boolean): string =>
  turn ? `${f(y)} ${f(x)}` : `${f(x)} ${f(y)}`

/** A contour as it is: lines and cubics. */
function exact(contour: Contour, turn: boolean): string {
  const parts = [`M ${xy(contour.start[0], contour.start[1], turn)}`]
  for (const segment of contour.segments) {
    const points: string[] = []
    for (let index = 0; index < segment.length; index += 2) {
      points.push(xy(segment[index]!, segment[index + 1]!, turn))
    }
    parts.push(`${segment.length === 2 ? "L" : "C"} ${points.join(" ")}`)
  }
  return `${parts.join(" ")} Z`
}

/** A contour walked in small steps, every point bent by the field. */
function bent(contour: Contour, field: Field, turn: boolean): string {
  const points: string[] = []
  const put = (x: number, y: number): void => {
    const [bx, by] = field(x, y)
    points.push(xy(bx, by, turn))
  }
  let [x0, y0] = contour.start
  put(x0, y0)
  for (const segment of contour.segments) {
    if (segment.length === 2) {
      const [x, y] = segment
      const steps = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / STEP_PX))
      for (let step = 1; step <= steps; step++) {
        const t = step / steps
        put(x0 + (x - x0) * t, y0 + (y - y0) * t)
      }
      x0 = x
      y0 = y
      continue
    }
    const [x1, y1, x2, y2, x, y] = segment
    const length =
      Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x - x2, y - y2)
    const steps = Math.max(2, Math.ceil(length / STEP_PX))
    for (let step = 1; step <= steps; step++) {
      const t = step / steps
      const u = 1 - t
      const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
      put(a * x0 + b * x1 + c * x2 + d * x, a * y0 + b * y1 + c * y2 + d * y)
    }
    x0 = x
    y0 = y
  }
  return `M ${points.join(" L ")} Z`
}

function trace(contours: Contour[], field: Field | undefined, turn: boolean): string {
  return contours
    .map((contour) => (field ? bent(contour, field, turn) : exact(contour, turn)))
    .join(" ")
}

/** The two bodies as one shape, joined by the neck: one band, or a sheet of strands. */
export function joinedPath(frame: Frame, look: Look): string {
  const contours = frame.strands.length > 0 ? joinedSheet(frame, look) : [joinedBand(frame, look)]
  return trace(contours, bend(frame, look), frame.column === 1)
}

/**
 * One body on its own, after the snap. `inset` shrinks it evenly on every side: the quiet
 * pill's line is drawn on a path pulled in by half its width, so the line's outer edge is the
 * body's edge.
 */
export function bodyPath(frame: Frame, which: "left" | "right", look: Look, inset = 0): string {
  const side = which === "left" ? 1 : -1
  const contours =
    frame.strands.length > 0
      ? sheetBody(frame, side, look, inset)
      : [tornBody(frame, side, look, inset)]
  return trace(contours, bend(frame, look), frame.column === 1)
}
