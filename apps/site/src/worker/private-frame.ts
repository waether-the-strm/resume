// The frame of /_/ (#496): one HTML document for every page the Worker draws under the private
// part. A rail on the left on a desktop (the nav, the foot), a top bar with a Menu on a phone
// (the same nav as a sheet, a `ui-overlay` dialog). It renders the model in lib/private-rooms.ts;
// the primitives (`ui-nav`, `ui-count`, `ui-tag`, `ui-stat`, `ui-switch`) are strm-ui's, this
// file writes only the page's layout (`pf-` classes), from tier 2 tokens.
//
// Without JavaScript: the rail is plain links (on a phone it is below the content, and the Menu
// is a link to it), planned rooms stay hidden, the theme follows the system.

import {
  APP_CSS_PATH,
  FOOT,
  GROUPS,
  ROOMS,
  crumbs,
  roomHref,
  roomsInGroup,
  type CountId,
  type Room,
} from "../lib/private-rooms.ts"
import { esc } from "./feedback-page/shared.ts"

/** The numbers of the rail. `null` is a number that could not be read. */
export type Counts = Partial<Record<CountId, number | null>>

export interface FrameOptions {
  url: URL
  /** The room this page is; null for a page that is no room. */
  room: Room | null
  /** The page's h1 (and the document title). */
  title: string
  /** The main column, below the h1. */
  body: string
  /** A page's own CSS, after the frame's. */
  style?: string
  /** A page's own script, at the end of the body. */
  script?: string
  /** Href of the built strm-ui stylesheet, when the Worker found it. */
  stylesheet: string | null
  counts?: Counts
  /** True when the request came through Cloudflare Access: only then is Sign out drawn. */
  signOut?: boolean
  /** The prefix a built page's path gets on this stage (`privatePrefix`). */
  prefix?: "" | "/_"
}

/** The words after a count, for a screen reader: "3 new". */
const COUNT_WORDS: Record<CountId, string> = {
  notesNew: " new",
  invitesOpen: " open",
  boardWeek: " this week",
}

/** localStorage key of "Show planned". */
export const PLANNED_KEY = "strm-private-planned"
/** localStorage key of the theme, shared with the feedback panel (feedback-page/shared.ts). */
export const THEME_KEY = "fr-theme"

function tag(room: { status: string }): string {
  if (room.status === "soon") return `<span class="ui-tag">soon</span>`
  if (room.status === "planned") return `<span class="ui-tag ui-tag--planned">planned</span>`
  return ""
}

function stateClass(status: string): string {
  return status === "soon" ? " is-soon" : status === "planned" ? " is-planned" : ""
}

function countChip(room: Room, counts: Counts): string {
  if (!room.count) return ""
  const value = counts[room.count]
  const shown = typeof value === "number" && value > 0
  return `<span class="ui-count" data-count="${room.count}"${shown ? "" : " hidden"}><span data-n>${shown ? value : ""}</span><span class="ui-visually-hidden">${COUNT_WORDS[room.count]}</span></span>`
}

function navItem(room: Room, current: Room | null, counts: Counts, prefix: "" | "/_"): string {
  const here = current?.id === room.id
  return `<li${room.status === "planned" ? ` class="is-planned"` : ""}><a class="ui-nav__item${stateClass(room.status)}" href="${esc(roomHref(room, prefix))}"${here ? ` aria-current="page"` : ""}><span class="ui-nav__label">${esc(room.title)}</span>${tag(room)}${countChip(room, counts)}</a></li>`
}

/** The nav: the Overview, then each group. `ids` keeps the heading ids of two copies apart. */
function renderNav(ids: string, current: Room | null, counts: Counts, prefix: "" | "/_"): string {
  const top = ROOMS.filter((room) => room.group === null)
    .map((room) => navItem(room, current, counts, prefix))
    .join("")
  const groups = GROUPS.map((group) => {
    const rooms = roomsInGroup(group.id)
    if (rooms.length === 0) return ""
    const allPlanned = rooms.every((room) => room.status === "planned")
    const heading = `${ids}${group.id}`
    return `<div class="ui-nav__group${allPlanned ? " is-planned" : ""}"><p class="ui-nav__heading" id="${heading}">${esc(group.title)}</p><ul class="ui-nav__list" aria-labelledby="${heading}">${rooms.map((room) => navItem(room, current, counts, prefix)).join("")}</ul></div>`
  }).join("")
  return `<nav class="ui-nav" aria-label="Private"><div class="ui-nav__group"><ul class="ui-nav__list">${top}</ul></div>${groups}</nav>`
}

