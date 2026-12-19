// The game's play (#317, the MVP): a ball, a paddle, bricks made of the cover's words, crumbs
// that fall from broken bricks. Pure: no DOM, no clock, no randomness of its own. The controller
// measures the words, steps this with the time that passed and the player's input, and draws
// the state; the events say what happened in a step (for letters, sound, words on screen).
//
// The score is time: the clock runs from the first launch, a lost ball adds `missPenalty`
// seconds, a caught "time" crumb takes `timeBonus` off. There are no lives.

import { PARAMS, scaleOf, type Params } from "./params.ts"

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** A word of the page, as measured: its box in board pixels and how many letters it holds. */
export interface BrickSpec {
  rect: Rect
  letters: number
}

export interface Brick extends BrickSpec {
  hits: number
  alive: boolean
}

export type CrumbKind = "time" | "wide"

export interface Crumb {
  x: number
  y: number
  kind: CrumbKind
  alive: boolean
}

export interface Ball {
  x: number
  y: number
  vx: number
  vy: number
  /** Resting on the paddle, waiting for a launch. */
  stuck: boolean
}

export interface Paddle {
  /** The centre. */
  x: number
  y: number
  /** The width at rest; `paddleWidth` gives the width in play. */
  w: number
  h: number
}

export interface State {
  width: number
  height: number
  params: Params
  bricks: Brick[]
  crumbs: Crumb[]
  ball: Ball
  paddle: Paddle
  /** Seconds of play since the first launch. */
  clock: number
  started: boolean
  penalty: number
  bonus: number
  /** The clock at which a wide paddle narrows again. */
  wideUntil: number
  broken: number
  freed: number
  letters: number
  done: boolean
  random: () => number
}

export interface Input {
  /** Where a pointer wants the paddle's centre, in board pixels. */
  target?: number | undefined
  /** Keys held: -1 left, 1 right, 0 none. */
  dir: -1 | 0 | 1
  /** Launch the ball if it rests on the paddle. */
  launch: boolean
}

export type GameEvent =
  | { type: "launch" }
  /** The ball bounced off the paddle; `off` is where, -1 its left end to 1 its right. */
  | { type: "paddle"; off: number }
  | { type: "hit"; brick: number }
  | { type: "break"; brick: number }
  | { type: "crumb"; crumb: number }
  | { type: "catch"; kind: CrumbKind }
  | { type: "miss" }
  | { type: "win"; time: number }

/** A small seeded generator (mulberry32), so a test, or a replay, plays the same game. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const ballRadius = (s: State): number =>
  Math.min(s.params.ballMax, Math.max(s.params.ballMin, s.params.ball * scaleOf(s.width, s.height)))

export const crumbSize = (s: State): number => s.params.crumb * scaleOf(s.width, s.height)

export const paddleWidth = (s: State): number =>
  s.paddle.w * (s.clock < s.wideUntil ? s.params.wideScale : 1)

/** The ball's speed now: the start, plus a little for every brick broken. */
export function speedOf(s: State): number {
  const start = s.params.speed * scaleOf(s.width, s.height)
  return start * Math.min(s.params.speedMax, 1 + s.params.speedUp * s.broken)
}

/** The score shown and kept: play time, plus penalties, minus bonuses. Never below zero. */
export const timeOf = (s: State): number => Math.max(0, s.clock + s.penalty - s.bonus)

export interface Setup {
  width: number
  height: number
  bricks: readonly BrickSpec[]
  /** The paddle's size: the pill it was. */
  paddle: { w: number; h: number }
  params?: Params
  random?: () => number
}

export function create(setup: Setup): State {
  const params = setup.params ?? PARAMS
  const { width, height } = setup
  const paddle: Paddle = {
    x: width / 2,
    y: height - setup.paddle.h * params.paddleLift,
    w: setup.paddle.w,
    h: setup.paddle.h,
  }
  const s: State = {
    width,
    height,
    params,
    bricks: setup.bricks.map((b) => ({
      rect: { ...b.rect },
      letters: b.letters,
      hits: b.rect.h >= params.bigHeight ? 2 : 1,
      alive: true,
    })),
    crumbs: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, stuck: true },
    paddle,
    clock: 0,
    started: false,
    penalty: 0,
    bonus: 0,
    wideUntil: 0,
    broken: 0,
    freed: 0,
    letters: setup.bricks.reduce((sum, b) => sum + b.letters, 0),
    done: setup.bricks.length === 0,
    random: setup.random ?? Math.random,
  }
  rest(s)
  return s
}

