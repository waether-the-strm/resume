import { test } from "node:test"
import assert from "node:assert/strict"
import { JUICE } from "./params.ts"
import { atRest, createJelly, createShake, kick, shake, stepJelly, stepShake } from "./jelly.ts"

const size = { w: 200, h: 44, width: 1280 }
const look = JUICE

/** Moves the paddle at `speed` px/s for `seconds`; returns the last pose. */
function move(j = createJelly(), speed: number, seconds: number, from = 600) {
  let x = from
  let pose = stepJelly(j, x, 1 / 60, size, look)
  for (let t = 0; t < seconds; t += 1 / 60) {
    x += speed / 60
    pose = stepJelly(j, x, 1 / 60, size, look)
  }
  return { j, pose }
}

test("at rest it is the pill as it was", () => {
  const { pose } = move(undefined, 0, 1)
  assert.deepEqual(pose, { dx: 0, dy: 0, sx: 1, sy: 1 })
})

test("a fast swipe stretches it along the motion and thins it across", () => {
  const { pose } = move(undefined, 2000, 0.3)
  assert.ok(pose.sx > 1.1, `sx ${pose.sx}`)
  assert.ok(pose.sy < 0.95, `sy ${pose.sy}`)
})

test("the stretch trails the hand: the tail grows behind the motion", () => {
  assert.ok(move(undefined, 2000, 0.3).pose.dx < 0)
  assert.ok(move(undefined, -2000, 0.3).pose.dx > 0)
})

test("the stretch lags: the first frame of a swipe has barely stretched", () => {
  const { pose } = move(undefined, 3000, 1 / 60)
  assert.ok(pose.sx < 1.03, `sx ${pose.sx}`)
})

test("never past its most, however fast", () => {
  const { pose } = move(undefined, 50_000, 0.5)
  assert.ok(pose.sx <= 1 + look.stretchMax * 1.5 + 0.3)
  assert.ok(pose.sy >= 0.45)
})

test("a kick dips and squashes it, then it rings back to rest", () => {
  const j = createJelly()
  stepJelly(j, 600, 1 / 60, size, look)
  kick(j, look.hitDip, look)
  let deepest = 0
  let wider = 1
  for (let i = 0; i < 12; i++) {
    const pose = stepJelly(j, 600, 1 / 60, size, look)
    deepest = Math.max(deepest, pose.dy)
    wider = Math.max(wider, pose.sx)
  }
  assert.ok(deepest > 2, `dy ${deepest}`)
  assert.ok(wider > 1.03, `sx ${wider}`)
  for (let i = 0; i < 240; i++) stepJelly(j, 600, 1 / 60, size, look)
  assert.ok(atRest(j))
})

test("a long frame does not throw the springs off", () => {
  const j = createJelly()
  stepJelly(j, 600, 1 / 60, size, look)
  kick(j, 0.5, look)
  const pose = stepJelly(j, 900, 0.5, size, look)
  for (const v of Object.values(pose)) assert.ok(Number.isFinite(v))
  assert.ok(Math.abs(pose.dy) < size.h)
})

test("a shake stays within its cap and dies away", () => {
  const s = createShake()
  for (let i = 0; i < 10; i++) shake(s, 5, 12)
  assert.equal(s.amp, 12)
  let most = 0
  for (let i = 0; i < 6; i++) {
    const o = stepShake(s, 1 / 60, look.shakeDecay)
    most = Math.max(most, Math.abs(o.x), Math.abs(o.y))
  }
  assert.ok(most > 0 && most <= 12)
  for (let i = 0; i < 120; i++) stepShake(s, 1 / 60, look.shakeDecay)
  assert.deepEqual(stepShake(s, 1 / 60, look.shakeDecay), { x: 0, y: 0 })
})
