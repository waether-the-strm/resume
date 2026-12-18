// What more than one section of the feedback page uses: escaping and formatting, the persona
// filter, the flags, the note anchor, and the style and script that are not one section's.
// Each section file imports from here; this file imports from no section.

import type { FeedbackConfig } from "@strm/feedback"
import type { FeedbackReport, Note } from "../feedback-data.ts"
import { freshLine, inviteLine } from "../feedback-status.ts"
import { FLAG_LABELS, FLAG_RULES_TEXT, STATUS_WORDS } from "../feedback-labels.ts"

const MILESTONE_NAMES: Record<string, string> = {
  equation: "Equation",
  words: "Words",
  structure: "Structure",
  look: "Look",
  card: "Card",
  work: "Work",
  depth: "Depth",
}

export function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export function formatDate(iso: string): string {
  const date = new Date(iso)
  if (iso === "" || Number.isNaN(date.getTime()) || date.getTime() === 0) return "unknown time"
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Oslo",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date)
}

export function formatDuration(seconds: number | null): string {
  if (seconds === null) return "unknown"
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`
}

export function furthestText(value: { milestone: string; depth: number } | null): string {
  if (!value) return "no scroll recorded"
  return `${MILESTONE_NAMES[value.milestone] ?? value.milestone}, ${value.depth}% deep`
}

/* Closes a disclosure with the same selectors as ui-expand, before the site stylesheet.
   Same specificity, so strm-ui wins when it loads and adds the fade. */
export const FALLBACK = `.ui-expand__panel{display:grid;grid-template-rows:0fr}.ui-expand__content{min-height:0;overflow:hidden}.ui-expand:is([open],:has(> .ui-expand__trigger[aria-expanded="true"]))>.ui-expand__panel{grid-template-rows:1fr}`

/** A time as ISO for a `data-at`, or none when it cannot be read. */
export function isoAt(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) || date.getTime() === 0 ? "" : date.toISOString()
}

export function renderFilters(
  report: FeedbackReport,
  config: FeedbackConfig,
  persona: string | null
): string {
  const chip = (id: string | null, label: string, count: number): string => {
    const href =
      id === null ? "/_feedback-review" : `/_feedback-review?persona=${encodeURIComponent(id)}`
    return `<a class="fr-chip" href="${href}"${id === persona ? ' aria-current="true"' : ""}>${esc(label)} <span class="fr-count">${count}</span></a>`
  }
  const chips = [
    chip(null, "All", report.notes.length),
    ...config.personas.map((p) =>
      chip(p.id, p.label.en, report.notes.filter((n) => n.persona === p.id).length)
    ),
  ]
  return `<nav class="fr-filters" aria-label="Filter by persona">${chips.join("")}</nav>`
}

export function flagTags(note: Note): string {
  return note.flags
    .map(
      (flag) =>
        `<span class="fr-flag" data-flag="${esc(flag)}" title="${esc(FLAG_RULES_TEXT[flag])}">${esc(FLAG_LABELS[flag])}</span>`
    )
    .join("")
}

/** A stable anchor per note, from its `submissionId`. The mail links to it (#273). */
export function noteId(notes: Note[], index: number): string {
  const note = notes[index]
  if (!note) return "note"
  const earlier = notes.slice(0, index).filter((n) => n.submissionId === note.submissionId).length
  return `note-${note.submissionId}${earlier === 0 ? "" : `-${earlier + 1}`}`
}

/** Style: the page frame, the header, the type roles, the persona chips (first in the sheet). */
export const sharedStyleBase = `html{overflow-anchor:none}
.fr{max-inline-size:62rem;margin-inline:auto;padding:var(--space-loose) var(--space-base) var(--space-section)}
:where(.fr) :where(h1,h2,h3,p,dl,dd,ul){margin:0;padding:0}
:where(.fr) :where(ul){list-style:none}
.fr-head{display:flex;flex-wrap:wrap;gap:var(--space-base);align-items:end;justify-content:space-between;padding-block:var(--space-loose) var(--space-block)}
.fr-eyebrow,.fr-meta,.fr-count,.fr-of,.fr-facts,.fr-stat dt,.fr-score dt,.fr-ctx dt,.fr-bar{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking)}
.fr-eyebrow,.fr-stat dt,.fr-score dt,.fr-ctx dt{color:var(--ink-mute)}
.fr-meta,.fr-of,.fr-count,.fr-empty{color:var(--ink-mute)}
.fr-title{font-size:var(--type-title-size);line-height:var(--type-title-leading);letter-spacing:var(--type-title-tracking);font-variation-settings:"MONO" var(--type-title-voice),"wght" var(--type-title-weight)}
.fr-h2{font-size:var(--type-lead-size);line-height:var(--type-lead-leading);font-variation-settings:"MONO" var(--voice-sans),"wght" 600;margin-block-end:var(--space-snug)}
.fr-h3{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);font-variation-settings:"MONO" var(--voice-mono),"wght" 500;color:var(--ink-mute);margin-block:var(--space-loose) var(--space-tight)}
.fr-summary,.fr-filters{margin-block-end:var(--space-block)}
.fr-stats{display:flex;flex-wrap:wrap;gap:var(--space-base) var(--space-loose)}
.fr-stat dd{font-size:var(--type-lead-size);line-height:1.2;font-variation-settings:"MONO" var(--voice-sans),"wght" 700}
.fr-bars{display:grid;gap:var(--space-tight)}
.fr-bar{display:grid;grid-template-columns:8.5rem 1fr 2rem;gap:var(--space-snug);align-items:center}
.fr-bar-track{block-size:var(--space-snug);background:var(--line);border-radius:var(--radius-pill);overflow:hidden}
.fr-bar-fill{display:block;block-size:100%;background:var(--accent);border-radius:var(--radius-pill)}
.fr-bar-num{text-align:end}
.fr-filters{display:flex;flex-wrap:wrap;gap:var(--space-tight)}
.fr-chip{display:inline-flex;gap:var(--space-tight);align-items:center;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--line);border-radius:var(--radius-pill);color:var(--ink);text-decoration:none;background:var(--paper)}
.fr-chip[aria-current]{background:var(--accent-fill);color:var(--on-accent);border-color:var(--accent-fill)}
.fr-chip[aria-current] .fr-count{color:inherit}`

/** Style: the segmented control, used by the notes' view toggle and the invitations' filter. */
export const sharedStyleSegments = `.fr-mode{display:inline-flex;border:1px solid var(--line);border-radius:var(--radius-pill);padding:var(--space-hair)}
.fr-seg{font:inherit;font-variation-settings:inherit;min-block-size:2.75rem;padding-inline:var(--space-base);border:0;border-radius:var(--radius-pill);background:transparent;color:var(--ink-mute);cursor:pointer}
.fr-seg[aria-pressed="true"]{background:var(--accent-fill);color:var(--on-accent)}`

/** Style: buttons. */
export const sharedStyleButtons = `.fr-button{font:inherit;font-variation-settings:inherit;display:inline-flex;align-items:center;justify-content:center;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--ink);border-radius:var(--radius-pill);background:var(--paper);color:var(--ink);cursor:pointer;text-decoration:none}
.fr-quiet{border-color:var(--line);color:var(--ink-mute)}
/* Danger in two volumes. Quiet: calm at rest, the danger tone on hover or focus (at rest where
   there is no hover). Loud: the dialog's confirming button, filled at rest. */