const SUN = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="2.75"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/></svg>`

function renderFoot(options: FrameOptions): string {
  const planned = FOOT.map(
    (item) =>
      `<li class="is-planned"><span class="ui-nav__item is-planned" title="${esc(item.line)} (${esc(item.ref)})"><span class="ui-nav__label">${esc(item.title)}</span>${tag(item)}</span></li>`
  ).join("")
  const signOut = options.signOut
    ? `<li><a class="ui-nav__item" href="/cdn-cgi/access/logout"><span class="ui-nav__label">Sign out</span></a></li>`
    : ""
  return `<div class="pf-foot">
<ul class="ui-nav__list">${planned}
<li class="pf-js-only"><label class="ui-switch"><input type="checkbox" role="switch" class="ui-switch__input" data-pf-planned><span class="ui-switch__track" aria-hidden="true"></span><span class="ui-switch__label">Show planned</span></label></li>
<li class="pf-js-only"><button type="button" class="ui-nav__item pf-theme" data-pf-theme>${SUN}<span class="ui-nav__label" data-pf-theme-label>Theme</span></button></li>
${signOut}
<li><a class="ui-nav__item" href="/"><span class="ui-nav__label">← strm.dev</span></a></li>
</ul>
</div>`
}

function renderCrumbs(room: Room | null, title: string): string {
  const trail = room ? crumbs(room) : ["Private", title]
  const last = trail.length - 1
  const items = trail
    .map((text, i) => {
      if (i === last) return `<li aria-current="page">${esc(text)}</li>`
      if (i === 0) return `<li><a href="/_/">${esc(text)}</a></li>`
      return `<li>${esc(text)}</li>`
    })
    .join("")
  return `<nav class="pf-crumbs" aria-label="Breadcrumb"><ol>${items}</ol></nav>`
}

/** In the head, before paint: the theme and "Show planned" from this browser's storage. */
const HEAD_SCRIPT = `{
  const root = document.documentElement
  root.classList.add("js")
  try {
    const theme = localStorage.getItem("${THEME_KEY}")
    if (theme === "light" || theme === "dark") root.dataset.theme = theme
    if (localStorage.getItem("${PLANNED_KEY}") === "on") root.setAttribute("data-show-planned", "")
  } catch {}
}`

/** The frame's behaviour: the planned switch, the theme, the sheet. Every switch of a copy of
 *  the rail (the sheet has one) is kept the same, by events on the document. */
const FRAME_SCRIPT = `{
  const root = document.documentElement
  const store = (key, value) => { try { localStorage.setItem(key, value) } catch {} }
  const planned = () => root.hasAttribute("data-show-planned")
  const dark = () => root.dataset.theme === "dark" || (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches)
  const sync = () => {
    for (const box of document.querySelectorAll("[data-pf-planned]")) box.checked = planned()
    for (const label of document.querySelectorAll("[data-pf-theme-label]")) label.textContent = dark() ? "Theme: dark" : "Theme: light"
  }
  document.addEventListener("change", (event) => {
    if (!(event.target instanceof Element) || !event.target.matches("[data-pf-planned]")) return
    if (event.target.checked) root.setAttribute("data-show-planned", "")
    else root.removeAttribute("data-show-planned")
    store("${PLANNED_KEY}", planned() ? "on" : "off")
    sync()
  })
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest("[data-pf-theme]")) {
      const next = dark() ? "light" : "dark"
      root.dataset.theme = next
      store("${THEME_KEY}", next)
      sync()
    }
  })
  sync()

  // The sheet: a copy of the rail, built when first opened, closed by Escape (the dialog does),
  // a link, or the backdrop.
  const sheet = document.getElementById("pf-sheet")
  const rail = document.getElementById("pf-rail")
  const menu = document.querySelector("[data-pf-menu]")
  if (sheet && rail && menu && typeof sheet.showModal === "function") {
    const open = (event) => {
      event.preventDefault()
      const body = sheet.querySelector(".pf-sheet__body")
      if (!body.firstElementChild) {
        const copy = rail.querySelector(".pf-rail__inner").cloneNode(true)
        for (const el of copy.querySelectorAll("[id]")) el.id = "s-" + el.id
        for (const el of copy.querySelectorAll("[aria-labelledby]")) el.setAttribute("aria-labelledby", "s-" + el.getAttribute("aria-labelledby"))
        body.append(copy)
        sync()
      }
      sheet.showModal()
      menu.setAttribute("aria-expanded", "true")
    }
    menu.addEventListener("click", open)
    sheet.addEventListener("close", () => menu.setAttribute("aria-expanded", "false"))
    sheet.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null
      if (event.target === sheet || target?.closest("[data-pf-close]") || target?.closest("a[href]")) sheet.close()
    })
  }
}`

const FRAME_STYLE = `
:root{interpolate-size:allow-keywords;color-scheme:light dark}
:root[data-theme="light"]{color-scheme:light}
:root[data-theme="dark"]{color-scheme:dark}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font-family:var(--font,system-ui,sans-serif);font-size:var(--type-body-size);font-weight:var(--type-body-weight);line-height:var(--type-body-leading)}
a{color:var(--link)}
.pf-skip{position:absolute;inset-inline-start:var(--space-snug);inset-block-start:var(--space-snug);z-index:30;padding:var(--space-tight) var(--space-snug);border-radius:var(--radius-control);background:var(--paper-raised);color:var(--ink);translate:0 -200%;transition:translate var(--motion-micro) var(--ease-out)}
.pf-skip:focus-visible{translate:0 0}
:focus-visible{outline:2px solid var(--focus-ring);outline-offset:2px}

