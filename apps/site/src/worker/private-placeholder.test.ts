import assert from "node:assert/strict"
import { test } from "node:test"
import { ROOMS } from "../lib/private-rooms.ts"
import { placeholderMeta, renderPlaceholder } from "./private-placeholder.ts"

const unbuilt = ROOMS.filter((r) => r.status !== "live")

test("every soon or planned room says what will be here, in 2 to 5 items", () => {
  // Usage went live (#415); the others are still unbuilt.
  assert.ok(unbuilt.length >= 6)
  for (const room of unbuilt) {
    assert.ok(room.will && room.will.length >= 2 && room.will.length <= 5, room.id)
  }
})

test("a placeholder draws a labelled sketch with empty values; the head's line says its status and where it is tracked", () => {
  for (const room of unbuilt) {
    const meta = placeholderMeta(room)
    assert.match(
      meta,
      room.status === "planned" ? /ui-tag--planned">planned</ : /ui-tag">soon</,
      room.id
    )
    assert.match(meta, /Not built yet\./, room.id)
    if (room.ref) assert.match(meta, /Tracked in /, room.id)
    const html = renderPlaceholder(room)
    assert.doesNotMatch(html, /Not built yet|Tracked in/, room.id)
    assert.match(html, /What will be here/, room.id)
    assert.match(html, /sketch, no data/, room.id)
    assert.match(html, new RegExp(`Sketch: ${room.title}`), room.id)
    for (const m of html.matchAll(/class="ui-stat__value">([^<]*)</g)) {
      assert.equal(m[1], "–", room.id)
    }
    for (const m of html.matchAll(/<span class="ph-bar" aria-hidden="true">/g)) assert.ok(m)
    assert.doesNotMatch(html, /<td>[^<]*\d/, room.id)
  }
})