.fr-danger-quiet:is(:hover,:focus-visible){color:var(--fr-danger-text);border-color:color-mix(in oklab,var(--fr-danger-text) 55%,transparent);background:color-mix(in oklab,var(--fr-danger-text) 9%,transparent)}
@media (hover:none){.fr-danger-quiet{color:var(--fr-danger-text);border-color:color-mix(in oklab,var(--fr-danger-text) 55%,transparent);background:color-mix(in oklab,var(--fr-danger-text) 9%,transparent)}}
.fr-danger{background:var(--fr-danger-fill);border-color:var(--fr-danger-fill);color:var(--fr-danger-on)}
.fr-danger:hover{background:color-mix(in oklab,var(--fr-danger-fill) 85%,black);border-color:color-mix(in oklab,var(--fr-danger-fill) 85%,black)}
.fr-head-tools{display:flex;flex-wrap:wrap;gap:var(--space-snug);align-items:center}
/* The theme switch: a round quiet button, shown only when the script runs. */
.fr-theme{display:inline-flex;align-items:center;justify-content:center;inline-size:2.75rem;block-size:2.75rem;padding:0;border:1px solid var(--line);border-radius:50%;background:transparent;color:var(--ink-mute);cursor:pointer}
.fr-theme:hover{color:var(--ink);border-color:var(--ink-mute)}
.fr-theme svg{inline-size:1.25rem;block-size:1.25rem}
.fr-theme .fr-moon{display:none}
html[data-theme="dark"] .fr-theme .fr-sun{display:none}
html[data-theme="dark"] .fr-theme .fr-moon{display:inline}
html:not(.js) .fr-theme{display:none}`

/** Style: the confirm dialog, the actions row, the export row, labels and inputs. */
export const sharedStyleFields = `.fr-dialog{border:0;border-radius:var(--radius-panel);background:var(--paper-raised);color:var(--ink);padding:var(--space-loose);max-inline-size:min(26rem,calc(100vw - 2 * var(--space-base)));box-shadow:var(--shadow-raised)}
.fr-dialog::backdrop{background:var(--veil)}
.fr-actions{display:flex;flex-wrap:wrap;gap:var(--space-snug);justify-content:flex-end;margin-block-start:var(--space-loose)}
.fr-export{display:flex;flex-wrap:wrap;gap:var(--space-snug)}
.fr-label{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-input{font:inherit;font-variation-settings:inherit;flex:1 1 12rem;min-inline-size:0;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--line);border-radius:var(--radius-pill);background:var(--paper);color:var(--ink)}`

/** Style: the flag chip, shown on a note and under a quote. */
export const sharedStyleFlag = `.fr-flag{display:inline-block;white-space:nowrap;padding:0 var(--space-snug);border:1px solid var(--ink-mute);border-radius:var(--radius-pill);font-size:var(--type-label-size);line-height:1.6;color:var(--ink)}`

/** Style: the footer line and the screen-reader-only class. */
export const sharedStyleUtility = `.fr-foot{margin-block-start:var(--space-loose)}
.fr-sr{position:absolute;inline-size:1px;block-size:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}`

/** Style: a folded section (a hairline, a heading, its answer, a chevron). */
export const sharedStyleFolds = `/* One section is a hairline, a heading, its one-line answer and a chevron; the content folds under it. */
.fr-fold,.fr-silent{border-block-start:1px solid var(--line);margin-block-start:var(--space-block)}
.fr-fold>details>summary.ui-expand__trigger,.fr-silent>details>summary.ui-expand__trigger{display:grid;grid-template-columns:auto minmax(0,1fr) auto;column-gap:var(--space-base);align-items:center;inline-size:100%;min-block-size:3.5rem;padding-block:var(--space-snug);box-sizing:border-box}
.fr-fold>details>summary.ui-expand__trigger::before,.fr-silent>details>summary.ui-expand__trigger::before{grid-column:3;grid-row:1}
.fr-fold summary .fr-h2{grid-column:1;margin:0}
.fr-answer{grid-column:2;color:var(--ink-mute);overflow-wrap:anywhere}
.fr-fold-body{display:grid;gap:var(--space-snug);padding-block-end:var(--space-base)}
.fr-fold-body>.fr-variants{margin-block-start:var(--space-snug)}
.fr-silent>details>summary.ui-expand__trigger{color:var(--ink-mute)}
.fr-silent>details>summary.ui-expand__trigger:is(#legacy-h,#silent-h){display:grid;grid-template-columns:minmax(0,1fr) auto}
.fr-silent>details>summary.ui-expand__trigger::before{grid-column:2}`

/** Style: the folded section on a narrow screen. */
export const sharedStyleFoldsNarrow = `@media (max-width:47.99rem){.fr-fold>details>summary.ui-expand__trigger{grid-template-columns:minmax(0,1fr) auto;row-gap:0}.fr-fold summary .fr-h2{grid-column:1;grid-row:1}.fr-answer{grid-column:1 / span 2;grid-row:2;padding-block-end:var(--space-tight)}.fr-fold>details>summary.ui-expand__trigger::before{grid-column:2;grid-row:1}}`

/** Style: the footer link, and the rules for a phone that reach into several sections. */
export const sharedStyleTail = `.fr-foot a{color:var(--ink-mute)}
/* A fade on every hover and dimming, from the tokens, so reduced motion keeps working. */
.fr-button,.fr-seg,.fr-chip,.fr-row,.fr-theme,.fr-foot a,.fr-quote-by a,.fr-inv-notelink,summary.ui-expand__trigger{transition:color var(--motion-micro) var(--ease-out),background-color var(--motion-micro) var(--ease-out),border-color var(--motion-micro) var(--ease-out),opacity var(--motion-micro) var(--ease-out)}
@media (max-width:30rem){.fr-inv-filter{display:flex;flex-wrap:wrap;border-radius:var(--radius-panel)}.fr-inv-filter .fr-seg{flex:1 1 auto}.fr-scores{gap:var(--space-snug)}.fr-bar{grid-template-columns:7rem 1fr 1.5rem}.fr-row{padding:var(--space-base)}.fr-body{padding:0 var(--space-base) var(--space-base)}.fr-notes[data-mode="one"] .fr-body{padding-block-start:var(--space-base)}}`

/** Script: the sentences the server also writes, the confirm dialog and the delete button. */
export const sharedScriptHead = `// The sentences the server also writes, from the same source and the same words.
const inviteLine = (${inviteLine.toString()})
const freshLine = (${freshLine.toString()})
const STATUS_WORDS = ${JSON.stringify(STATUS_WORDS)}
const dialog = document.getElementById("confirm")
const text = document.getElementById("confirm-text")
const heading = document.getElementById("confirm-h")
const okButton = dialog.querySelector('button[value="delete"]')
let pending = null
// The one confirm dialog: a title, a sentence and what the red button says. It runs the action
// only when that button closed it; Keep it and Escape leave everything as it was.
function confirmAction(spec) {
  heading.textContent = spec.title
  text.textContent = spec.text
  okButton.textContent = spec.ok
  pending = spec.run
  dialog.returnValue = ""
  dialog.showModal()
}
dialog.addEventListener("close", () => {
  const run = pending
  pending = null
  if (dialog.returnValue === "delete" && run) run()
})
document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-delete]") : null
  if (!button) return
  confirmAction({
    title: "Delete this session?",
    text: "This removes every stored event of " + button.dataset.label + "'s session. It cannot be undone.",
    ok: "Delete session",
    run: async () => {
      button.disabled = true
      const response = await fetch("/api/feedback/" + encodeURIComponent(button.dataset.delete), { method: "DELETE" })
      if (response.ok) { history.replaceState(null, "", location.pathname + location.search); location.reload() }
      else { button.disabled = false; button.textContent = "Failed, try again" }
    },
  })
})`

/** Script: whether motion is on, and the scroll that follows it. */
export const sharedScriptMotion = `function motionOn() {
  let stored = null
  try { stored = localStorage.getItem("strm-motion") } catch {}
  if (stored === "reduced" || stored === "full") document.documentElement.dataset.motion = stored
  if (stored === "reduced") return false
  if (stored === "full") return true
  try { return !matchMedia("(prefers-reduced-motion: reduce)").matches } catch { return true }
}
const scroll = (el, block) => el.scrollIntoView({ block, behavior: motionOn() ? "smooth" : "auto" })
motionOn()`

/** Script: the folded sections open from the address and are remembered. */
export const sharedScriptFolds = `// The folded sections: a native details each, so a click opens one without this script. The
// script opens one that the address names (or something inside it) and remembers the rest.
{
  const folds = [...document.querySelectorAll("details[data-fold]")]
  const KEY = "fr-fold"
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {} } catch { return {} } }
  const write = () => {
    const state = {}
    for (const fold of folds) state[fold.dataset.fold] = fold.open
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {}
  }
  const saved = read()
  for (const fold of folds) if (saved[fold.dataset.fold] === true) fold.open = true
  // Opens the section an id names or holds. True when it was closed and is open now.
  function reveal(id) {
    let target = null
    try { target = document.getElementById(decodeURIComponent(id)) } catch {}
    if (!target) return null
    const fold = target.closest("details[data-fold]") || target.querySelector(":scope > details[data-fold]")
    if (!fold) return null
    if (fold.open) return target
    fold.open = true
    return target
  }
  const onHash = (scrolls) => {
    if (!location.hash) return
    const before = folds.filter((fold) => fold.open).length
    const target = reveal(location.hash.slice(1))
    if (target && scrolls && folds.filter((fold) => fold.open).length !== before) scroll(target, "start")
  }
  onHash(true)
  window.addEventListener("hashchange", () => onHash(true))
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null
    if (link && link.getAttribute("href").length > 1) reveal(link.getAttribute("href").slice(1))
  })
  for (const fold of folds) fold.addEventListener("toggle", write)
}`

/** Script: the theme switch. Sets `data-theme` on `<html>` (it only switches `color-scheme`),
 *  remembers it, applies the stored value on load. Storage may fail: the page still works. */
export const sharedScriptTheme = `// The theme switch: light or dark, kept in this browser.
{
  const KEY = "fr-theme"
  const root = document.documentElement
  const button = document.getElementById("fr-theme")
  const apply = (theme) => {
    root.dataset.theme = theme
    if (button) button.setAttribute("aria-label", theme === "dark" ? "Switch to the light theme" : "Switch to the dark theme")
  }
  let stored = null
  try { stored = localStorage.getItem(KEY) } catch {}
  // With no stored choice the system decides; say so on the button, so its icon and label are true.
  apply(stored === "light" || stored === "dark" ? stored : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
  if (button) button.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark"
    apply(next)
    try { localStorage.setItem(KEY, next) } catch {}
  })
}`
