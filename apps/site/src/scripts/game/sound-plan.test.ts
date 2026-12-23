import { test } from "node:test"
import assert from "node:assert/strict"
import {
  boingPitch,
  COMBO_STEPS,
  LONGEST,
  plan,
  popPitch,
  WIN_RUN,
  type Cue,
} from "./sound-plan.ts"

const cues: Cue[] = [
  { type: "flood", length: 0.82 },
  { type: "paddle", off: -1 },
  { type: "paddle", off: 0.4 },
  { type: "hit" },
  { type: "break", combo: 1 },
  { type: "break", combo: 30 },
  { type: "catch" },
  { type: "miss" },
  { type: "win" },
]

test("every cue is quiet and short: no voice above the volume, none long", () => {
  for (const cue of cues) {
    const voices = plan(cue, 0.2)
    assert.ok(voices.length > 0, cue.type)
    for (const v of voices) {
      assert.ok(v.peak > 0 && v.peak <= 0.2, `${cue.type} peak ${v.peak}`)
      assert.ok(v.at >= 0)
      const longest = cue.type === "flood" ? 1.2 : LONGEST
      assert.ok(v.length <= longest && (v.kind === "noise" || v.glide <= longest), cue.type)
    }
  }
})

test("no volume, no voices", () => {
  for (const cue of cues) assert.deepEqual(plan(cue, 0), [])
})

test("a break's pop climbs with the combo, and stops climbing at the cap", () => {
  const pitches = Array.from({ length: COMBO_STEPS + 4 }, (_, i) => popPitch(i + 1))
  for (let i = 1; i <= COMBO_STEPS; i++) assert.ok((pitches[i] ?? 0) > (pitches[i - 1] ?? 0))
  assert.equal(pitches[COMBO_STEPS + 2], pitches[COMBO_STEPS])
  const [low] = plan({ type: "break", combo: 1 }, 0.2)
  const [high] = plan({ type: "break", combo: 5 }, 0.2)
  assert.ok(low?.kind === "tone" && high?.kind === "tone" && high.to > low.to)
})

test("the boing's pitch follows where the paddle is struck", () => {
  assert.ok(boingPitch(-1) < boingPitch(0))
  assert.ok(boingPitch(0) < boingPitch(1))
  assert.equal(boingPitch(5), boingPitch(1))
})

test("the miss falls, the win runs up", () => {
  const [miss] = plan({ type: "miss" }, 0.2)
  assert.ok(miss?.kind === "tone" && miss.to < miss.from)
  const win = plan({ type: "win" }, 0.2)
  assert.equal(win.length, WIN_RUN.length)
  for (let i = 1; i < win.length; i++) {
    const a = win[i - 1]
    const b = win[i]
    assert.ok(a?.kind === "tone" && b?.kind === "tone" && b.from > a.from && b.at > a.at)
  }
})
