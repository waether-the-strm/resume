import { test } from "node:test"
import assert from "node:assert/strict"
import { pack, type LayerWord } from "./text-layer.ts"

const word = (w: number, h: number): LayerWord => ({
  text: "x",
  font: "",
  rect: { x: 0, y: 0, w, h },
})

test("pack gives every word a slot of its own size, none overlapping, all inside the width", () => {
  const words = [word(300, 106), word(120, 106), word(380, 106), word(60, 30), word(90, 30)]
  for (const width of [1024, 500]) {
    const { slots, height } = pack(words, width)
    assert.equal(slots.length, words.length)
    slots.forEach((s, i) => {
      assert.equal(s.w, words[i]?.rect.w)
      assert.equal(s.h, words[i]?.rect.h)
      assert.ok(s.x >= 0 && s.x + s.w <= width, `slot ${i} inside the width`)
      assert.ok(s.y >= 0 && s.y + s.h <= height, `slot ${i} inside the height`)
    })
    for (let i = 0; i < slots.length; i++)
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i]!
        const b = slots[j]!
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y
        assert.ok(apart, `slots ${i} and ${j} overlap at ${width}`)
      }
  }
})

test("pack wraps to a new shelf when a word would pass the width", () => {
  const { slots } = pack([word(400, 50), word(400, 50), word(400, 50)], 1000)
  assert.equal(slots[0]?.y, slots[1]?.y)
  assert.ok((slots[2]?.y ?? 0) > (slots[1]?.y ?? 0))
  assert.equal(slots[2]?.x, slots[0]?.x)
})
