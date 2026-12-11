// The HTML of GET /_feedback-review (#174). One reader, Jan. Every tester string goes
// through `esc`; the styles read strm-ui tokens only (the built stylesheet is linked, and
// the few rules below use its roles), so light, dark and the phone follow the site.

import type { FeedbackReport, Note, SilentSession } from "./feedback-data.ts"

export interface PageOptions {
  /** Href of the built strm-ui stylesheet, when the Worker found it. */
  stylesheet?: string | null
  /** Selected favourite filter: a favourite id, or null for all. */
  filter?: string | null
}

const COPY_NAMES: Record<string, string> = { "": "Default", a: "A", b: "B", c: "C", d: "D" }
const FAVORITE_NAMES: Record<string, string> = { ...COPY_NAMES, one: "Only viewed one" }
const FILTERS = ["", "a", "b", "c", "d", "one"] as const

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

function furthestText(value: { milestone: string; depth: number } | null): string {
  if (!value) return "no scroll recorded"
  return `${MILESTONE_NAMES[value.milestone] ?? value.milestone}, ${value.depth}% deep`
}

export function renderPage(report: FeedbackReport, options: PageOptions = {}): string {
  const filter = options.filter ?? null
  const shown = filter === null ? report.notes : report.notes.filter((n) => n.favorite === filter)
  const link = options.stylesheet ? `<link rel="stylesheet" href="${esc(options.stylesheet)}">` : ""
  const stamp = formatDate(report.generatedAt)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>Feedback review</title>
${link}
<style>${STYLE}</style>
</head>
<body>
<main class="fr">
<header class="fr-head">
  <div>
    <p class="fr-eyebrow">Testing notes, private</p>
    <h1 class="fr-title">Feedback review</h1>
    <p class="fr-meta">Read ${esc(stamp)} (Oslo)</p>
  </div>
  <a class="fr-button" href="/api/feedback-list" download="feedback-${esc(report.generatedAt.slice(0, 10))}.json">Export all as JSON</a>
</header>
${renderSummary(report)}
${renderFilters(report, filter)}
<section aria-labelledby="notes-h">
  <h2 id="notes-h" class="fr-h2">${filter === null ? "Notes, newest first" : `Notes, favourite: ${esc(FAVORITE_NAMES[filter] ?? filter)}`} <span class="fr-count">${shown.length}</span></h2>
  ${shown.length === 0 ? `<p class="fr-empty">${report.notes.length === 0 ? "No notes yet." : "No notes with this favourite."}</p>` : shown.map(renderNote).join("\n")}
</section>
${renderSilent(report.silent)}
<dialog class="fr-dialog" id="confirm" aria-labelledby="confirm-h">
  <form method="dialog">
    <h2 id="confirm-h" class="fr-h2">Delete this session?</h2>
    <p id="confirm-text" class="fr-meta"></p>
    <div class="fr-actions">
      <button class="fr-button" value="cancel">Keep it</button>
      <button class="fr-button fr-danger" value="delete">Delete session</button>
    </div>
  </form>
</dialog>
</main>
<script>${SCRIPT}</script>
</body>
</html>
`
}

function renderSummary(report: FeedbackReport): string {
  const { summary } = report
  const favorites = FILTERS.map((id) => {
    const count = summary.favorites[id] ?? 0
    const width = summary.notes === 0 ? 0 : Math.round((count / summary.notes) * 100)
    return `<li class="fr-bar"><span class="fr-bar-name">${esc(FAVORITE_NAMES[id] ?? id)}</span><span class="fr-bar-track" aria-hidden="true"><span class="fr-bar-fill" style="width:${width}%"></span></span><span class="fr-bar-num">${count}</span></li>`
  }).join("")
  const avg = summary.averages
  const averages = avg
    ? [
        ["Visuals", avg.visuals],
        ["Clarity", avg.clarity],
        ["Tone", avg.tone],
      ]
        .map(
          ([name, value]) =>
            `<div class="fr-stat"><dt>${esc(name)}</dt><dd>${esc(value)}<span class="fr-of"> / 5</span></dd></div>`
        )
        .join("")
    : `<p class="fr-empty">Averages appear with the first note.</p>`
  return `<section class="fr-summary" aria-labelledby="sum-h">
  <h2 id="sum-h" class="fr-h2">Summary</h2>
  <dl class="fr-stats">
    <div class="fr-stat"><dt>Notes</dt><dd>${summary.notes}</dd></div>
    <div class="fr-stat"><dt>Sessions</dt><dd>${summary.sessions}</dd></div>
  </dl>
  <h3 class="fr-h3">Average scores</h3>
  <dl class="fr-stats">${averages}</dl>
  <h3 class="fr-h3">Favourite version</h3>
  <ul class="fr-bars">${favorites}</ul>
</section>`
}

function renderFilters(report: FeedbackReport, filter: string | null): string {
  const chip = (id: string | null, label: string, count: number): string => {
    const current = id === filter
    const href =
      id === null ? "/_feedback-review" : `/_feedback-review?favorite=${id === "" ? "default" : id}`
    return `<a class="fr-chip" href="${href}"${current ? ' aria-current="true"' : ""}>${esc(label)} <span class="fr-count">${count}</span></a>`
  }
  const chips = [
    chip(null, "All", report.summary.notes),
    ...FILTERS.map((id) => chip(id, FAVORITE_NAMES[id] ?? id, report.summary.favorites[id] ?? 0)),
  ]
  return `<nav class="fr-filters" aria-label="Filter by favourite">${chips.join("")}</nav>`
}

function scoreRow(label: string, value: number): string {
  const marks = [1, 2, 3, 4, 5]
    .map((n) => `<span class="fr-mark${n <= value ? " is-on" : ""}"></span>`)
    .join("")
  return `<div class="fr-score"><dt>${esc(label)}</dt><dd><span class="fr-marks" aria-hidden="true">${marks}</span><span class="fr-num">${value}<span class="fr-of">/5</span></span></dd></div>`
}

function renderNote(note: Note): string {
  const c = note.context
  const switchedText =
    c.switches.length === 0
      ? "none"
      : c.switches
          .map((s) => `${esc(COPY_NAMES[s.from] ?? s.from)} to ${esc(COPY_NAMES[s.to] ?? s.to)}`)
          .join(", ")
  const name = note.testerName || note.signature || "Anonymous"
  const signed =
    note.signature && note.signature !== note.testerName ? ` (signed ${esc(note.signature)})` : ""
  return `<article class="fr-card" data-session="${esc(note.sessionId)}">
  <header class="fr-card-head">
    <h3 class="fr-name">${esc(name)}<span class="fr-signed">${signed}</span></h3>
    <time class="fr-meta" datetime="${esc(note.receivedAt)}">${esc(formatDate(note.receivedAt))}</time>
  </header>
  <dl class="fr-scores">
    ${scoreRow("Visuals", note.scores.visuals)}
    ${scoreRow("Clarity", note.scores.clarity)}
    ${scoreRow("Tone", note.scores.tone)}
  </dl>
  <p class="fr-facts"><span>Favourite <strong>${esc(FAVORITE_NAMES[note.favorite] ?? note.favorite)}</strong></span><span>Saw copy <strong>${esc(COPY_NAMES[note.copy] ?? note.copy)}</strong></span></p>
  ${note.comment ? `<p class="fr-comment">${esc(note.comment)}</p>` : `<p class="fr-empty">No comment.</p>`}
  <details class="fr-context">
    <summary>Context of this session</summary>
    <dl class="fr-ctx">
      <div><dt>Device</dt><dd>${c.device === "phone" ? "Phone" : "Desktop"}, ${c.viewport.w} x ${c.viewport.h}</dd></div>
      <div><dt>Time to the note</dt><dd>${esc(formatDuration(c.secondsToNote))}</dd></div>
      <div><dt>Furthest point</dt><dd>${esc(furthestText(c.furthest))}</dd></div>
      <div><dt>Versions switched</dt><dd>${switchedText}</dd></div>
      <div><dt>Feedback language</dt><dd>${esc(c.feedbackLang || "unknown")}</dd></div>
      <div><dt>Page language</dt><dd>${esc(c.pageLang || "unknown")}</dd></div>
      <div><dt>Theme</dt><dd>${esc(c.theme || "unknown")}</dd></div>
      <div><dt>Reduced motion</dt><dd>${c.reducedMotion ? "yes" : "no"}</dd></div>
    </dl>
  </details>
  <footer class="fr-card-foot">
    <button class="fr-button fr-quiet" data-delete="${esc(note.sessionId)}" data-label="${esc(name)}">Delete session</button>
  </footer>
</article>`
}

function renderSilent(silent: SilentSession[]): string {
  if (silent.length === 0) return ""
  const rows = silent
    .map((s) => {
      const label = s.testerName || "Unnamed"
      return `<li class="fr-silent-row" data-session="${esc(s.sessionId)}">
    <span class="fr-silent-main"><span>${esc(label)}</span> <span class="fr-meta">${esc(formatDate(s.startedAt))}</span></span>
    <span class="fr-meta">${esc(furthestText(s.furthest))}${s.device ? `, ${s.device}` : ""}</span>
    <button class="fr-button fr-quiet" data-delete="${esc(s.sessionId)}" data-label="${esc(label)}">Delete</button>
  </li>`
    })
    .join("")
  return `<section class="fr-silent" aria-labelledby="silent-h">
  <details>
    <summary id="silent-h">${silent.length} ${silent.length === 1 ? "session" : "sessions"} without a note</summary>
    <ul class="fr-silent-list">${rows}</ul>
  </details>
</section>`
}

const SCRIPT = `
const dialog = document.getElementById("confirm")
const text = document.getElementById("confirm-text")
let target = null
document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-delete]") : null
  if (!button) return
  target = button
  text.textContent = "This removes every stored event of " + button.dataset.label + "'s session. It cannot be undone."
  dialog.showModal()
})
dialog.addEventListener("close", async () => {
  if (dialog.returnValue !== "delete" || !target) return
  const id = target.dataset.delete
  target.disabled = true
  const response = await fetch("/api/feedback/" + encodeURIComponent(id), { method: "DELETE" })
  if (response.ok) location.reload()
  else { target.disabled = false; target.textContent = "Failed, try again" }
})
`

const STYLE = `
.fr{max-inline-size:44rem;margin-inline:auto;padding:var(--space-loose) var(--space-base) var(--space-section)}
:where(.fr) :where(h1,h2,h3,p,dl,dd,ul){margin:0;padding:0}
:where(.fr) :where(ul){list-style:none}
.fr-head{display:flex;flex-wrap:wrap;gap:var(--space-base);align-items:end;justify-content:space-between;padding-block:var(--space-loose) var(--space-block)}
.fr-eyebrow,.fr-meta,.fr-count,.fr-of,.fr-facts,.fr-stat dt,.fr-score dt,.fr-ctx dt,.fr-bar{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking)}
.fr-eyebrow,.fr-stat dt,.fr-score dt,.fr-ctx dt{color:var(--ink-mute)}
.fr-meta,.fr-of,.fr-count,.fr-empty{color:var(--ink-mute)}
.fr-title{font-size:var(--type-title-size);line-height:var(--type-title-leading);letter-spacing:var(--type-title-tracking);font-variation-settings:"MONO" var(--type-title-voice),"wght" var(--type-title-weight)}
.fr-h2{font-size:var(--type-lead-size);line-height:var(--type-lead-leading);font-variation-settings:"MONO" var(--voice-sans),"wght" 600;margin-block-end:var(--space-snug)}
.fr-h3{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);font-variation-settings:"MONO" var(--voice-mono),"wght" 500;color:var(--ink-mute);margin-block:var(--space-loose) var(--space-tight)}
.fr-summary,.fr-filters,.fr-silent{margin-block-end:var(--space-section)}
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
.fr-chip[aria-current] .fr-count{color:inherit}
.fr-card{background:var(--paper-raised);border-radius:var(--radius-panel);box-shadow:var(--shadow-raised);padding:var(--space-loose);margin-block-end:var(--space-base);display:grid;gap:var(--space-base)}
.fr-card-head{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base);align-items:baseline;justify-content:space-between}
.fr-name{font-size:var(--type-lead-size);line-height:1.25;font-variation-settings:"MONO" var(--voice-sans),"wght" 650;overflow-wrap:anywhere}
.fr-signed{font-size:var(--type-body-size);color:var(--ink-mute);font-variation-settings:"MONO" var(--voice-sans),"wght" 400}
.fr-scores{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-base)}
.fr-score dd{display:grid;gap:var(--space-tight)}
.fr-marks{display:flex;gap:var(--space-hair)}
.fr-mark{flex:1;block-size:var(--space-tight);border-radius:var(--radius-mark);background:var(--line)}
.fr-mark.is-on{background:var(--accent)}
.fr-num{font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-facts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-loose);color:var(--ink-mute)}
.fr-facts strong{color:var(--ink);font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-comment{white-space:pre-wrap;overflow-wrap:anywhere;max-inline-size:62ch}
.fr-context summary,.fr-silent summary{cursor:pointer;min-block-size:2.75rem;display:flex;align-items:center;color:var(--ink-mute)}
.fr-ctx{display:grid;grid-template-columns:repeat(auto-fit,minmax(11rem,1fr));gap:var(--space-snug) var(--space-base);padding-block-start:var(--space-tight)}
.fr-card-foot{display:flex;justify-content:flex-end}
.fr-button{font:inherit;font-variation-settings:inherit;display:inline-flex;align-items:center;justify-content:center;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--ink);border-radius:var(--radius-pill);background:var(--paper);color:var(--ink);cursor:pointer;text-decoration:none}
.fr-quiet{border-color:var(--line);color:var(--ink-mute)}
.fr-danger{background:var(--accent-fill);border-color:var(--accent-fill);color:var(--on-accent)}
.fr-silent{color:var(--ink-mute)}
.fr-silent-list{display:grid;gap:var(--space-tight);padding-block-start:var(--space-tight)}
.fr-silent-row{display:grid;grid-template-columns:1fr auto;gap:var(--space-tight) var(--space-base);align-items:center;padding-block:var(--space-tight);border-block-end:1px solid var(--line)}
.fr-silent-row .fr-meta:nth-child(2){grid-column:1}
.fr-silent-row .fr-button{grid-row:1 / span 2;grid-column:2}
.fr-dialog{border:0;border-radius:var(--radius-panel);background:var(--paper-raised);color:var(--ink);padding:var(--space-loose);max-inline-size:min(26rem,calc(100vw - 2 * var(--space-base)));box-shadow:var(--shadow-raised)}
.fr-dialog::backdrop{background:var(--veil)}
.fr-actions{display:flex;flex-wrap:wrap;gap:var(--space-snug);justify-content:flex-end;margin-block-start:var(--space-loose)}
@media (max-width:30rem){.fr-scores{gap:var(--space-snug)}.fr-bar{grid-template-columns:7rem 1fr 1.5rem}.fr-card{padding:var(--space-base)}}
`