/* Phone first: the bar on top, the content, then (without JS) the rail. */
.pf{display:grid;grid-template-columns:minmax(0,1fr);min-block-size:100dvh}
.pf-bar{position:sticky;inset-block-start:0;z-index:10;display:flex;align-items:center;justify-content:space-between;gap:var(--space-base);padding:var(--space-snug) var(--space-base);background:var(--paper);border-block-end:1px solid var(--line)}
.pf-bar__title{margin:0;font-size:var(--type-label-size);font-weight:600;letter-spacing:var(--type-label-tracking)}
.pf-bar__brand{color:var(--ink-mute);font-weight:400}
.pf-menu{display:inline-flex;align-items:center;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--line);border-radius:var(--radius-control);color:var(--ink);text-decoration:none;font-size:var(--type-label-size);transition:border-color var(--motion-micro) var(--ease-out),background-color var(--motion-micro) var(--ease-out)}
.pf-menu:hover{border-color:var(--ink-mute)}
.pf-main{min-inline-size:0;padding:var(--space-block) var(--space-base) var(--space-section)}
.pf-main>*{max-inline-size:68rem}
.pf-rail{order:3;padding:var(--space-block) var(--space-base);border-block-start:1px solid var(--line)}
.pf-rail__inner{display:flex;flex-direction:column;min-block-size:100%}
.pf-nav-gap{block-size:var(--space-block)}
.pf-brand{margin:0 0 var(--space-base);font-size:var(--type-label-size);line-height:1.3}
.pf-brand a{color:var(--ink);text-decoration:none;font-weight:600}
.pf-brand span{display:block;color:var(--ink-mute)}
.pf-foot{margin-block-start:auto;padding-block-start:var(--space-base);border-block-start:1px solid var(--line)}
.pf-foot ul{margin:0;padding:0;list-style:none}
.pf-theme{inline-size:100%;border:0;background:transparent;font:inherit;text-align:start;cursor:pointer;display:flex;align-items:center;gap:var(--space-snug)}
.pf-theme .ui-nav__label{margin:0;flex:none}
.pf-theme svg{inline-size:1.1rem;block-size:1.1rem;flex:none}
html:not(.js) .pf-js-only{display:none}
html.js .pf-rail{display:none}

.pf-crumbs ol{display:flex;flex-wrap:wrap;gap:var(--space-tight);margin:0 0 var(--space-snug);padding:0;list-style:none;font-size:var(--type-micro-size);color:var(--ink-mute)}
.pf-crumbs li+li::before{content:"/";margin-inline-end:var(--space-tight);color:var(--ink-soft)}
.pf-crumbs a{color:inherit}
.pf-title{margin:0 0 var(--space-block);font-size:var(--type-title-size);font-weight:var(--type-title-weight);line-height:var(--type-title-leading);letter-spacing:var(--type-title-tracking)}

/* The sheet: from the end edge, over the page. */
.pf-sheet{margin:0;margin-inline-start:auto;inline-size:min(20rem,88vw);max-inline-size:none;block-size:100dvh;max-block-size:none;background:var(--paper);color:var(--ink);border-inline-start:1px solid var(--line)}
.pf-sheet[open]{display:flex;flex-direction:column}
.pf-sheet__body{flex:1;min-block-size:0;overflow-y:auto;overscroll-behavior:contain;padding:0 var(--space-base) var(--space-base)}
.pf-sheet__close{display:flex;justify-content:flex-end;padding:var(--space-snug) var(--space-base)}
.pf-sheet__close button{min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--line);border-radius:var(--radius-control);background:transparent;color:var(--ink);font:inherit;cursor:pointer}