/** The ball on the paddle, in its middle. */
function rest(s: State): void {
  const r = ballRadius(s)
  s.ball.stuck = true
  s.ball.vx = s.ball.vy = 0
  s.ball.x = s.paddle.x
  s.ball.y = s.paddle.y - s.paddle.h / 2 - r - 1
}

/** The longest step taken at once: short enough that the ball cannot pass through a brick. */
const SUBSTEP = 1 / 240

/** Advance the play by `dt` seconds. Returns what happened, in order. */
export function step(s: State, dt: number, input: Input): GameEvent[] {
  const events: GameEvent[] = []
  if (s.done) return events
  let left = Math.max(0, Math.min(dt, 0.1))
  movePaddle(s, left, input)
  if (s.ball.stuck && input.launch) {
    launch(s)
    events.push({ type: "launch" })
  }
  while (left > 0 && !s.done) {
    const h = Math.min(SUBSTEP, left)
    left -= h
    if (s.started) s.clock += h
    if (s.ball.stuck) rest(s)
    else moveBall(s, h, events)
    // Once the last brick breaks the time is taken: a crumb in that substep is not caught.
    if (!s.done) moveCrumbs(s, h, events)
  }
  return events
}

function movePaddle(s: State, dt: number, input: Input): void {
  const half = paddleWidth(s) / 2
  let x = s.paddle.x
  if (input.target !== undefined) x = input.target
  x += input.dir * s.params.keySpeed * s.width * dt
  s.paddle.x = Math.min(s.width - half, Math.max(half, x))
}

function launch(s: State): void {
  const speed = speedOf(s)
  // A little off the vertical, to one side or the other, so it never falls straight back.
  const angle = ((s.random() < 0.5 ? -1 : 1) * (8 + s.random() * 14) * Math.PI) / 180
  s.ball.vx = speed * Math.sin(angle)
  s.ball.vy = -speed * Math.cos(angle)
  s.ball.stuck = false
  s.started = true
}

/** Keep the ball at its speed, and never flatter than `minRise`. */
function steady(s: State): void {
  const speed = speedOf(s)
  const b = s.ball
  const n = Math.hypot(b.vx, b.vy) || 1
  let vx = (b.vx / n) * speed
  let vy = (b.vy / n) * speed
  const least = s.params.minRise * speed
  if (Math.abs(vy) < least) {
    vy = (vy < 0 ? -1 : 1) * least
    vx = Math.sign(vx || 1) * Math.sqrt(speed * speed - least * least)
  }
  b.vx = vx
  b.vy = vy
}

function moveBall(s: State, h: number, events: GameEvent[]): void {
  const b = s.ball
  const r = ballRadius(s)
  b.x += b.vx * h
  b.y += b.vy * h

  // Walls: left, right, top.
  if (b.x < r) {
    b.x = r
    b.vx = Math.abs(b.vx)
  } else if (b.x > s.width - r) {
    b.x = s.width - r
    b.vx = -Math.abs(b.vx)
  }
  if (b.y < r) {
    b.y = r
    b.vy = Math.abs(b.vy)
  }

  // The paddle: where it is struck sets the angle, the end throws it widest.
  const p = s.paddle
  const half = paddleWidth(s) / 2
  if (
    b.vy > 0 &&
    b.y + r >= p.y - p.h / 2 &&
    b.y - r <= p.y + p.h / 2 &&
    b.x >= p.x - half - r &&
    b.x <= p.x + half + r
  ) {
    const off = Math.max(-1, Math.min(1, (b.x - p.x) / half))
    const angle = (off * s.params.maxAngle * Math.PI) / 180
    const speed = speedOf(s)
    b.vx = speed * Math.sin(angle)
    b.vy = -speed * Math.cos(angle)
    b.y = p.y - p.h / 2 - r
    events.push({ type: "paddle", off })
  }

  // Lost past the paddle.
  if (b.y - r > s.height) {
    s.penalty += s.params.missPenalty
    events.push({ type: "miss" })
    rest(s)
    return
  }

  // Bricks: one per substep, bounced off the side it was entered from.
  for (let i = 0; i < s.bricks.length; i++) {
    const brick = s.bricks[i]
    if (!brick?.alive) continue
    const { x, y, w, h: bh } = brick.rect
    const cx = Math.max(x, Math.min(b.x, x + w))
    const cy = Math.max(y, Math.min(b.y, y + bh))
    const dx = b.x - cx
    const dy = b.y - cy
    if (dx * dx + dy * dy > r * r) continue
    // How deep the ball is in from each side: it came in through the shallowest.
    const inX = Math.min(b.x + r - x, x + w - (b.x - r))
    const inY = Math.min(b.y + r - y, y + bh - (b.y - r))
    if (inX < inY) {
      b.vx = b.x < x + w / 2 ? -Math.abs(b.vx) : Math.abs(b.vx)
      b.x += b.vx < 0 ? -inX : inX
    } else {
      b.vy = b.y < y + bh / 2 ? -Math.abs(b.vy) : Math.abs(b.vy)
      b.y += b.vy < 0 ? -inY : inY
    }
    hit(s, i, events)
    break
  }
  steady(s)
}

