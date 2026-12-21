import assert from "node:assert/strict"
import { test } from "node:test"
import { ROOMS } from "./private-rooms.ts"
import {
  headScript,
  renderCrumbs,
  renderFoot,
  renderRail,
  renderSkip,
  roomForPage,
} from "./private-shell.ts"

const room = (id: string) => ROOMS.find((r) => r.id === id)!

test("the rail marks only the current room with aria-current", () => {
  const html = renderRail({ room: room("notes") })
  assert.equal(html.match(/aria-current="page"/g)?.length, 1)
  assert.match(html, /href="\/_\/feedback\/" aria-current="page"/)
})

test("the rail has the groups, each a labelled list", () => {
  const html = renderRail({ room: null })
  for (const id of ["testing", "game", "reading", "making", "shipping"])
    assert.match(html, new RegExp(`id="nav-${id}"`))
  assert.match(html, /aria-labelledby="nav-making"/)
})

test("a planned room is marked and hidden by class; a group of only planned rooms too", () => {
  const html = renderRail({ room: null })
  assert.match(
    html,
    /<li class="is-planned"><a class="ui-nav__item is-planned"[^>]*><span class="ui-nav__label">Releases/
  )
  assert.match(
    html,
    /<div class="ui-nav__group is-planned"><p class="ui-nav__heading" id="nav-shipping"/
  )
  assert.doesNotMatch(
    html,
    /<div class="ui-nav__group is-planned"><p class="ui-nav__heading" id="nav-making"/
  )
})

test("built rooms (lab, /ui) get the stage's prefix; the others keep their path", () => {
  assert.match(renderRail({ room: null, prefix: "/_" }), /href="\/_\/lab\/"/)
  assert.match(renderRail({ room: null, prefix: "" }), /href="\/lab\/"/)
  assert.match(renderRail({ room: null, prefix: "" }), /href="\/_\/feedback\/"/)
})

test("sign out is drawn only when asked for", () => {
  assert.doesNotMatch(renderFoot({}), /Sign out/)
  assert.match(renderFoot({ signOut: true }), /Sign out/)
})

test("crumbs: Private / group / room, the last current; a leaf makes the room a link", () => {
  const plain = renderCrumbs(room("lab"), "Lab", { prefix: "/_" })
  assert.match(plain, /<li>Making<\/li><li aria-current="page">Lab<\/li>/)
  const leaf = renderCrumbs(room("lab"), "Lab", { leaf: "The pill", prefix: "/_" })
  assert.match(
    leaf,
    /<li><a href="\/_\/lab\/">Lab<\/a><\/li><li aria-current="page">The pill<\/li>/
  )
})

test("roomForPage finds the room of a built page, with or without the prefix", () => {
  assert.equal(roomForPage("/lab/split-pill/")?.id, "lab")
  assert.equal(roomForPage("/_/ui/primitives/", "/_")?.id, "design-system")
  assert.equal(roomForPage("/cv/"), null)
})

test("the head script reads the theme only when it is given a key", () => {
  assert.match(headScript("fr-theme"), /getItem\("fr-theme"\)/)
  assert.doesNotMatch(headScript(null), /theme/)
  assert.match(headScript(null), /data-show-planned/)
})

test("the skip link points at the target", () => {
  assert.match(renderSkip("pf-content"), /href="#pf-content"/)
})