/* Planned: hidden unless the switch is on; it fades and grows in place. */
.pf .is-planned,.pf-sheet .is-planned{transition:opacity var(--motion-enter) var(--ease-out),block-size var(--motion-enter) var(--ease-out),display var(--motion-enter) allow-discrete;overflow:clip;overflow-clip-margin:4px}
html:not([data-show-planned]) .pf .is-planned,html:not([data-show-planned]) .pf-sheet .is-planned{display:none;opacity:0;block-size:0}
@starting-style{html[data-show-planned] .pf .is-planned{opacity:0;block-size:0}}

/* The Overview and the placeholder rooms share these. */
.pf-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(13rem,1fr));gap:var(--space-base);margin:0 0 var(--space-block);padding:0;list-style:none}
.pf-tiles>li{display:grid}
.pf-rooms{margin:0;padding:0;list-style:none;border-block-start:1px solid var(--line)}
.pf-rooms li{display:grid;grid-template-columns:minmax(0,14rem) minmax(0,1fr);gap:var(--space-base);align-items:baseline;padding:var(--space-snug) 0;border-block-end:1px solid var(--line)}
.pf-rooms li.is-soon{color:var(--ink-mute)}
.pf-rooms p{margin:0;color:var(--ink-mute)}
.pf-h2{margin:var(--space-block) 0 var(--space-snug);font-size:var(--type-label-size);font-weight:600;letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.pf-lead{max-inline-size:40rem;margin:0 0 var(--space-block);font-size:var(--type-lead-size);line-height:var(--type-lead-leading)}
.pf-meta{display:flex;flex-wrap:wrap;gap:var(--space-snug);align-items:center;margin:0 0 var(--space-base);color:var(--ink-mute)}

@media (max-width:520px){.pf-rooms li{grid-template-columns:minmax(0,1fr);gap:0}}

/* Desktop: the rail on the left, sticky; the bar and the sheet are not drawn. */
@media (min-width:761px){
  .pf{grid-template-columns:15.5rem minmax(0,1fr);align-items:start}
  .pf-bar,.pf-sheet{display:none}
  .pf-rail,html.js .pf-rail{display:block;order:0;grid-column:1;grid-row:1;position:sticky;inset-block-start:0;block-size:100dvh;overflow-y:auto;padding:var(--space-block) var(--space-snug) var(--space-base) var(--space-base);border-block-start:0;border-inline-end:1px solid var(--line)}
  .pf-main{grid-column:2;grid-row:1;padding:var(--space-section) var(--space-block) var(--space-stage)}
}
`

/** The whole document of a private page. */
export function renderFrame(options: FrameOptions): string {
  const { room, counts = {}, prefix = "" } = options
  const link = options.stylesheet ? `<link rel="stylesheet" href="${esc(options.stylesheet)}">` : ""
  const app = `<link rel="stylesheet" href="${APP_CSS_PATH}">`
  const nav = renderNav("nav-", room, counts, prefix)
  const where = room?.title ?? options.title
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${esc(options.title)} · Private · strm.dev</title>
<script>${HEAD_SCRIPT}</script>
${link}
${app}
<style>${FRAME_STYLE}${options.style ?? ""}</style>
</head>
<body>
<a class="pf-skip" href="#main">Skip to the content</a>
<div class="pf">
<header class="pf-bar">
  <p class="pf-bar__title"><span class="pf-bar__brand">private · </span>${esc(where)}</p>
  <a class="pf-menu" href="#pf-rail" data-pf-menu aria-haspopup="dialog" aria-expanded="false">Menu</a>
</header>
<main class="pf-main" id="main" tabindex="-1">
${renderCrumbs(room, options.title)}
<h1 class="pf-title">${esc(options.title)}</h1>
${options.body}
</main>
<aside class="pf-rail" id="pf-rail" aria-label="Private rooms">
<div class="pf-rail__inner">
<p class="pf-brand"><a href="/_/">strm.dev</a><span>private · /_/</span></p>
${nav}
<div class="pf-nav-gap"></div>
${renderFoot(options)}
</div>
</aside>
</div>
<dialog class="ui-overlay ui-overlay--from-end pf-sheet" id="pf-sheet" aria-label="Menu"><div class="pf-sheet__close"><button type="button" data-pf-close>Close</button></div><div class="pf-sheet__body"></div></dialog>
<script>${FRAME_SCRIPT}</script>
${options.script ? `<script>${options.script}</script>` : ""}
</body>
</html>
`
}
