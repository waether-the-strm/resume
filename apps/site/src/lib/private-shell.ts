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
  type FreshId,
  type Room,
} from "./private-rooms.ts"
import { icon, roomIcon } from "./private-icons.ts"

/**
 * What the rail's badges count (#545): for each room with a badge, the time of every entry,
 * event or change in it that can be news to Jan (`null`: could not be read). Which of them are
 * new is decided in the browser, against the time this browser last saw the room, so the badge
 * and the marks on the rows are drawn by the frame's script and need JavaScript.
 */
export interface Fresh {
  /** When the page read its data, ISO. A visit marks the room seen up to this time, not later,
   *  so an entry that arrives while the page is open stays new. */
  at: string
  /** Per room, each entry's time (ISO) and its row's key. */
  times: Partial<Record<FreshId, [string, string][] | null>>
  /** False on a filtered view (a persona, one invitation, the revoked list): it marks what it
   *  shows, and the room is not counted as seen. */
  keep?: boolean
}

/** localStorage: per room, the time up to which this browser has seen it (#545). */
export const SEEN_KEY = "strm-private-seen"
/** sessionStorage: the visit to a room that is open in this tab, and the time its marks count
 *  from. It ends when the tab goes to another page; a reload stays in it. */
export const VISIT_KEY = "strm-private-visit"
/** Where the panel kept one "last visit" for all its pages before #545: read once, as the
 *  starting point of a room this browser has never opened. */
export const OLD_SEEN_KEY = "fr-seen"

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

/** The badge of what is new: drawn empty and hidden; the frame's script fills it (#545). */
function freshChip(room: Room): string {
  if (!room.fresh) return ""
  return `<span class="ui-count" data-fresh="${room.id}" hidden><span data-n></span><span class="ui-visually-hidden"> new</span></span>`
}

function navItem(room: Room, current: Room | null, prefix: Prefix): string {
  const here = current?.id === room.id
  return `<li${room.status === "planned" ? ` class="is-planned"` : ""}><a class="ui-nav__item${stateClass(room.status)}" href="${esc(roomHref(room, prefix))}"${here ? ` aria-current="page"` : ""}>${roomIcon(room.id, "ui-nav__icon")}<span class="ui-nav__label">${esc(room.title)}</span>${tag(room)}${freshChip(room)}</a></li>`
}

