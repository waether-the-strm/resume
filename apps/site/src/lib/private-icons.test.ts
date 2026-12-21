import assert from "node:assert/strict"
import { test } from "node:test"
import { icon, isIconName, roomIcon } from "./private-icons.ts"
import { FOOT, ROOMS } from "./private-rooms.ts"

test("every room and every foot item has its icon", () => {
  for (const item of [...ROOMS, ...FOOT]) assert.ok(isIconName(item.id), item.id)
})

test("an icon is decorative, in the text's colour, and takes its place's class", () => {
  const svg = icon("notes", "ui-nav__icon")
  assert.match(svg, /aria-hidden="true"/)
  assert.match(svg, /stroke="currentColor"/)
  assert.match(svg, /class="ui-nav__icon"/)
  assert.equal(roomIcon("no-such-room"), "")
})
