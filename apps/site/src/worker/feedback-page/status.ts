// The status block: one line for each question. Its `new since the last visit` script is here
// too, because it writes into the status line and the heading and marks rows of the other sections.

import type { FeedbackConfig } from "@strm/feedback"
import type { Note, SilentSession } from "../feedback-data.ts"
import { STATUS_WORDS } from "../feedback-labels.ts"
import { statusLines } from "../feedback-status.ts"
import type { InviteView } from "../feedback.ts"
import { esc } from "./shared.ts"

/** The status block: one line for each question, each with its link when it has a target. */
export function renderStatus(
  shown: Note[],
  silent: SilentSession[],
  invites: InviteView[] | null,
  config: FeedbackConfig
): string {
  const rows = statusLines({ notes: shown, silent, invites, config })
    .map((line) => {
      const label = line.href
        ? `<a class="fr-status-link" href="${line.href}">${esc(line.label)}</a>`
        : esc(line.label)
      return `<li class="fr-status-row" id="fr-status-${line.id}"${line.hidden ? " hidden" : ""}><span class="fr-status-label">${label}</span><span class="fr-status-text">${esc(line.text)}</span></li>`
    })
    .join("\n")
  return `<section class="fr-status" aria-labelledby="status-h">
  <h2 id="status-h" class="fr-sr">${STATUS_WORDS.heading}</h2>
  <ul class="fr-status-list">
${rows}
  </ul>
</section>`
}

/** Style: the status block's lines. */
export const statusStyle = `/* The status block: a label and a plain fact on each line, hairlines between. */
.fr-status{margin-block-end:var(--space-block)}
.fr-status-list{display:grid;border-block-start:1px solid var(--line)}
.fr-status-row{display:grid;grid-template-columns:8rem minmax(0,1fr);column-gap:var(--space-base);align-items:center;border-block-end:1px solid var(--line)}
.fr-status-row[hidden]{display:none}
.fr-status-label{display:flex;align-items:center;min-block-size:2.75rem;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-status-link{display:inline-flex;align-items:center;min-block-size:2.75rem;color:var(--ink);text-underline-offset:.2em}
.fr-status-text{padding-block:var(--space-tight);overflow-wrap:anywhere}`

/** Style: the new-since marks (the dot and the count in the notes heading). */
export const statusStyleNew = `.fr-new{display:inline-block;inline-size:.5rem;block-size:.5rem;margin-inline:var(--space-snug) 0;border-radius:50%;background:var(--accent);vertical-align:middle;flex:none}
.fr-new-count{color:var(--accent-text);font-variation-settings:"MONO" var(--voice-mono),"wght" 500;font-size:var(--type-label-size)}
.fr-new-count[hidden]{display:none}`

/** Style: the status block on a phone. */
export const statusStyleNarrow = `@media (max-width:30rem){.fr-status-row{grid-template-columns:minmax(0,1fr)}.fr-status-label,.fr-status-link{min-block-size:2.75rem}.fr-status-text{padding-block-start:0;padding-block-end:var(--space-snug)}}`

/** Script: new since the last visit. */
export const statusScript = `// New since the last visit. The time lives in this browser only; nothing is recorded.
{
  const read = (store, key) => { try { return window[store].getItem(key) } catch { return null } }
  const keep = (store, key, value) => { try { window[store].setItem(key, value) } catch {} }
  let since = null
  const kept = read("sessionStorage", "fr-since")
  if (kept !== null) since = kept === "none" ? null : kept
  else {
    since = read("localStorage", "fr-seen")
    keep("sessionStorage", "fr-since", since || "none")
  }
  keep("localStorage", "fr-seen", new Date().toISOString())
  if (since !== null && Number.isNaN(Date.parse(since))) since = null
  const fresh = STATUS_WORDS.fresh
  const stamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
  const isNew = (el) => since !== null && Date.parse(el.dataset.at) > Date.parse(since)
  const rows = (selector) => [...document.querySelectorAll(selector + "[data-at]")].filter(isNew)
  const mark = (row, host) => {
    row.classList.add("is-new")
    if (!host) return
    const dot = document.createElement("span")
    dot.className = "fr-new"
    const word = document.createElement("span")
    word.className = "fr-sr"
    word.textContent = fresh.marker
    dot.append(word)
    host.after(dot)
  }
  const newNotes = rows(".fr-card")
  const newSessions = rows(".fr-silent-row")
  const newInvites = rows(".fr-inv-row")
  for (const row of newNotes) mark(row, row.querySelector(".fr-row-top .fr-name"))
  for (const row of newSessions) mark(row, row.querySelector(".fr-silent-name"))
  for (const row of newInvites) mark(row, row.querySelector(".fr-inv-top .fr-name"))
  const line = document.getElementById("fr-status-new")
  if (line) {
    const counts = { notes: newNotes.length, sessions: newSessions.length, invites: newInvites.length }
    line.querySelector(".fr-status-text").textContent = freshLine(counts, since === null ? null : stamp.format(new Date(since)), fresh)
    line.hidden = false
  }
  const heading = document.getElementById("fr-notes-new")
  if (heading && newNotes.length > 0) {
    heading.textContent = " · " + fresh.heading.replace("{n}", String(newNotes.length))
    heading.hidden = false
  }
}`
