import assert from "node:assert/strict"
import { test } from "node:test"
import {
  CARD_STAY_MS,
  CONFETTI_COUNT,
  LOCK_OPEN_AT,
  achievementOrigin,
  ARROW_TIP_GAP,
  arrowCurve,
  arrowEnds,
  lockBeats,
  reachedEnd,
  sessionElapsed,
} from "./end.ts"

const empty = { tour: false, lookStop: false, card: false, bottom: false }

test("the tour unlocks only at the last stop and the card", () => {
  assert.equal(reachedEnd({ ...empty, tour: true, lookStop: true }), false)
  assert.equal(reachedEnd({ ...empty, tour: true, card: true }), false)
  assert.equal(reachedEnd({ ...empty, tour: true, bottom: true }), false)
  assert.equal(reachedEnd({ ...empty, tour: true, lookStop: true, card: true }), true)
})

test("the still page unlocks at the bottom, not at the card alone", () => {
  assert.equal(reachedEnd({ ...empty, card: true, lookStop: true }), false)
  assert.equal(reachedEnd({ ...empty, bottom: true }), true)
})

test("elapsed time is measured from the stored session start", () => {
  assert.equal(sessionElapsed("1000", 2500), 1500)
  assert.equal(sessionElapsed("5000", 1000), 0)
  assert.equal(sessionElapsed(null, 1000), 0)
  assert.equal(sessionElapsed("nope", 1000), 0)
})

test("the lock opens once, after three growing nudges", () => {
  assert.deepEqual(
    lockBeats.map((beat) => beat.at),
    [200, 850, 1550]
  )
  assert.ok(lockBeats[0]!.deg < lockBeats[1]!.deg && lockBeats[1]!.deg < lockBeats[2]!.deg)
  assert.equal(LOCK_OPEN_AT, 2300)
  assert.equal(CARD_STAY_MS, 8000)
  assert.equal(CONFETTI_COUNT, 30)
})

test("the arrow is one curve whose tip is the button's top edge", () => {
  const card = { left: 40, top: 80, width: 280, height: 90, right: 320, bottom: 170 }
  const button = { left: 500, top: 400, width: 200 }
  const ends = arrowEnds(card, button, false)
  assert.equal(ends.tip.y, button.top - ARROW_TIP_GAP)
  assert.equal(ARROW_TIP_GAP, 10)
  assert.ok(ends.tip.x > button.left && ends.tip.x < button.left + button.width)
  const curve = arrowCurve(ends.start, ends.tip, ends.bend)
  assert.equal(curve.tip, ends.tip)
  const tip = `${ends.tip.x.toFixed(1)},${ends.tip.y.toFixed(1)}`
  assert.match(curve.d, new RegExp(`^M[\\d.]+,[\\d.]+ Q[\\d.]+,[\\d.]+ ${tip} M`))
  assert.ok(curve.d.includes(`L${tip} L`))
  const midX = (ends.start.x + ends.tip.x) / 2
  const midY = (ends.start.y + ends.tip.y) / 2
  assert.ok(Math.hypot(curve.control.x - midX, curve.control.y - midY) > 8)
})

test("on a phone the card stays on screen and the arrow leaves its bottom", () => {
  const origin = achievementOrigin({ left: 180, top: 620, width: 190 }, 300, 390, true)
  assert.ok(origin.x >= 16)
  assert.ok(origin.x + 300 <= 390)
  assert.ok(origin.y < 620)
  const ends = arrowEnds(
    {
      left: origin.x,
      top: origin.y,
      width: 300,
      height: 88,
      right: origin.x + 300,
      bottom: origin.y + 88,
    },
    { left: 180, top: 620, width: 190 },
    true
  )
  assert.equal(ends.tip.y, 620 - ARROW_TIP_GAP)
  assert.ok(ends.start.y > origin.y)
})