function hit(s: State, i: number, events: GameEvent[]): void {
  const brick = s.bricks[i]
  if (!brick) return
  brick.hits -= 1
  if (brick.hits > 0) {
    events.push({ type: "hit", brick: i })
    return
  }
  brick.alive = false
  s.broken += 1
  s.freed += brick.letters
  events.push({ type: "break", brick: i })
  if (s.random() < s.params.crumbChance) {
    s.crumbs.push({
      x: brick.rect.x + brick.rect.w / 2,
      y: brick.rect.y + brick.rect.h / 2,
      kind: s.random() < 0.5 ? "time" : "wide",
      alive: true,
    })
    events.push({ type: "crumb", crumb: s.crumbs.length - 1 })
  }
  if (s.bricks.every((b) => !b.alive)) {
    s.done = true
    events.push({ type: "win", time: timeOf(s) })
  }
}

function moveCrumbs(s: State, h: number, events: GameEvent[]): void {
  const size = crumbSize(s)
  const p = s.paddle
  const half = paddleWidth(s) / 2
  for (const c of s.crumbs) {
    if (!c.alive) continue
    c.y += s.params.crumbFall * s.height * h
    const caught =
      c.y + size / 2 >= p.y - p.h / 2 &&
      c.y - size / 2 <= p.y + p.h / 2 &&
      c.x + size / 2 >= p.x - half &&
      c.x - size / 2 <= p.x + half
    if (caught) {
      c.alive = false
      if (c.kind === "time") s.bonus += s.params.timeBonus
      else s.wideUntil = s.clock + s.params.wideFor
      events.push({ type: "catch", kind: c.kind })
    } else if (c.y - size / 2 > s.height) {
      c.alive = false
    }
  }
}

/** Where a player who aims puts the paddle (a bot for tests and a look at the end screen): so that the ball leaves towards the next brick.
 *  (Struck dead centre it goes straight up, and can fall back the same way forever.) */
export function aim(s: State): number {
  const next = s.bricks.find((b) => b.alive)
  if (!next) return s.ball.x
  const dx = next.rect.x + next.rect.w / 2 - s.ball.x
  const dy = s.paddle.y - (next.rect.y + next.rect.h / 2)
  const max = (s.params.maxAngle * Math.PI) / 180
  const off = Math.max(-0.95, Math.min(0.95, Math.atan2(dx, dy) / max))
  return s.ball.x - off * (s.paddle.w / 2)
}

/** The board changed size (a phone turned, a window resized): everything moves with it. */
export function rescale(s: State, width: number, height: number): void {
  const sx = width / s.width
  const sy = height / s.height
  for (const b of s.bricks) {
    b.rect = { x: b.rect.x * sx, y: b.rect.y * sy, w: b.rect.w * sx, h: b.rect.h * sy }
  }
  for (const c of s.crumbs) {
    c.x *= sx
    c.y *= sy
  }
  s.ball.x *= sx
  s.ball.y *= sy
  s.paddle.x *= sx
  s.paddle.y = height - s.paddle.h * s.params.paddleLift
  s.width = width
  s.height = height
  if (s.ball.stuck) rest(s)
  else steady(s)
}
