import { test } from "node:test"
import assert from "node:assert/strict"
import { JUICE } from "./params.ts"
import { covers, dropsAt, frontOf, makeSplat, radiusAt, splatPath } from "./splat.ts"

const W = 1280
const H = 800
const look = JUICE
const corners: [number, number][] = [
  [0, 0],
  [W, 0],
  [0, H],
  [W, H],
]

test("the same seed makes the same splat; another seed another", () => {
  const a = makeSplat(640, 600, W, H, 7, look)
  const b = makeSplat(640, 600, W, H, 7, look)
  const c = makeSplat(640, 600, W, H, 8, look)
  assert.equal(splatPath(a, 0.5, 0.3), splatPath(b, 0.5, 0.3))
  assert.notEqual(splatPath(a, 0.5, 0.3), splatPath(c, 0.5, 0.3))
})

test("the edge is irregular, not a circle", () => {
  const s = makeSplat(640, 600, W, H, 3, look)
  const radii = Array.from({ length: 72 }, (_, i) => radiusAt(s, (i / 72) * Math.PI * 2, 0.5, 0))
  const spread = (Math.max(...radii) - Math.min(...radii)) / frontOf(s, 0.5)
  assert.ok(spread > look.splatLumps * 0.5, `spread ${spread}`)
})

test("the edge breathes while it grows", () => {
  const s = makeSplat(640, 600, W, H, 3, look)
  assert.notEqual(radiusAt(s, 1, 0.5, 0), radiusAt(s, 1, 0.5, 0.25))
  const still = makeSplat(640, 600, W, H, 3, { ...look, splatWobble: 0 })
  assert.equal(radiusAt(still, 1, 0.5, 0), radiusAt(still, 1, 0.5, 0.25))
})

test("at the end of its growth it covers every corner, from wherever it starts, at any time", () => {
  for (const [cx, cy] of [
    [640, 600],
    [40, 760],
    [1240, 20],
  ] as const) {
    for (let seed = 1; seed < 30; seed++) {
      const s = makeSplat(cx, cy, W, H, seed, { ...look, splatLumps: 0.3, splatWobble: 0.6 })
      for (const t of [0, 0.13, 0.4, 0.77]) {
        for (const [x, y] of corners) assert.ok(covers(s, x, y, 1, t), `${seed} ${x},${y} ${t}`)
      }
    }
  }
})

test("at the start it covers nothing but the press", () => {
  const s = makeSplat(640, 600, W, H, 3, look)
  assert.equal(splatPath(s, 0, 0), "M0 0Z")
  for (const [x, y] of corners) assert.equal(covers(s, x, y, 0, 0), false)
  assert.equal(dropsAt(s, 0).length, 0)
})

test("droplets land ahead of the front, and are swallowed by it later", () => {
  const s = makeSplat(640, 400, W, H, 5, look)
  const late = dropsAt(s, 0.7)
  assert.equal(late.length, s.drops.length)
  for (const d of s.drops) {
    const [landed] = dropsAt({ ...s, drops: [d] }, d.at)
    assert.ok(landed)
    const dist = Math.hypot(landed.x - s.cx, landed.y - s.cy)
    assert.ok(dist > frontOf(s, d.at), "ahead of the front when it lands")
  }
})

test("the path is one closed edge, then a closed circle per droplet that shows", () => {
  const s = makeSplat(640, 400, W, H, 5, look)
  const d = splatPath(s, 0.8, 0.1)
  const shown = dropsAt(s, 0.8).filter((x) => x.r >= 0.5).length
  assert.equal(d.match(/M/g)?.length, 1 + shown)
  assert.equal(d.match(/Z/g)?.length, 1 + shown)
  assert.ok(!d.includes("NaN"))
})

test("no splash, no droplets: a round blob of broad lobes", () => {
  const s = makeSplat(640, 400, W, H, 5, { ...look, splatSplash: 0, splatDrops: 0 })
  assert.ok(s.harmonics.every((h) => h.n <= 5))
  assert.equal(s.drops.length, 0)
})