/** The nav: the Overview, then each group. `ids` keeps the heading ids of two copies apart. */
function renderNav(ids: string, current: Room | null, prefix: Prefix): string {
  const top = ROOMS.filter((room) => room.group === null)
    .map((room) => navItem(room, current, prefix))
    .join("")
  const groups = GROUPS.map((group) => {
    const rooms = roomsInGroup(group.id)
    if (rooms.length === 0) return ""
    const allPlanned = rooms.every((room) => room.status === "planned")
    const heading = `${ids}${group.id}`
    return `<div class="ui-nav__group${allPlanned ? " is-planned" : ""}"><p class="ui-nav__heading" id="${heading}">${esc(group.title)}</p><ul class="ui-nav__list" aria-labelledby="${heading}">${rooms.map((room) => navItem(room, current, prefix)).join("")}</ul></div>`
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
  const { room, prefix = "" } = options
  return `<aside class="pf-rail" id="pf-rail" aria-label="Private rooms">
<div class="pf-rail__inner">
<p class="pf-brand"><a href="/_/">strm.dev</a><span>private · /_/</span></p>
${renderNav("nav-", room, prefix)}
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

/** The data of the badges, for the frame's script; nothing on a page without it (the lab, /ui). */
export function renderFreshData(fresh: Fresh | undefined, room: Room | null): string {
  if (!fresh) return ""
  const data = {
    at: fresh.at,
    room: room?.fresh ? room.id : null,
    keep: fresh.keep !== false,
    times: fresh.times,
  }
  return `<script type="application/json" id="pf-fresh">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
/** How long a row without an arrow must be on screen before its mark counts as seen. */
const SEEN_AFTER_MS = 2500

/**
 * What is new (#545), the rule of the private-dashboard skill: a badge counts only what this
 * browser has not seen yet, and the room marks those same rows in the badge's colour. "Seen" is
 * per room: opening a room starts a visit. In it a row's mark clears where it has been seen (a
 * row with an arrow when it is opened, any other after a moment on screen), eases back, and the
 * badge drops by one; reloads keep what is left. Going to any other page ends the visit, and the
 * rest is gone with the badge. A room never opened here counts from the panel's old "last
 * visit", or the last 7 days.
 */
function freshScript(): string {
  return `
  const freshNode = document.getElementById("pf-fresh")
  let fresh = null
  try { fresh = freshNode ? JSON.parse(freshNode.textContent) : null } catch {}
  // A page with no badges (the lab, /ui) is another page of the panel too: it ends a visit.
  if (!fresh) { try { sessionStorage.removeItem("${VISIT_KEY}") } catch {} }
  if (fresh) {
    const read = (kind, key) => { try { return JSON.parse(window[kind].getItem(key) || "null") } catch { return null } }
    const write = (kind, key, value) => { try { window[kind].setItem(key, JSON.stringify(value)) } catch {} }
    const time = (value) => { const t = typeof value === "string" ? Date.parse(value) : NaN; return Number.isNaN(t) ? null : t }
    const at = time(fresh.at) ?? Date.now()
    const seen = read("localStorage", "${SEEN_KEY}") || {}
    let old = null
    try { old = time(localStorage.getItem("${OLD_SEEN_KEY}")) } catch {}
    const seenOf = (id) => time(seen[id]) ?? old ?? at - ${WEEK_MS}
    let visit = read("sessionStorage", "${VISIT_KEY}")
    if (visit && visit.room !== fresh.room) {
      visit = null
      try { sessionStorage.removeItem("${VISIT_KEY}") } catch {}
    }
    const here = fresh.room
    const since = here ? ((visit && time(visit.since)) ?? seenOf(here)) : null
    if (here && fresh.keep) {
      if (!visit) write("sessionStorage", "${VISIT_KEY}", { room: here, since: new Date(since).toISOString() })
      if (at > (time(seen[here]) ?? -Infinity)) {
        seen[here] = new Date(at).toISOString()
        write("localStorage", "${SEEN_KEY}", seen)
      }
    }
    const cleared = new Set(visit && Array.isArray(visit.cleared) ? visit.cleared : [])
    const counts = {}
    for (const id in fresh.times) {
      const list = fresh.times[id]
      const from = id === here ? since : seenOf(id)
      // A row cleared in this visit is off the badge, but only while it is still in the data: a
      // row deleted since is not taken off twice.
      counts[id] = Array.isArray(list)
        ? list.filter(([t, key]) => (time(t) ?? -Infinity) > from && !(id === here && cleared.has(key))).length
        : 0
    }
    const showCounts = () => {
      for (const chip of document.querySelectorAll("[data-fresh]")) {
        const n = counts[chip.dataset.fresh] || 0
        chip.querySelector("[data-n]").textContent = n > 0 ? String(n) : ""
        chip.hidden = n === 0
      }
    }
    showCounts()
    if (here) {
      root.dataset.pfSince = new Date(since).toISOString()
      // One row's mark clears where it has been seen: a row that opens (its arrow) when it is
      // opened, any other row once it has been on screen for a moment. It eases back and the
      // badge drops by one; what is left clears when the visit ends.
      const clear = (row) => {
        if (!row.classList.contains("pf-fresh") || row.classList.contains("pf-fresh-out")) return
        row.classList.add("pf-fresh-out")
        const done = () => row.classList.remove("pf-fresh", "pf-fresh-out", "pf-fresh--view")
        row.querySelector(".pf-fresh-word")?.remove()
        const wait = parseFloat(getComputedStyle(row).transitionDuration) * 1000 || 0
        setTimeout(done, wait + 50)
        const key = row.dataset.freshKey
        if (key && !cleared.has(key)) {
          cleared.add(key)
          counts[here] = Math.max(0, (counts[here] || 0) - 1)
          showCounts()
          if (fresh.keep) write("sessionStorage", "${VISIT_KEY}", { room: here, since: new Date(since).toISOString(), cleared: [...cleared] })
        }
        document.dispatchEvent(new CustomEvent("pf-fresh"))
      }
      const watch = typeof IntersectionObserver === "function" ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const row = entry.target
          clearTimeout(row.pfFreshTimer)
          if (entry.isIntersecting) row.pfFreshTimer = setTimeout(() => { if (document.visibilityState === "visible") { watch.unobserve(row); clear(row) } }, ${SEEN_AFTER_MS})
        }
      }, { threshold: 0.9 }) : null
      for (const row of document.querySelectorAll("#main [data-fresh-at]")) {
        const t = time(row.dataset.freshAt)
        if (t === null || t <= since || cleared.has(row.dataset.freshKey)) continue
        row.classList.add("pf-fresh")
        const opener = row.querySelector(":scope > .ui-expand__trigger")
        // The colour is not the only sign: a screen reader hears "new" with the row.
        const word = document.createElement("span")
        word.className = "ui-visually-hidden pf-fresh-word"
        word.textContent = ", new"
        ;(opener || row).append(word)
        if (opener) opener.addEventListener("click", () => clear(row), { once: true })
        else {
          row.classList.add("pf-fresh--view")
          if (watch) watch.observe(row)
        }
        // A folded list keeps its fold; its arrow takes the badge's colour while a new row is
        // inside, so nothing new is hidden.
        const summary = row.parentElement?.closest("details")?.querySelector(":scope > summary")
        if (summary && !summary.classList.contains("pf-fresh-fold")) {
          summary.classList.add("pf-fresh-fold")
          const said = document.createElement("span")
          said.className = "ui-visually-hidden"
          said.textContent = ", new inside"
          summary.append(said)
        }
      }
    }
  }
`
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
${freshScript()}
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

  // Segments (strm-ui ui-segs): one row that scrolls sideways when the column is narrow. The
  // track says which edge has more behind it (the CSS fades that edge), the chosen option is
  // scrolled into view, and its fill is one shape (the thumb) that slides to a new choice. The
  // page's own script marks the choice (aria-pressed or aria-current); the thumb follows that
  // mark, so a page needs nothing more. On load and on a resize it is placed without motion.
  const still = () => root.dataset.motion === "reduced" || (root.dataset.motion !== "full" && matchMedia("(prefers-reduced-motion: reduce)").matches)
  const chosen = (track) => track.querySelector('[aria-pressed="true"],[aria-current]:not([aria-current="false"])')
  const more = (track) => {
    const end = track.scrollWidth - track.clientWidth
    const left = Math.abs(track.scrollLeft)
    const value = end < 1 ? "" : left < 1 ? "end" : left > end - 1 ? "start" : "both"
    if (value) track.dataset.more = value
    else delete track.dataset.more
  }
  const reveal = (track, item, smooth) => {
    if (!item) return
    const fade = parseFloat(getComputedStyle(track).scrollPaddingInlineStart) || 0
    const box = track.getBoundingClientRect()
    const at = item.getBoundingClientRect()
    let by = 0
    if (at.left < box.left + fade) by = at.left - box.left - fade
    else if (at.right > box.right - fade) by = at.right - box.right + fade
    if (by) track.scrollBy({ left: by, behavior: smooth && !still() ? "smooth" : "instant" })
  }
  const place = (track, thumb, moving) => {
    const item = chosen(track)
    thumb.hidden = !item
    if (!item) return
    if (!moving) track.dataset.thumb = "still"
    // Each label's start, so its text can split its colour at the thumb's edges.
    for (const each of track.querySelectorAll(".ui-segs__item")) each.style.setProperty("--segs-at", each.offsetLeft + "px")
    track.style.setProperty("--segs-x", item.offsetLeft + "px")
    track.style.setProperty("--segs-w", item.offsetWidth + "px")
    thumb.style.setProperty("--segs-y", item.offsetTop + "px")
    thumb.style.setProperty("--segs-h", item.offsetHeight + "px")
    if (!moving) requestAnimationFrame(() => requestAnimationFrame(() => delete track.dataset.thumb))
  }
  for (const track of document.querySelectorAll(".ui-segs__track")) {
    const thumb = document.createElement("span")
    thumb.className = "ui-segs__thumb"
    thumb.setAttribute("aria-hidden", "true")
    track.prepend(thumb)
    place(track, thumb, false)
    reveal(track, chosen(track), false)
    more(track)
    track.addEventListener("scroll", () => more(track), { passive: true })
    if (typeof ResizeObserver === "function") new ResizeObserver(() => { place(track, thumb, false); more(track) }).observe(track)
    // A new choice, by a click or by the page's own script: the thumb slides, the row follows.
    // A count that changes an option's width moves it too.
    new MutationObserver((records) => {
      place(track, thumb, true)
      if (records.some((record) => record.type === "attributes")) reveal(track, chosen(track), true)
    }).observe(track, { subtree: true, attributes: true, attributeFilter: ["aria-pressed", "aria-current"], childList: true, characterData: true })
  }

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
