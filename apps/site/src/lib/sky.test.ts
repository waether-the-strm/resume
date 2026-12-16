import { test } from "node:test"
import assert from "node:assert/strict"
import { NARROW_PX, STARS, STARS_NARROW, sky, starStyle } from "./sky.ts"

test("the sky has 64 stars, 34 on a narrow screen", () => {
  assert.equal(STARS, 64)
  assert.equal(STARS_NARROW, 34)
  assert.equal(NARROW_PX, 760)
  assert.equal(sky().length, 64)
})

test("the sky is the same every time", () => {
  assert.deepEqual(sky(), sky())
  assert.deepEqual(sky(64, 7), sky())
  assert.notDeepEqual(sky(64, 8), sky())
})

test("the narrow sky is the first stars of the wide one", () => {
  assert.deepEqual(sky(STARS_NARROW), sky(STARS).slice(0, STARS_NARROW))
})

test("every 13th star is the accent, starting with the first", () => {
  const accents = sky()
    .map((star, i) => (star.accent ? i : -1))
    .filter((i) => i >= 0)
  assert.deepEqual(accents, [0, 13, 26, 39, 52])
})

test("a star's style is the text the intro has always written", () => {
  const style = starStyle({
    x: 12.345,
    y: 50,
    size: 2.25,
    opacity: 0.5,
    delay: 700.4,
    accent: false,
  })
  assert.equal(style, "--x:12.35vw;--y:50.00vh;--s:2.3px;--o:0.50;--d:700ms")
  for (const star of sky()) {
    assert.match(starStyle(star), /^--x:[\d.]+vw;--y:[\d.]+vh;--s:[\d.]+px;--o:[\d.]+;--d:\d+ms$/)
  }
})
