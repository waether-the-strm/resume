// The shell of the private part, /_/ (#496): the rail, the foot, the top bar, the menu sheet, the
// breadcrumb, the skip link, and the two scripts (the planned switch, the theme). Pure string
// functions, so the Worker's frame (worker/private-frame.ts) and the Astro component for the lab
// and /ui (components/PrivateFrame.astro) draw one markup. Its layout CSS is
// styles/private-frame.css. Nothing here imports the Worker or Astro.

import {
  FOOT,
  GROUPS,
  ROOMS,
  crumbs,
  roomHref,
  roomsInGroup,
  type CountId,
  type Room,
} from "./private-rooms.ts"
import { icon, roomIcon } from "./private-icons.ts"

/** The numbers of the rail. `null` is a number that could not be read. */
export type Counts = Partial<Record<CountId, number | null>>

/** The prefix a built page's path gets on this stage (`privatePrefix`). */
export type Prefix = "" | "/_"

export function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/** The words after a count, for a screen reader: "3 new". */
const COUNT_WORDS: Record<CountId, string> = {
  notesNew: " new",
  invitesOpen: " open",
  boardWeek: " this week",
}

/** localStorage key of "Show planned". */
export const PLANNED_KEY = "strm-private-planned"
/** localStorage key of the theme: one for the whole private part and the site (strm-ui's
 *  theme-init.js and lib/prefs.ts read and write it). "light" or "dark"; no key: the system
 *  decides. The Worker's pages and the built pages (the lab, /ui) share it. */
export const THEME_KEY = "strm-theme"
/** The same key, by the name the built pages import. */
export const SITE_THEME_KEY = THEME_KEY
/** Where the Worker's pages kept the theme before (#496): carried over once, then removed. */
export const OLD_THEME_KEY = "fr-theme"

export interface ShellOptions {
  /** The room this page is; null for a page that is no room. */
  room: Room | null
  counts?: Counts
  /** True when the request came through Cloudflare Access: only then is Sign out drawn. */
  signOut?: boolean | undefined
  prefix?: Prefix
}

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

function navItem(room: Room, current: Room | null, counts: Counts, prefix: Prefix): string {
  const here = current?.id === room.id
  return `<li${room.status === "planned" ? ` class="is-planned"` : ""}><a class="ui-nav__item${stateClass(room.status)}" href="${esc(roomHref(room, prefix))}"${here ? ` aria-current="page"` : ""}>${roomIcon(room.id, "ui-nav__icon")}<span class="ui-nav__label">${esc(room.title)}</span>${tag(room)}${countChip(room, counts)}</a></li>`
}

