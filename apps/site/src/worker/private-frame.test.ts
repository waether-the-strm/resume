import assert from "node:assert/strict"
import { test } from "node:test"
import { ROOMS } from "../lib/private-rooms.ts"
import { renderFrame, type FrameOptions } from "./private-frame.ts"

const room = (id: string) => ROOMS.find((r) => r.id === id)!
const frame = (over: Partial<FrameOptions> = {}): string =>
  renderFrame({
    url: new URL("https://strm.dev/_/feedback/"),
    room: room("notes"),
    title: "Notes",
    body: "<p>BODY</p>",
    stylesheet: "/_astro/x.css",
    ...over,
  })

test("the frame has a skip link to the main column, one h1, lang and noindex", () => {
  const html = frame()
  assert.match(html, /<a class="pf-skip" href="#main">/)
  assert.match(html, /<main[^>]*id="main"/)
  assert.equal(html.match(/<h1\b/g)?.length, 1)
  assert.match(html, /<html lang="en" class="pf-doc">/)
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/)
  assert.match(html, /<link rel="stylesheet" href="\/_astro\/x.css">/)
  assert.match(html, /<p>BODY<\/p>/)
})

test("only the current room has aria-current in the nav", () => {
  const html = frame()
  const nav = html.slice(
    html.indexOf('<nav class="ui-nav"'),
    html.indexOf("</nav>", html.indexOf('<nav class="ui-nav"'))
  )
  assert.equal(nav.match(/aria-current="page"/g)?.length, 1)
  assert.match(nav, /href="\/_\/feedback\/" aria-current="page"/)
})

test("the breadcrumb is Private / group / room, the last one current", () => {
  const html = frame()
  const crumbs = html.slice(html.indexOf('aria-label="Breadcrumb"'), html.indexOf("</ol>"))
  assert.match(crumbs, /<a href="\/_\/">Private<\/a>/)
  assert.match(crumbs, /<li>Testing<\/li>/)
  assert.match(crumbs, /<li aria-current="page">Notes<\/li>/)
})

test("soon and planned rooms carry their class and tag; planned groups are planned too", () => {
  const html = frame()
  assert.match(html, /class="ui-nav__item is-soon" href="\/_\/docs\/"/)
  assert.match(html, /<span class="ui-tag">soon<\/span>/)
  assert.match(
    html,
    /<li class="is-planned"><a class="ui-nav__item is-planned" href="\/_\/people\/"/
  )
  assert.match(html, /<span class="ui-tag ui-tag--planned">planned<\/span>/)
  assert.match(
    html,
    /<div class="ui-nav__group is-planned"><p class="ui-nav__heading" id="nav-shipping">/
  )
  assert.doesNotMatch(
    html,
    /<div class="ui-nav__group is-planned"><p class="ui-nav__heading" id="nav-testing">/
  )
  // The foot's planned items.
  assert.match(
    html,
    /<span class="ui-nav__item is-planned"[^>]*><svg class="ui-nav__icon"[^]*?<span class="ui-nav__label">This browser/
  )
})

test("Sign out is drawn only when the request came through Access", () => {
  assert.doesNotMatch(frame(), /cdn-cgi\/access\/logout/)
  assert.match(frame({ signOut: true }), /href="\/cdn-cgi\/access\/logout"/)
})

test("the settings, the switches and the sheet exist, and the settings need the script", () => {
  const html = frame()
  assert.match(html, /class="ui-switch__input" data-pf-planned/)
  assert.match(html, /class="ui-switch__input" data-pf-theme/)
  // Both switches are in the island's panel, closed and drawn only with the script.
  assert.match(
    html,
    /<div class="pf-settings pf-js-only" id="pf-settings" role="group" aria-label="Settings" inert>/
  )
  assert.match(
    html,
    /class="pf-controls__wide pf-js-only" data-pf-settings aria-expanded="false" aria-controls="pf-settings"/
  )
  assert.match(html, /<dialog class="ui-overlay ui-overlay--from-start pf-sheet"/)
  // Without the script the Menu is a link to the rail.
  assert.match(html, /<a class="pf-menu" href="#pf-rail"/)
  // The head script reads the shared theme key and the planned key before paint.
  assert.match(html, /localStorage\.getItem\("strm-theme"\)/)
  assert.match(html, /strm-private-planned/)
})

test("a badge is drawn empty and hidden; the page's times go to the frame's script (#545)", () => {
  const fresh = {
    at: "2026-12-22T12:00:00.000Z",
    times: {
      notes: [["2026-12-22T11:00:00.000Z", "note:1"]] as [string, string][],
      invitations: null,
      board: [],
    },
  }
  const html = frame({ fresh })
  assert.match(
    html,
    /data-fresh="notes" hidden><span data-n><\/span><span class="ui-visually-hidden"> new<\/span>/
  )
  assert.match(html, /data-fresh="invitations" hidden/)
  assert.match(html, /data-fresh="board" hidden/)
  const data = /<script type="application\/json" id="pf-fresh">(.*?)<\/script>/.exec(html)
  assert.ok(data, "the badges' data")
  assert.deepEqual(JSON.parse(data[1]!), { ...fresh, room: "notes", keep: true })
  // No data, no block: a built page (the lab, /ui) has no badges.
  assert.doesNotMatch(frame({}), /id="pf-fresh"/)
})

test("a built page's link gets the stage's prefix", () => {
  assert.match(frame({ prefix: "/_" }), /href="\/_\/lab\/"/)
  assert.match(frame({ prefix: "" }), /href="\/lab\/"/)
})

test("a page's title and own style and script are placed", () => {
  const html = frame({ title: "A <b>", style: ".x{}", script: "window.x=1" })
  assert.match(html, /<h1 class="pf-title">A &lt;b&gt;<\/h1>/)
  assert.match(html, /\.x\{\}<\/style>/)
  assert.match(html, /<script>window\.x=1<\/script>/)
})

test("the frame draws a room's head: its actions beside the title, one line under it", () => {
  const html = renderFrame({
    url: new URL("https://strm.dev/_/feedback/"),
    room: null,
    title: "Notes",
    body: "<p>body</p>",
    stylesheet: null,
    meta: "Read today",
    tools: `<a href="/x">Export</a>`,
  })
  assert.match(
    html,
    /<div class="pf-head__row"><h1 class="pf-title">Notes<\/h1><div class="pf-head__tools"><a href="\/x">Export<\/a><\/div><\/div>\n<p class="pf-head__meta">Read today<\/p>\n<\/header>\n<p>body<\/p>/
  )
  const bare = renderFrame({
    url: new URL("https://strm.dev/_/"),
    room: null,
    title: "Overview",
    body: "",
    stylesheet: null,
  })
  assert.ok(!bare.includes("pf-head__tools") && !bare.includes("pf-head__meta"))
})
