import assert from "node:assert/strict"
import { test } from "node:test"
import { ROOMS } from "./private-rooms.ts"
import {
  SITE_THEME_KEY,
  THEME_KEY,
  headScript,
  isSamePage,
  pagePath,
  renderBar,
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
    /<li class="is-planned"><a class="ui-nav__item is-planned"[^>]*><svg class="ui-nav__icon"[^]*?<span class="ui-nav__label">Releases/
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

/** Runs a head script on a fake document and storage; returns the theme and the storage. */
function runHead(script: string, stored: Record<string, string>) {
  const store = new Map(Object.entries(stored))
  const attrs = new Map<string, string>()
  const root = {
    dataset: {} as Record<string, string>,
    classList: { add: () => {} },
    setAttribute: (name: string, value: string) => attrs.set(name, value),
  }
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  }
  new Function("document", "localStorage", script)({ documentElement: root }, localStorage)
  return { theme: root.dataset.theme, store: Object.fromEntries(store), attrs }
}

test("the head script reads the shared theme key only when it is given one", () => {
  assert.equal(THEME_KEY, "strm-theme")
  assert.equal(SITE_THEME_KEY, THEME_KEY)
  assert.equal(runHead(headScript(THEME_KEY), { "strm-theme": "dark" }).theme, "dark")
  assert.equal(runHead(headScript(null), { "strm-theme": "dark" }).theme, undefined)
  assert.equal(
    runHead(headScript(null), { "strm-private-planned": "on" }).attrs.has("data-show-planned"),
    true
  )
})

test("a theme stored under the old key is carried over once, and never over a stored one", () => {
  for (const script of [headScript(THEME_KEY), headScript(null)]) {
    const carried = runHead(script, { "fr-theme": "dark" })
    assert.equal(carried.theme, "dark")
    assert.deepEqual(carried.store, { "strm-theme": "dark" })
    const kept = runHead(script, { "fr-theme": "dark", "strm-theme": "light" })
    assert.deepEqual(kept.store, { "strm-theme": "light" })
    assert.deepEqual(runHead(script, { "fr-theme": "nonsense" }).store, {})
  }
})

test("the skip link points at the target", () => {
  assert.match(renderSkip("pf-content"), /href="#pf-content"/)
})

test("the bar names the room; with a parent it links back to it", () => {
  const plain = renderBar("Lab")
  assert.match(plain, /<span class="pf-bar__brand">private · <\/span>Lab<\/p>/)
  assert.doesNotMatch(plain, /pf-bar__up/)
  const inside = renderBar("The pill that splits", { title: "Lab", href: "/_/lab/" })
  assert.match(inside, /<a class="pf-bar__up" href="\/_\/lab\/">Lab<\/a>/)
  assert.match(
    inside,
    /<\/a><span class="pf-bar__sep" aria-hidden="true"> \/ <\/span>The pill that splits<\/p>/
  )
})

test("a built page knows its own links on every stage: the prefix is left out of the comparison", () => {
  // Production renders /ui/… and serves it under /_/; the tab's link already has the prefix.
  assert.equal(isSamePage("/_/ui/primitives/", "/ui/primitives/", "/_"), true)
  assert.equal(isSamePage("/_/ui/", "/ui/primitives/", "/_"), false)
  assert.equal(isSamePage("/_/ui/", "/ui", "/_"), true)
  // A page already under the prefix, and a stage without one.
  assert.equal(isSamePage("/_/ui/", "/_/ui/", "/_"), true)
  assert.equal(isSamePage("/ui/primitives/", "/ui/primitives", ""), true)
  assert.equal(isSamePage("/ui/", "/ui/primitives/", ""), false)
  assert.equal(pagePath("/_/lab/split-pill", "/_"), "/lab/split-pill/")
  assert.equal(roomForPage("/ui/primitives/", "/_")?.id, "design-system")
  assert.equal(roomForPage("/_/lab/split-pill/", "/_")?.id, "lab")
})
