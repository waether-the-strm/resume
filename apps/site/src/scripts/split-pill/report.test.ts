import { test } from "node:test"
import assert from "node:assert/strict"
import { furthest, navTo, pointerOf, pressMemory } from "./report.ts"

test("the furthest moment of the hint only moves on: twitch, pssst, hold", () => {
  assert.equal(furthest("none", undefined), "none")
  assert.equal(furthest("none", "twitch"), "twitch")
  assert.equal(furthest("twitch", "pssst"), "pssst")
  assert.equal(furthest("pssst", "hold"), "hold")
  // A new round starts with a twitch again: what was reached stays.
  assert.equal(furthest("hold", "twitch"), "hold")
  assert.equal(furthest("pssst", "twitch"), "pssst")
  // The words coming back are on screen, but they are not further than "hold me!".
  assert.equal(furthest("hold", "back"), "hold")
  assert.equal(furthest("twitch", "back"), "twitch")
  assert.equal(furthest("pssst", "anything else"), "pssst")
})

test("a round that went straight to its words, as where the pill cannot strain, is pssst", () => {
  let seen = furthest("none", "twitch")
  for (const moment of ["twitch", "pssst", "back"]) seen = furthest(seen, moment)
  assert.equal(seen, "pssst")
})

test("what pressed is a pointer's type, or the keyboard for a click no pointer made", () => {
  assert.equal(pointerOf({ pointerType: "mouse", detail: 1 }), "mouse")
  assert.equal(pointerOf({ pointerType: "touch", detail: 1 }), "touch")
  assert.equal(pointerOf({ pointerType: "pen", detail: 1 }), "pen")
  // Chromium: a click that Enter or a reader made has an empty pointer type and a detail of 0.
  assert.equal(pointerOf({ pointerType: "", detail: 0 }), "key")
  // A browser whose click is not a pointer event: the detail still tells.
  assert.equal(pointerOf({ detail: 0 }), "key")
  assert.equal(pointerOf({ detail: 1 }, "mouse"), "mouse")
  // WebKit: a click is a MouseEvent with no pointer type, and the type is the press's before it.
  assert.equal(pointerOf({ detail: 1 }, "touch"), "touch")
  assert.equal(pointerOf({ detail: 1 }, "pen"), "pen")
  assert.equal(pointerOf({ pointerType: "", detail: 1 }, "touch"), "touch")
  // No press before it: a key's. A click with a detail of 0 is a key's whatever press came before.
  assert.equal(pointerOf({ detail: 1 }), "key")
  assert.equal(pointerOf({ detail: 0 }, "touch"), "key")
  // iOS: a tap's click says "mouse" after a `pointerdown` that said "touch". The press wins (#442).
  assert.equal(pointerOf({ pointerType: "mouse", detail: 1 }, "touch"), "touch")
  assert.equal(pointerOf({ pointerType: "mouse", detail: 1 }, "pen"), "pen")
  // With no press before it, the click's own type is all there is.
  assert.equal(pointerOf({ pointerType: "mouse", detail: 1 }), "mouse")
  assert.equal(pointerOf({ pointerType: "touch", detail: 0 }), "touch")
})

test("iOS: a tap whose click says mouse is a touch, for the pair and for a dead click", () => {
  const press = pressMemory()
  press.note({ pointerType: "touch" })
  assert.equal(press.of({ pointerType: "mouse", detail: 1 }), "touch")
  // The press is spent: the next click, with no press before it, is what it says it is.
  assert.equal(press.of({ pointerType: "mouse", detail: 1 }), "mouse")
})

test("where the pill's link leads is a word of the list, never an address", () => {
  assert.equal(navTo("/cv/"), "cv")
  assert.equal(navTo("/pl/cv/"), "cv")
  assert.equal(navTo("/no/cv/#work"), "cv")
  assert.equal(navTo("/cv?from=x"), "cv")
  assert.equal(navTo("/play/"), "play")
  assert.equal(navTo("/cover/"), "cover")
  assert.equal(navTo("/"), "home")
  assert.equal(navTo("/pl/"), "home")
  assert.equal(navTo("/no"), "home")
  assert.equal(navTo("https://www.linkedin.com/in/someone"), "external")
  assert.equal(navTo("//example.org/cv/"), "external")
  assert.equal(navTo("mailto:someone@example.org"), "external")
  // A place of the site the list does not name is not said at all.
  assert.equal(navTo("/work/some-project/"), undefined)
  assert.equal(navTo("/players/"), undefined)
  assert.equal(navTo("/plays/"), undefined)
  assert.equal(navTo(""), undefined)
  assert.equal(navTo(null), undefined)
})

test("a press is remembered for the one click it makes", () => {
  const press = pressMemory()
  press.note({ pointerType: "touch" })
  assert.equal(press.of({ detail: 1 }), "touch")
  // The press is spent: a click that no press made is a key's.
  assert.equal(press.of({ detail: 1 }), "key")
})