/** The nav: the Overview, then each group. `ids` keeps the heading ids of two copies apart. */
function renderNav(ids: string, current: Room | null, counts: Counts, prefix: Prefix): string {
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

/**
 * The rail's foot: the planned foot items, which scroll with the nav, then the island (#496, Jan
 * 22 Dec), stuck to the bottom of the rail and of the menu sheet while the nav scrolls under it
 * and fades out. Settings across the top row opens a panel inside the island, upwards: the theme
 * and "Show planned" (later: clearing this browser's cache). Below it, side by side, the way back
 * to strm.dev and Sign out where Access is the gate. Without JavaScript only the bottom row is
 * drawn, since both settings need a script.
 */
export function renderFoot(options: Pick<ShellOptions, "signOut">): string {
  const planned = FOOT.map(
    (item) =>
      `<li class="is-planned"><span class="ui-nav__item is-planned" title="${esc(item.line)} (${esc(item.ref)})">${roomIcon(item.id, "ui-nav__icon")}<span class="ui-nav__label">${esc(item.title)}</span>${tag(item)}</span></li>`
  ).join("")
  const signOut = options.signOut
    ? `<a class="pf-controls__btn" href="/cdn-cgi/access/logout">${icon("sign-out")}<span>Sign out</span></a>`
    : ""
  return `<ul class="ui-nav__list pf-foot__planned">${planned}</ul>
<div class="pf-foot">
<div class="pf-controls" data-pf-island>
<div class="pf-settings pf-js-only" id="pf-settings" role="group" aria-label="Settings" inert>
<div class="pf-settings__inner">
<label class="ui-switch pf-controls__switch"><input type="checkbox" role="switch" class="ui-switch__input" data-pf-theme><span class="ui-switch__track" aria-hidden="true"></span><span class="ui-switch__label">${icon("moon")}Dark theme</span></label>
<label class="ui-switch pf-controls__switch"><input type="checkbox" role="switch" class="ui-switch__input" data-pf-planned><span class="ui-switch__track" aria-hidden="true"></span><span class="ui-switch__label">${icon("plan")}Show planned</span></label>
</div>
</div>
<button type="button" class="pf-controls__wide pf-js-only" data-pf-settings aria-expanded="false" aria-controls="pf-settings">${icon("settings")}<span>Settings</span>${icon("chevron", "pf-ico pf-controls__chev")}</button>
<div class="pf-controls__row">
<a class="pf-controls__btn" href="/">${icon("back")}<span>strm.dev</span></a>
${signOut}
</div>
</div>
</div>`
}

/**
 * The breadcrumb: Private / group / room. `leaf` is a page inside a room (a lab's own page): the
 * room then links to itself and the leaf is the current one.
 */
export function renderCrumbs(
  room: Room | null,
  title: string,
  options: { leaf?: string | undefined; prefix?: Prefix } = {}
): string {
  const { leaf, prefix = "" } = options
  const trail = room ? crumbs(room) : ["Private", title]
  if (leaf) trail.push(leaf)
  const last = trail.length - 1
  const items = trail
    .map((text, i) => {
      if (i === last) return `<li aria-current="page">${esc(text)}</li>`
      if (i === 0) return `<li><a href="/_/">${esc(text)}</a></li>`
      if (leaf && room && i === last - 1)
        return `<li><a href="${esc(roomHref(room, prefix))}">${esc(text)}</a></li>`
      return `<li>${esc(text)}</li>`
    })
    .join("")
  return `<nav class="pf-crumbs" aria-label="Breadcrumb"><ol>${items}</ol></nav>`
}

export function renderSkip(target = "main"): string {
  return `<a class="pf-skip" href="#${esc(target)}">Skip to the content</a>`
}

/** The top bar: the room's name and the Menu button (a link to the rail without JavaScript).
 *  `parent` is the room a page inside it belongs to (a full-screen lab): the bar then reads
 *  "Lab / The pill that splits", with the room a link back. */
export function renderBar(where: string, parent?: { title: string; href: string }): string {
  const up = parent
    ? `<a class="pf-bar__up" href="${esc(parent.href)}">${esc(parent.title)}</a><span class="pf-bar__sep" aria-hidden="true"> / </span>`
    : ""
  return `<header class="pf-bar">
  <p class="pf-bar__title"><span class="pf-bar__brand">private · </span>${up}${esc(where)}</p>
  <a class="pf-menu" href="#pf-rail" data-pf-menu aria-haspopup="dialog" aria-expanded="false" aria-label="Menu" title="Menu">${icon("menu")}</a>
</header>`
}

/** The rail: brand, the nav, the foot. */
export function renderRail(options: ShellOptions): string {
  const { room, counts = {}, prefix = "" } = options
  return `<aside class="pf-rail" id="pf-rail" aria-label="Private rooms">
<div class="pf-rail__inner">
<p class="pf-brand"><a href="/_/">strm.dev</a><span>private · /_/</span></p>
${renderNav("nav-", room, counts, prefix)}
<div class="pf-nav-gap"></div>
${renderFoot(options)}
</div>
</aside>`
}

/** The menu sheet: an empty dialog; the script fills it from the rail when first opened. */
export function renderSheet(): string {
  return `<dialog class="ui-overlay ui-overlay--from-start pf-sheet" id="pf-sheet" aria-label="Menu"><div class="pf-sheet__close"><button type="button" data-pf-close aria-label="Close" title="Close">${icon("close")}</button></div><div class="pf-sheet__body"></div></dialog>`
}

/** A built page's own path: without the stage's prefix, with a trailing slash. A production
 *  build renders `/ui/…` and moves it under `/_/` afterwards, while the links it draws already
 *  carry the prefix: compare two addresses only through this. */
export function pagePath(pathname: string, prefix: Prefix = ""): string {
  const bare =
    prefix && pathname.startsWith(`${prefix}/`) ? pathname.slice(prefix.length) : pathname
  return bare.replace(/\/?$/, "/")
}

/** True when a link drawn on a built page leads to the page itself. */
export function isSamePage(href: string, pathname: string, prefix: Prefix = ""): boolean {
  return pagePath(href, prefix) === pagePath(pathname, prefix)
}

/** The room a built page (`/lab/…`, `/ui/…`, with the stage's prefix) belongs to. */
export function roomForPage(pathname: string, prefix: Prefix = ""): Room | null {
  const bare = pagePath(pathname, prefix)
  return ROOMS.find((room) => room.page && bare.startsWith(room.path)) ?? null
}

/** In the head, before paint: "Show planned" from this browser's storage, and the theme when
 *  `themeKey` is given (the site's pages have strm-ui's theme-init.js for that). On every page a
 *  theme stored under the old key is carried over once, unless one is already stored under the
 *  shared key, and the old key is removed. */
export function headScript(themeKey: string | null): string {
  const theme = themeKey
    ? `
    const theme = localStorage.getItem("${themeKey}")
    if (theme === "light" || theme === "dark") root.dataset.theme = theme`
    : ""
  return `{
  const root = document.documentElement
  root.classList.add("js")
  try {
    const old = localStorage.getItem("${OLD_THEME_KEY}")
    if (old !== null) {
      if ((old === "light" || old === "dark") && localStorage.getItem("${THEME_KEY}") === null) {
        localStorage.setItem("${THEME_KEY}", old)
        root.dataset.theme = old
      }
      localStorage.removeItem("${OLD_THEME_KEY}")
    }${theme}
    if (localStorage.getItem("${PLANNED_KEY}") === "on") root.setAttribute("data-show-planned", "")
  } catch {}
}`
}

/** The frame's behaviour: the planned switch, the theme, the sheet. Every switch of a copy of
 *  the rail (the sheet has one) is kept the same, by events on the document. */
export function frameScript(themeKey: string): string {
  return `{
  const root = document.documentElement
  const store = (key, value) => { try { localStorage.setItem(key, value) } catch {} }
  const planned = () => root.hasAttribute("data-show-planned")
  const dark = () => root.dataset.theme === "dark" || (!root.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches)
  const sync = () => {
    for (const box of document.querySelectorAll("[data-pf-planned]")) box.checked = planned()
    for (const box of document.querySelectorAll("[data-pf-theme]")) box.checked = dark()
  }
  document.addEventListener("change", (event) => {
    if (!(event.target instanceof Element)) return
    if (event.target.matches("[data-pf-theme]")) {
      const next = event.target.checked ? "dark" : "light"
      root.dataset.theme = next
      store("${themeKey}", next)
      sync()
      return
    }
    if (!event.target.matches("[data-pf-planned]")) return
    if (event.target.checked) root.setAttribute("data-show-planned", "")
    else root.removeAttribute("data-show-planned")
    store("${PLANNED_KEY}", planned() ? "on" : "off")
    sync()
  })
  // Settings: the panel unfolds inside the island, upwards. Each copy of the island (the rail's,
  // the sheet's) opens on its own; Escape inside it closes it and gives the focus back.
  const setOpen = (island, open) => {
    const button = island.querySelector("[data-pf-settings]")
    const panel = island.querySelector(".pf-settings")
    if (!button || !panel) return
    button.setAttribute("aria-expanded", String(open))
    panel.inert = !open
    island.toggleAttribute("data-open", open)
  }
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null
    const button = target?.closest("[data-pf-settings]")
    if (!button) return
    const island = button.closest("[data-pf-island]")
    if (island) setOpen(island, !island.hasAttribute("data-open"))
  })
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !(event.target instanceof Element)) return
    const island = event.target.closest("[data-pf-island][data-open]")
    if (!island) return
    event.preventDefault()
    event.stopPropagation()
    setOpen(island, false)
    island.querySelector("[data-pf-settings]")?.focus()
  })
  // The control stays true whoever changes the theme: a page's own switch (lib/prefs.ts writes
  // the attribute), the system's scheme, or another tab (the storage event).
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-theme"] })
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", sync)
  addEventListener("storage", (event) => {
    if (event.key !== "${themeKey}") return
    if (event.newValue === "light" || event.newValue === "dark") root.dataset.theme = event.newValue
    else if (event.newValue === null) delete root.dataset.theme
  })
  sync()

  // The island covers the end of the nav that scrolls under it. Its height, kept on the scroller,
  // is the scroll padding at the end, so a link that takes the focus is scrolled clear of it.
  const watchFoot = (scroller) => {
    const foot = scroller?.querySelector(".pf-foot")
    if (!foot || typeof ResizeObserver !== "function") return
    new ResizeObserver(() => scroller.style.setProperty("--pf-foot-block", foot.offsetHeight + "px")).observe(foot)
  }
  watchFoot(document.getElementById("pf-rail"))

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
        for (const el of copy.querySelectorAll("[aria-controls]")) el.setAttribute("aria-controls", "s-" + el.getAttribute("aria-controls"))
        body.append(copy)
        watchFoot(body)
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
}
