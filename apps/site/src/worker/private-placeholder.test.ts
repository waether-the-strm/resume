import assert from "node:assert/strict"
import { test } from "node:test"
import { ROOMS } from "../lib/private-rooms.ts"
import { renderPlaceholder } from "./private-placeholder.ts"

const unbuilt = ROOMS.filter((r) => r.status !== "live")

test("every soon or planned room says what will be here, in 2 to 5 items", () => {
  // Usage went live (#415); the others are still unbuilt.
  assert.ok(unbuilt.length >= 6)
  for (const room of unbuilt) {
    assert.ok(room.will && room.will.length >= 2 && room.will.length <= 5, room.id)
  }
})

test("a placeholder draws a labelled sketch with empty values and keeps its tracking line", () => {
  for (const room of unbuilt) {
    const html = renderPlaceholder(room)
    assert.match(html, /What will be here/, room.id)
    assert.match(html, /sketch, no data/, room.id)
    assert.match(html, new RegExp(`Sketch: ${room.title}`), room.id)
    assert.match(html, /Tracked in/, room.id)
    for (const m of html.matchAll(/class="ui-stat__value">([^<]*)</g)) {
      assert.equal(m[1], "–", room.id)
    }
    for (const m of html.matchAll(/<span class="ph-bar" aria-hidden="true">/g)) assert.ok(m)
    assert.doesNotMatch(html, /<td>[^<]*\d/, room.id)
  }
})
