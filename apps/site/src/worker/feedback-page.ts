// The HTML of GET /_feedback-review (#174). One reader, Jan. Every tester string goes
// through `esc`; the styles read strm-ui tokens only (the built stylesheet is linked, and
// the few rules below use its roles), so light, dark and the phone follow the site.
//
// When the Worker does not find that stylesheet, the motion roles are undefined, so a
// fade does not run and the end state shows at once. A grid rule placed before the link
// still closes a row, and loses to the same selectors in strm-ui when the file is found.
// The closed state and `inert` are added by the script. Without JavaScript a note body
// stays open (`html:not(.js)`), which is how the page read before the disclosure.

import {
  nextVariant,
  summariseVariants,
  type FeedbackConfig,
  type VariantSummary,
} from "@strm/feedback"
import { feedbackConfig } from "../testing/config.ts"
import type { FeedbackReport, LegacyNote, Note, SilentSession } from "./feedback-data.ts"
import { exportJson, exportMarkdown } from "./feedback-export.ts"
import {
  FLAG_LABELS,
  FLAG_RULES_TEXT,
  SCALE_NAMES,
  chipName,
  followupPrompt,
  personaLine,
  personaName,
  reasonName,
  variantName,
} from "./feedback-labels.ts"

export interface PageOptions {
  /** Href of the built strm-ui stylesheet, when the Worker found it. */
  stylesheet?: string | null
  /** The persona the page is filtered to (an id from the config), or null for everyone. */
  persona?: string | null
  /** A `submissionId` from `?note=`. Its note is shown even when the persona filter would hide it. */
  focus?: string | null
  /** The feedback config the notes were read with. Defaults to the site's. */
  config?: FeedbackConfig
}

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

/* Closes a disclosure with the same selectors as ui-expand, before the site stylesheet.
   Same specificity, so strm-ui wins when it loads and adds the fade. */
const FALLBACK = `.ui-expand__panel{display:grid;grid-template-rows:0fr}.ui-expand__content{min-height:0;overflow:hidden}.ui-expand:is([open],:has(> .ui-expand__trigger[aria-expanded="true"]))>.ui-expand__panel{grid-template-rows:1fr}`

export function renderPage(report: FeedbackReport, options: PageOptions = {}): string {
  const config = options.config ?? feedbackConfig
  const focused = report.notes.some((n) => n.submissionId === options.focus)
  const persona = focused ? null : (options.persona ?? null)
  const shown = persona === null ? report.notes : report.notes.filter((n) => n.persona === persona)
  const link = options.stylesheet ? `<link rel="stylesheet" href="${esc(options.stylesheet)}">` : ""
  const stamp = formatDate(report.generatedAt)
  const exportOptions = { generatedAt: report.generatedAt, persona, config }
  const slug = `${persona ?? "all"}-${report.generatedAt.slice(0, 10)}`
  const dataUrl = (type: string, text: string): string =>
    `data:${type};charset=utf-8,${encodeURIComponent(text)}`
  const heading =
    persona === null
      ? "Notes, newest first"
      : `Notes, persona: ${esc(personaName(config, persona))}`
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>Feedback review</title>
<script>document.documentElement.classList.add("js")</script>
<style>${FALLBACK}</style>
${link}
<style>${STYLE}</style>
</head>
<body>
<main class="fr">
<header class="fr-head">
  <div>
    <p class="fr-eyebrow">Testing notes, private</p>
    <h1 class="fr-title">Feedback review</h1>
    <p class="fr-meta">Read ${esc(stamp)} (Oslo) · ${report.summary.notes} ${report.summary.notes === 1 ? "note" : "notes"}, ${report.summary.sessions} ${report.summary.sessions === 1 ? "session" : "sessions"}</p>
  </div>
  <div class="fr-export" role="group" aria-label="Export the notes shown${persona === null ? "" : ` (${esc(personaName(config, persona))})`}">
    <a class="fr-button" id="export-json" href="${esc(dataUrl("application/json", exportJson(shown, exportOptions)))}" download="feedback-${esc(slug)}.json">Export JSON</a>
    <a class="fr-button" id="export-md" href="${esc(dataUrl("text/markdown", exportMarkdown(shown, exportOptions)))}" download="feedback-${esc(slug)}.md">Export Markdown</a>
  </div>
</header>
${renderGenerator(report, config)}
${renderFilters(report, config, persona)}
${renderMatrix(shown, config)}
<section aria-labelledby="notes-h">
  <div class="fr-notes-head">
    <h2 id="notes-h" class="fr-h2">${heading} <span class="fr-count">${shown.length}</span></h2>
    ${shown.length > 1 ? MODE_TOGGLE : ""}
  </div>
  ${shown.length === 0 ? `<p class="fr-empty">${report.notes.length === 0 ? "No notes yet." : "No notes from this persona."}</p>` : `<div class="fr-notes" id="notes" data-mode="list">\n${shown.map((note, index) => renderNote(note, noteId(shown, index), config)).join("\n")}\n</div>${shown.length > 1 ? PAGER(shown.length) : ""}`}
</section>
${renderLegacy(report.legacy)}
${renderSilent(report.silent)}
<p class="fr-meta fr-foot"><a href="/api/feedback-list" download="feedback-raw-${esc(report.generatedAt.slice(0, 10))}.json">All stored data as raw JSON</a></p>
<dialog class="fr-dialog ui-overlay" id="confirm" aria-labelledby="confirm-h">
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

/** JSON for a script tag: `<` is escaped so a tester's text cannot close the tag. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c")
}

function renderGenerator(report: FeedbackReport, config: FeedbackConfig): string {
  const order = [...config.variants.ids]
  const ratedCount: Record<string, number> = {}
  const ratedNames: Record<string, string[]> = {}
  for (const id of order) {
    ratedCount[id] = 0
    ratedNames[id] = []
  }
  for (const note of report.notes) {
    ratedCount[note.variantRated] = (ratedCount[note.variantRated] ?? 0) + 1
    ratedNames[note.variantRated]?.push((note.testerName || note.signature).trim().toLowerCase())
  }
  const next = nextVariant(ratedCount, order)
  const data = {
    order,
    names: Object.fromEntries(order.map((id) => [id, variantName(id)])),
    ratedCount,
    ratedNames,
  }
  const counts = order
    .map(
      (id) =>
        `<li data-variant="${esc(id)}"><span class="fr-gen-name">${esc(variantName(id))}</span> <b class="fr-gen-n">${ratedCount[id] ?? 0}</b><span class="fr-gen-wait fr-meta"></span></li>`
    )
    .join("")
  return `<section class="fr-gen" id="fr-gen" aria-labelledby="gen-h">
  <h2 id="gen-h" class="fr-h2">Tester link</h2>
  <form class="fr-gen-form" id="fr-gen-form">
    <label class="fr-gen-label" for="fr-gen-name">Tester name</label>
    <div class="fr-gen-row">
      <input class="fr-input" id="fr-gen-name" name="name" type="text" maxlength="80" autocomplete="off" required>
      <button class="fr-button" type="submit">Make link</button>
    </div>
  </form>
  <p class="fr-meta" id="fr-gen-next">Next variant: <strong>${esc(variantName(next))}</strong></p>
  <ul class="fr-gen-counts" id="fr-gen-counts" aria-label="Testers per variant">${counts}</ul>
  <div class="fr-gen-out" id="fr-gen-out" hidden>
    <label class="fr-gen-label" for="fr-gen-link">Link for <span id="fr-gen-who"></span></label>
    <div class="fr-gen-row">
      <input class="fr-input" id="fr-gen-link" type="text" readonly>
      <button class="fr-button" type="button" id="fr-gen-copy">Copy</button>
    </div>
    <p class="fr-meta" id="fr-gen-status" role="status"></p>
  </div>
  <script type="application/json" id="fr-gen-data">${jsonForScript(data)}</script>
</section>`
}

function renderFilters(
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

function renderMatrix(notes: Note[], config: FeedbackConfig): string {
  const summaries = summariseVariants(notes, config)
  const onlyOne = notes.filter((n) => n.favorite === "one").length
  const cards = summaries.map((summary) => renderVariant(summary, notes, config)).join("\n")
  return `<section class="fr-matrix" aria-labelledby="matrix-h">
  <h2 id="matrix-h" class="fr-h2">Variants <span class="fr-count">${notes.length}</span></h2>
  <p class="fr-meta fr-matrix-note">Each tester rated one variant. Counts per score; an average appears from 5 notes. Favourite votes count any variant a tester named, rated or not${onlyOne > 0 ? `; ${onlyOne} ${onlyOne === 1 ? "tester" : "testers"} saw only one` : ""}.</p>
  <div class="fr-variants">
${cards}
  </div>
</section>`
}

function renderVariant(summary: VariantSummary, notes: Note[], config: FeedbackConfig): string {
  const name = variantName(summary.variant)
  const own = notes.filter((n) => n.variantRated === summary.variant)
  const reasons = summary.reasons.length
    ? summary.reasons
        .map((r) => `<span class="fr-tag">${esc(reasonName(config, r.id))} ${r.count}</span>`)
        .join("")
    : `<span class="fr-meta">no reasons given</span>`
  const scales =
    summary.testers === 0
      ? ""
      : summary.scales.map((s) => renderScale(s, summary.testers, config)).join("")
  const quotes = own.filter((n) => n.friction.trim() !== "")
  return `<article class="fr-variant" data-variant="${esc(summary.variant)}" aria-labelledby="v-${esc(summary.variant || "default")}-h">
  <header class="fr-variant-head">
    <h3 class="fr-h3-plain" id="v-${esc(summary.variant || "default")}-h">${esc(name)}</h3>
    <p class="fr-meta"><strong class="fr-testers">${summary.testers}</strong> ${summary.testers === 1 ? "tester" : "testers"} rated it</p>
  </header>
  <p class="fr-votes"><span>Favourite <strong>${summary.favoriteVotes}</strong></span><span class="fr-tags">${reasons}</span></p>
  ${summary.testers === 0 ? `<p class="fr-empty">Nobody rated this one yet.</p>` : `<div class="fr-scales">${scales}</div>`}
  ${quotes.length === 0 ? "" : `<ul class="fr-quotes" aria-label="Friction under ${esc(name)}">${quotes.map((n) => renderQuote(n, noteId(notes, notes.indexOf(n)), config)).join("")}</ul>`}
</article>`
}

function renderScale(
  scale: VariantSummary["scales"][number],
  testers: number,
  config: FeedbackConfig
): string {
  const known = config.scales.find((s) => s.id === scale.scale)
  const label = SCALE_NAMES[scale.scale] ?? scale.scale
  const bars = scale.counts
    .map((count, i) => {
      const height = testers === 0 ? 0 : Math.round((count / testers) * 100)
      return `<li><span class="fr-dist-n">${count}</span><span class="fr-dist-track" aria-hidden="true"><span class="fr-dist-fill" style="height:${height}%"></span></span><span class="fr-dist-v">${scale.min + i}</span></li>`
    })
    .join("")
  const spoken = scale.counts.map((count, i) => `${scale.min + i}: ${count}`).join(", ")
  const average =
    scale.average === null
      ? `<span class="fr-meta">average from 5 notes</span>`
      : `<span class="fr-meta">average <strong>${scale.average}</strong></span>`
  const ends = known ? `${esc(known.anchors.low.en)} to ${esc(known.anchors.high.en)}` : ""
  return `<div class="fr-scale" data-scale="${esc(scale.scale)}">
    <p class="fr-scale-head"><span class="fr-scale-name">${esc(label)}</span>${average}</p>
    <ol class="fr-dist" role="img" aria-label="${esc(label)}, notes per score. ${esc(spoken)}">${bars}</ol>
    ${ends ? `<p class="fr-meta fr-scale-ends">${ends}</p>` : ""}
  </div>`
}

function flagTags(note: Note): string {
  return note.flags
    .map(
      (flag) =>
        `<span class="fr-flag" data-flag="${esc(flag)}" title="${esc(FLAG_RULES_TEXT[flag])}">${esc(FLAG_LABELS[flag])}</span>`
    )
    .join("")
}

function renderQuote(note: Note, id: string, config: FeedbackConfig): string {
  const who = note.testerName || note.signature || "Anonymous"
  return `<li class="fr-quote"><blockquote class="fr-quote-text">${esc(note.friction)}</blockquote><p class="fr-meta fr-quote-by"><a href="#${esc(id)}">${esc(who)}</a> · ${esc(personaLine(config, note.persona, note.personaNote))}${note.flags.length ? ` ${flagTags(note)}` : ""}</p></li>`
}

function scoreRow(label: string, value: number, max = 5): string {
  const marks = Array.from(
    { length: max },
    (_, i) => `<span class="fr-mark${i + 1 <= value ? " is-on" : ""}"></span>`
  ).join("")
  return `<div class="fr-score"><dt>${esc(label)}</dt><dd><span class="fr-marks" aria-hidden="true">${marks}</span><span class="fr-num">${value}<span class="fr-of">/${max}</span></span></dd></div>`
}

/** A stable anchor per note, from its `submissionId`. The mail links to it (#273). */
function noteId(notes: Note[], index: number): string {
  const note = notes[index]
  if (!note) return "note"
  const earlier = notes.slice(0, index).filter((n) => n.submissionId === note.submissionId).length
  return `note-${note.submissionId}${earlier === 0 ? "" : `-${earlier + 1}`}`
}

const MODE_TOGGLE = `<div class="fr-mode" role="group" aria-label="View">
      <button type="button" class="fr-seg" data-mode="list" aria-pressed="true">List</button>
      <button type="button" class="fr-seg" data-mode="one" aria-pressed="false">One by one</button>
    </div>`

const PAGER = (total: number): string => `
<nav class="fr-pager" id="pager" aria-label="Notes">
  <button type="button" class="fr-button" data-step="-1">Previous</button>
  <p class="fr-pos" id="pos" aria-live="polite">1 / ${total}</p>
  <button type="button" class="fr-button" data-step="1">Next</button>
</nav>`

function firstLine(comment: string): string {
  const line = comment.split(/\r?\n/).find((l) => l.trim() !== "") ?? ""
  return line.trim()
}

function renderFollowup(note: Note, config: FeedbackConfig): string {
  const answer = note.followup
  if (!answer) {
    return `<div class="fr-followup is-empty"><p class="fr-label">Follow-up</p><p class="fr-empty">No follow-up answer.</p></div>`
  }
  const chips = answer.chips
    .map((id) => `<span class="fr-tag">${esc(chipName(config, answer.questionId, id))}</span>`)
    .join("")
  return `<div class="fr-followup"><p class="fr-label">Follow-up</p><p class="fr-meta">${esc(followupPrompt(config, answer.questionId))}</p>${chips ? `<p class="fr-tags">${chips}</p>` : ""}${answer.text ? `<p class="fr-comment">${esc(answer.text)}</p>` : answer.chips.length === 0 ? `<p class="fr-empty">Answered with no content.</p>` : ""}</div>`
}

function renderNote(note: Note, id: string, config: FeedbackConfig): string {
  const c = note.context
  const switchedText =
    c.switches.length === 0
      ? "none"
      : c.switches.map((s) => `${esc(variantName(s.from))} to ${esc(variantName(s.to))}`).join(", ")
  const name = note.testerName || note.signature || "Anonymous"
  const signed =
    note.signature && note.signature !== note.testerName ? ` (signed ${esc(note.signature)})` : ""
  const when = esc(formatDate(note.receivedAt))
  const favourite = esc(variantName(note.favorite))
  const reasons = note.favoriteReasons.map((r) => reasonName(config, r))
  const snippet = firstLine(note.friction)
  const { clarity, level, conviction } = note.scores
  const label = `Clarity ${clarity}, level ${level}, conviction ${conviction}, out of 5`
  const persona = esc(personaLine(config, note.persona, note.personaNote))
  return `<article class="fr-card ui-expand" id="${esc(id)}" data-session="${esc(note.sessionId)}" data-persona="${esc(note.persona)}" data-variant="${esc(note.variantRated)}">
  <button type="button" class="fr-row ui-expand__trigger" aria-controls="${esc(id)}-body">
    <span class="fr-row-top"><span class="fr-name">${esc(name)}</span><span class="fr-meta">${when}</span></span>
    <span class="fr-row-meta">
      <span class="fr-mini" role="img" aria-label="${esc(label)}"><b>${clarity}</b><b>${level}</b><b>${conviction}</b></span>
      <span class="fr-tag">Variant ${esc(variantName(note.variantRated))}</span>
      <span class="fr-tag">${persona}</span>
      ${flagTags(note)}
    </span>
    <span class="fr-snippet${snippet ? "" : " fr-empty"}">${snippet ? esc(snippet) : "No friction written"}</span>
  </button>
  <div class="ui-expand__panel" id="${esc(id)}-body">
  <div class="ui-expand__content">
  <div class="fr-body">
    <header class="fr-card-head">
      <h3 class="fr-name-big">${esc(name)}<span class="fr-signed">${signed}</span></h3>
      <time class="fr-meta" datetime="${esc(note.receivedAt)}">${when}</time>
    </header>
    ${note.friction ? `<p class="fr-comment fr-friction">${esc(note.friction)}</p>` : `<p class="fr-empty">No friction written.</p>`}
    ${note.flags.length ? `<p class="fr-flags" aria-label="Flags">${flagTags(note)}</p>` : ""}
    <p class="fr-facts"><span>Rated <strong>${esc(variantName(note.variantRated))}</strong></span><span>Persona <strong>${persona}</strong></span><span>Favourite <strong>${favourite}</strong>${reasons.length ? ` · ${esc(reasons.join(", "))}` : ""}</span></p>
    <dl class="fr-scores">
      ${scoreRow("Clarity", clarity)}
      ${scoreRow("Level", level)}
      ${scoreRow("Conviction", conviction)}
    </dl>
    ${renderFollowup(note, config)}
    <details class="fr-context ui-expand">
      <summary class="ui-expand__trigger">Context of this session</summary>
      <div class="ui-expand__panel"><div class="ui-expand__content">
      <dl class="fr-ctx">
        <div><dt>Rated variant</dt><dd>${esc(variantName(note.variantRated))}</dd></div>
        <div><dt>Variants seen</dt><dd>${esc(c.variantsSeen.map(variantName).join(", "))}</dd></div>
        <div><dt>Time to the note</dt><dd>${esc(formatDuration(c.secondsToNote))}</dd></div>
        <div><dt>Furthest point</dt><dd>${esc(furthestText(c.furthest))}</dd></div>
        <div><dt>Device</dt><dd>${c.device === "phone" ? "Phone" : "Desktop"}, ${c.viewport.w} x ${c.viewport.h}</dd></div>
        <div><dt>Theme</dt><dd>${esc(c.theme || "unknown")}</dd></div>
        <div><dt>Versions switched</dt><dd>${switchedText}</dd></div>
        <div><dt>Feedback language</dt><dd>${esc(c.feedbackLang || "unknown")}</dd></div>
        <div><dt>Page language</dt><dd>${esc(c.pageLang || "unknown")}</dd></div>
        <div><dt>Reduced motion</dt><dd>${c.reducedMotion ? "yes" : "no"}</dd></div>
      </dl>
      </div></div>
    </details>
    <footer class="fr-card-foot">
      <button type="button" class="fr-button fr-quiet" data-delete="${esc(note.sessionId)}" data-label="${esc(name)}">Delete session</button>
    </footer>
  </div>
  </div>
  </div>
</article>`
}

function renderLegacy(legacy: LegacyNote[]): string {
  if (legacy.length === 0) return ""
  const rows = legacy
    .map((n) => {
      const name = n.testerName || n.signature || "Anonymous"
      return `<li class="fr-legacy-row" data-session="${esc(n.sessionId)}">
    <span class="fr-legacy-top"><span class="fr-name">${esc(name)}</span> <span class="fr-meta">${esc(formatDate(n.receivedAt))}</span></span>
    <span class="fr-row-meta"><span class="fr-tag">Visuals ${n.scores.visuals} · Clarity ${n.scores.clarity} · Tone ${n.scores.tone}</span><span class="fr-tag">Favourite ${esc(variantName(n.favorite))}</span><span class="fr-tag">Saw ${esc(variantName(n.copy))}</span></span>
    <span class="fr-legacy-text">${n.comment ? esc(n.comment) : '<span class="fr-empty">No comment</span>'}</span>
    <button class="fr-button fr-quiet" data-delete="${esc(n.sessionId)}" data-label="${esc(name)}">Delete</button>
  </li>`
    })
    .join("")
  return `<section class="fr-silent fr-legacy" aria-labelledby="legacy-h">
  <details class="ui-expand">
    <summary class="ui-expand__trigger" id="legacy-h">Legacy: ${legacy.length} ${legacy.length === 1 ? "note" : "notes"} from the first form (v1)</summary>
    <div class="ui-expand__panel"><div class="ui-expand__content">
    <p class="fr-meta">Different scales (visuals, clarity, tone) and one comment. Not in the matrix, the filter or the exports.</p>
    <ul class="fr-silent-list">${rows}</ul>
    </div></div>
  </details>
</section>`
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
  <details class="ui-expand">
    <summary class="ui-expand__trigger" id="silent-h">${silent.length} ${silent.length === 1 ? "session" : "sessions"} without a note</summary>
    <div class="ui-expand__panel"><div class="ui-expand__content">
    <ul class="fr-silent-list">${rows}</ul>
    </div></div>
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
  if (response.ok) { history.replaceState(null, "", location.pathname + location.search); location.reload() }
  else { target.disabled = false; target.textContent = "Failed, try again" }
})

// The link generator. The rotation is the package's nextVariant, carried as source.
// A link that was made here and has no note yet counts as one for its variant, so two links in
// a row go to two variants. It stops counting when a note arrives under the same name.
{
  const form = document.getElementById("fr-gen-form")
  const dataNode = document.getElementById("fr-gen-data")
  if (form && dataNode) {
    const nextVariant = (${nextVariant.toString()})
    const data = JSON.parse(dataNode.textContent)
    const KEY = "fr-issued"
    const field = document.getElementById("fr-gen-name")
    const out = document.getElementById("fr-gen-out")
    const linkField = document.getElementById("fr-gen-link")
    const who = document.getElementById("fr-gen-who")
    const status = document.getElementById("fr-gen-status")
    const nextNode = document.getElementById("fr-gen-next")
    const norm = (value) => value.trim().toLowerCase()
    const readIssued = () => {
      try {
        const list = JSON.parse(localStorage.getItem(KEY) || "[]")
        return Array.isArray(list) ? list.filter((item) => item && typeof item.n === "string" && typeof item.v === "string") : []
      } catch { return [] }
    }
    const writeIssued = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-200))) } catch {} }
    const waiting = () => readIssued().filter((item) => data.order.includes(item.v) && !(data.ratedNames[item.v] || []).includes(norm(item.n)))
    function counts() {
      const total = {}
      const pending = {}
      for (const id of data.order) { total[id] = data.ratedCount[id] || 0; pending[id] = 0 }
      for (const item of waiting()) { total[item.v] += 1; pending[item.v] += 1 }
      return { total, pending }
    }
    function paintCounts() {
      const { total, pending } = counts()
      for (const li of document.querySelectorAll("#fr-gen-counts li")) {
        const id = li.dataset.variant
        li.querySelector(".fr-gen-n").textContent = String(data.ratedCount[id] || 0)
        li.querySelector(".fr-gen-wait").textContent = pending[id] ? " + " + pending[id] + " sent" : ""
      }
      nextNode.querySelector("strong").textContent = data.names[nextVariant(total, data.order)]
    }
    function linkFor(name) {
      const existing = waiting().find((item) => norm(item.n) === norm(name))
      const variant = existing ? existing.v : nextVariant(counts().total, data.order)
      const rest = readIssued().filter((item) => norm(item.n) !== norm(name))
      writeIssued(rest.concat([{ n: name.trim(), v: variant }]))
      const params = new URLSearchParams()
      params.set("tester", name.trim())
      if (variant) params.set("copy", variant)
      return { href: location.origin + "/?" + params.toString(), variant }
    }
    form.addEventListener("submit", (event) => {
      event.preventDefault()
      const name = field.value
      if (!name.trim()) return
      const made = linkFor(name)
      linkField.value = made.href
      who.textContent = name.trim() + " (variant " + data.names[made.variant] + ")"
      out.hidden = false
      status.textContent = ""
      paintCounts()
    })
    document.getElementById("fr-gen-copy").addEventListener("click", async () => {
      linkField.select()
      let done = false
      try { await navigator.clipboard.writeText(linkField.value); done = true } catch {}
      if (!done) { try { done = document.execCommand("copy") } catch {} }
      status.textContent = done ? "Copied." : "Select the link and copy it."
    })
    paintCounts()
  }
}

function motionOn() {
  let stored = null
  try { stored = localStorage.getItem("strm-motion") } catch {}
  if (stored === "reduced" || stored === "full") document.documentElement.dataset.motion = stored
  if (stored === "reduced") return false
  if (stored === "full") return true
  try { return !matchMedia("(prefers-reduced-motion: reduce)").matches } catch { return true }
}
const scroll = (el, block) => el.scrollIntoView({ block, behavior: motionOn() ? "smooth" : "auto" })
motionOn()

const notes = document.getElementById("notes")
if (notes) {
  const cards = [...notes.querySelectorAll(".fr-card")]
  const pager = document.getElementById("pager")
  const pos = document.getElementById("pos")
  const segs = [...document.querySelectorAll(".fr-seg")]
  let mode = "list"
  let current = 0
  let open = -1
  let contextOpen = false
  let motionFrame = 0
  let motionGeneration = 0
  let detachInput = () => {}
  let probeNode = null
  const saved = () => { try { return localStorage.getItem("fr-mode") } catch { return null } }
  const keep = (value) => { try { localStorage.setItem("fr-mode", value) } catch {} }
  // The note is named by the hash, or by ?note=<id> (a login redirect can drop the hash).
  const fromHash = () => {
    const byHash = cards.findIndex((card) => "#" + card.id === location.hash)
    if (byHash >= 0 || location.hash) return byHash
    const wanted = new URLSearchParams(location.search).get("note")
    return wanted ? cards.findIndex((card) => card.id === "note-" + wanted) : -1
  }

  function paint() {
    notes.dataset.mode = mode
    cards.forEach((card, index) => {
      const row = card.querySelector(".fr-row")
      const panel = card.querySelector(":scope > .ui-expand__panel")
      const expanded = mode === "one" ? index === current : index === open
      row.setAttribute("aria-expanded", String(expanded))
      if (expanded) panel.removeAttribute("inert")
      else panel.setAttribute("inert", "")
      card.classList.toggle("is-open", expanded)
      card.classList.toggle("is-current", mode === "one" && index === current)
    })
    segs.forEach((seg) => seg.setAttribute("aria-pressed", String(seg.dataset.mode === mode)))
    if (pager) {
      pager.classList.toggle("is-on", mode === "one")
      pager.querySelector('[data-step="-1"]').disabled = current === 0
      pager.querySelector('[data-step="1"]').disabled = current === cards.length - 1
      pos.textContent = (current + 1) + " / " + cards.length
    }
  }
  function mark(index) {
    const card = index >= 0 ? cards[index] : null
    const id = card ? card.id : ""
    // The hash is the address of the note. Taking the id off while it is written
    // keeps the browser from scrolling to that anchor.
    if (card) card.removeAttribute("id")
    history.replaceState(null, "", location.pathname + location.search + (id ? "#" + id : ""))
    if (card && id) card.id = id
  }
  function noteContext(card) {
    return card.querySelector("details.fr-context")
  }
  function applyContext() {
    for (const card of cards) {
      const details = noteContext(card)
      if (!details) continue
      if (!card.classList.contains("is-current")) details.classList.add("is-kept")
      if (details.open !== contextOpen) details.open = contextOpen
    }
  }
  function stopMotion() {
    motionGeneration += 1
    detachInput()
    detachInput = () => {}
    if (motionFrame) cancelAnimationFrame(motionFrame)
    motionFrame = 0
    if (probeNode) {
      for (const anim of probeNode.getAnimations()) anim.cancel()
      probeNode.remove()
      probeNode = null
    }
  }
  function clearHeight(event) {
    if (event.target !== notes || event.propertyName !== "height") return
    notes.style.height = ""
    notes.removeEventListener("transitionend", clearHeight)
  }
  function glide(to) {
    const from = notes.getBoundingClientRect().height
    notes.removeEventListener("transitionend", clearHeight)
    notes.style.height = to + "px"
    if (Math.abs(to - from) < 1) {
      notes.style.height = ""
      return
    }
    notes.addEventListener("transitionend", clearHeight)
  }
  function motionMs() {
    const time = getComputedStyle(document.documentElement).getPropertyValue("--motion-move").trim()
    const amount = parseFloat(time)
    if (!amount) return 0
    return time.endsWith("ms") ? amount : amount * 1000
  }
  function dropSpacer() {
    const spacer = document.getElementById("fr-scroll-hold")
    if (spacer) spacer.remove()
  }
  function ensureSpacer() {
    let spacer = document.getElementById("fr-scroll-hold")
    if (!spacer) {
      spacer = document.createElement("div")
      spacer.id = "fr-scroll-hold"
      spacer.setAttribute("aria-hidden", "true")
      ;(pager || notes).after(spacer)
    }
    spacer.style.transition = "none"
    return spacer
  }
  function setSpacer(spacer, gap, keep) {
    if (!spacer || !spacer.isConnected) return
    const height = Math.max(0, gap) + Math.max(0, keep)
    if (height < 0.5) {
      spacer.remove()
      return
    }
    spacer.style.height = height + "px"
  }
  function pinScroll(top) {
    window.scrollTo({ top: Math.max(0, top), behavior: "instant" })
  }
  // Where the page may sit once the notes are at the new height and the spacer is gone.
  function scrollTarget(locked, to) {
    const rect = notes.getBoundingClientRect()
    const startY = window.scrollY
    const spacer = document.getElementById("fr-scroll-hold")
    const spacerNow = spacer ? spacer.getBoundingClientRect().height : 0
    const finalHeight = document.documentElement.scrollHeight - locked + to - spacerNow
    const max = Math.max(0, finalHeight - window.innerHeight)
    const docTop = Math.max(0, rect.top + startY)
    if (rect.top >= -1) return { startY, target: Math.min(startY, max) }
    return { startY, target: Math.min(docTop, max) }
  }
  function settleNow() {
    notes.style.transition = "none"
    notes.style.height = ""
    dropSpacer()
    void notes.offsetHeight
    notes.style.transition = ""
    const rect = notes.getBoundingClientRect()
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
    const docTop = Math.max(0, rect.top + window.scrollY)
    if (rect.top < -1) pinScroll(Math.min(docTop, max))
    else pinScroll(Math.min(window.scrollY, max))
  }
  // One eased scroll on --motion-move / --ease-out, the same interval as the height glide.
  // The spacer tracks the notes' height so it is gone when the glide ends. Wheel, touch or
  // a key cancels the scroll and leaves the reader where they are.
  function easeScroll(plan, to) {
    const generation = motionGeneration
    const duration = motionMs()
    const spacer = document.getElementById("fr-scroll-hold")
    const distance = Math.abs(plan.target - plan.startY)
    if (!(duration > 0) || (distance < 1 && !spacer)) return
    const easing = getComputedStyle(document.documentElement).getPropertyValue("--ease-out").trim() || "ease-out"
    const probe = document.createElement("div")
    probe.setAttribute("aria-hidden", "true")
    probe.style.cssText = "position:fixed;inline-size:0;block-size:0;overflow:hidden;opacity:0;pointer-events:none"
    document.body.append(probe)
    probeNode = probe
    let anim
    try {
      anim = probe.animate([{ transform: "translateY(0px)" }, { transform: "translateY(1px)" }], { duration, easing })
    } catch {
      anim = probe.animate([{ transform: "translateY(0px)" }, { transform: "translateY(1px)" }], { duration, easing: "ease-out" })
    }
    let cancelled = false
    let keep = 0
    const startedAt = performance.now()
    // The wheel's own smoothing arrives after the event. Each frame after a cancel
    // raises the spacer to the highest scrollY the reader has actually reached.
    const holdForReader = () => {
      const node = document.getElementById("fr-scroll-hold")
      const spacerNow = node ? node.getBoundingClientRect().height : 0
      const notesNow = notes.getBoundingClientRect().height
      const base = document.documentElement.scrollHeight - spacerNow - notesNow + to
      const needed = Math.max(0, Math.ceil(window.scrollY + window.innerHeight - base))
      if (needed > keep) keep = needed
    }
    const placeHold = (gap) => {
      const extra = cancelled ? keep : 0
      const height = Math.max(0, gap) + extra
      let node = document.getElementById("fr-scroll-hold")
      if (height < 0.5) {
        if (node) node.remove()
        return
      }
      if (!node) node = ensureSpacer()
      node.style.height = height + "px"
    }
    const onCancel = () => {
      if (cancelled || generation !== motionGeneration) return
      cancelled = true
      anim.cancel()
      holdForReader()
    }
    const passive = { capture: true, passive: true }
    const keys = { capture: true }
    window.addEventListener("wheel", onCancel, passive)
    window.addEventListener("touchmove", onCancel, passive)
    window.addEventListener("keydown", onCancel, keys)
    detachInput = () => {
      window.removeEventListener("wheel", onCancel, passive)
      window.removeEventListener("touchmove", onCancel, passive)
      window.removeEventListener("keydown", onCancel, keys)
    }
    let stillFrames = 0
    let lastHeld = -1
    const frame = () => {
      if (generation !== motionGeneration) return
      if (cancelled) holdForReader()
      const timing = anim.effect ? anim.effect.getComputedTiming() : null
      const progress = timing && typeof timing.progress === "number" ? timing.progress : 0
      const glideDone = cancelled || anim.playState === "finished" || progress >= 1
      if (!cancelled && distance >= 1) pinScroll(plan.startY + (plan.target - plan.startY) * progress)
      const visual = notes.getBoundingClientRect().height
      if (glideDone && Math.abs(visual - to) < 1) {
        notes.style.height = ""
        notes.removeEventListener("transitionend", clearHeight)
      }
      if (cancelled) holdForReader()
      const gap = notes.style.height ? Math.max(0, notes.getBoundingClientRect().height - to) : 0
      if (cancelled || spacer) placeHold(gap)
      if (glideDone && !notes.style.height) {
        if (!cancelled && distance >= 1) {
          const rect = notes.getBoundingClientRect()
          const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
          const docTop = Math.max(0, rect.top + window.scrollY)
          if (rect.top < -1) pinScroll(Math.min(docTop, max))
          else if (window.scrollY > max) pinScroll(max)
        }
        if (cancelled) {
          holdForReader()
          placeHold(0)
          const y = window.scrollY
          if (y > lastHeld + 0.5) {
            lastHeld = y
            stillFrames = 0
          } else stillFrames += 1
          // The browser's wheel smoothing can still be moving after the glide.
          if (stillFrames < 4 && performance.now() - startedAt < duration + 700) {
            motionFrame = requestAnimationFrame(frame)
            return
          }
        }
        if (cancelled || spacer) placeHold(0)
        if (probeNode === probe) {
          probe.remove()
          probeNode = null
        }
        detachInput()
        detachInput = () => {}
        motionFrame = 0
        return
      }
      motionFrame = requestAnimationFrame(frame)
    }
    motionFrame = requestAnimationFrame(frame)
  }
  function setMode(next) {
    if (next === mode) return
    const toList = next === "list"
    if (toList) notes.classList.add("is-snap")
    for (const card of cards) card.classList.remove("is-leaving")
    mode = next
    keep(mode)
    if (toList) notes.style.height = ""
    if (mode === "one") { current = open >= 0 ? open : Math.max(current, 0); mark(current) }
    else { open = current; mark(open) }
    paint()
    if (toList) { void notes.offsetHeight; notes.classList.remove("is-snap") }
  }
  function go(step) {
    const next = Math.min(cards.length - 1, Math.max(0, current + step))
    if (next === current) return
    const prev = cards[current]
    const from = notes.getBoundingClientRect().height
    stopMotion()
    notes.style.transition = "none"
    notes.style.height = from + "px"
    void notes.offsetHeight
    notes.style.transition = ""
    for (const card of cards) card.classList.remove("is-leaving")
    if (prev) prev.classList.add("is-leaving")
    notes.dataset.dir = step < 0 ? "-1" : "1"
    current = next
    mark(current)
    paint()
    const arrived = cards[current]
    let to = from
    if (prev) {
      const leaving = noteContext(prev)
      if (leaving) contextOpen = leaving.open
    }
    if (arrived) {
      const details = noteContext(arrived)
      if (details) {
        details.classList.add("is-kept")
        if (details.open !== contextOpen) details.open = contextOpen
      }
      arrived.style.alignSelf = "start"
      arrived.style.height = "max-content"
      to = arrived.getBoundingClientRect().height
      arrived.style.height = ""
      arrived.style.alignSelf = ""
    }
    const plan = scrollTarget(from, to)
    if (!(motionMs() > 0 && motionOn())) {
      settleNow()
      return
    }
    if (from > to + 1) {
      const spacer = ensureSpacer()
      spacer.style.height = (from - to) + "px"
    }
    if (to > 1) glide(to)
    else notes.style.height = ""
    easeScroll(plan, to)
  }

  const start = fromHash()
  mode = saved() === "one" ? "one" : "list"
  if (start >= 0) { current = start; open = start }
  paint()
  if (start >= 0) {
    // A note inside a folded group is opened first, so there is something to scroll to.
    for (let el = cards[start].parentElement; el; el = el.parentElement) {
      if (el instanceof HTMLDetailsElement) el.open = true
    }
    if (mode === "list") scroll(cards[start], "center")
  }

  notes.addEventListener("click", (event) => {
    const summary = event.target instanceof Element ? event.target.closest("summary") : null
    const details = summary ? summary.closest("details.fr-context") : null
    if (details) details.classList.remove("is-kept")
    const row = event.target instanceof Element ? event.target.closest(".fr-row") : null
    if (!row || mode !== "list") return
    const index = cards.indexOf(row.closest(".fr-card"))
    open = open === index ? -1 : index
    mark(open)
    paint()
  })
  notes.addEventListener("toggle", (event) => {
    const details = event.target
    if (!(details instanceof HTMLDetailsElement) || !details.classList.contains("fr-context")) return
    if (details.open === contextOpen) return
    contextOpen = details.open
    applyContext()
  }, true)
  segs.forEach((seg) => seg.addEventListener("click", () => setMode(seg.dataset.mode)))
  if (pager) pager.addEventListener("click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("[data-step]") : null
    if (button) go(Number(button.dataset.step))
  })
  document.addEventListener("keydown", (event) => {
    if (mode !== "one" || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (dialog.open) return
    const tag = event.target instanceof Element ? event.target.tagName : ""
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return
    if (event.key === "ArrowLeft") { go(-1); event.preventDefault() }
    if (event.key === "ArrowRight") { go(1); event.preventDefault() }
  })
  let x = 0, y = 0
  notes.addEventListener("touchstart", (event) => { x = event.changedTouches[0].clientX; y = event.changedTouches[0].clientY }, { passive: true })
  notes.addEventListener("touchend", (event) => {
    if (mode !== "one") return
    const dx = event.changedTouches[0].clientX - x
    const dy = event.changedTouches[0].clientY - y
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1)
  }, { passive: true })
  window.addEventListener("hashchange", () => {
    const index = fromHash()
    if (index < 0) return
    current = index
    open = index
    paint()
  })
}
`

const STYLE = `
html{overflow-anchor:none}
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
.fr-notes-head{display:flex;flex-wrap:wrap;gap:var(--space-snug);align-items:center;justify-content:space-between;margin-block-end:var(--space-snug)}
.fr-notes-head .fr-h2{margin-block-end:0}
.fr-mode{display:inline-flex;border:1px solid var(--line);border-radius:var(--radius-pill);padding:var(--space-hair)}
.fr-seg{font:inherit;font-variation-settings:inherit;min-block-size:2.75rem;padding-inline:var(--space-base);border:0;border-radius:var(--radius-pill);background:transparent;color:var(--ink-mute);cursor:pointer}
.fr-seg[aria-pressed="true"]{background:var(--accent-fill);color:var(--on-accent)}
.fr-card{background:var(--paper-raised);border-radius:var(--radius-panel);margin-block-end:var(--space-snug);overflow:hidden}
.fr-card.is-open{box-shadow:var(--shadow-raised)}
.fr-row{font:inherit;font-variation-settings:inherit;text-align:start;inline-size:100%;display:grid;grid-template-columns:auto 1fr;gap:var(--space-tight);padding:var(--space-base) var(--space-loose);border:0;background:transparent;color:var(--ink);cursor:pointer;min-block-size:2.75rem}
.fr-row::before{grid-row:1 / span 3;align-self:center}
.fr-row>*{grid-column:2}
.fr-row:hover{background:var(--paper)}
.fr-row[aria-expanded="true"]{cursor:default;background:transparent}
.fr-row-top{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-base);justify-content:space-between;align-items:baseline}
.fr-name{font-variation-settings:"MONO" var(--voice-sans),"wght" 650;overflow-wrap:anywhere}
.fr-row-meta{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-snug);align-items:center;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-mini{display:inline-flex;gap:var(--space-hair)}
.fr-mini b{min-inline-size:1.5rem;padding-inline:var(--space-tight);text-align:center;font-variation-settings:"MONO" var(--voice-mono),"wght" 650;color:var(--ink);background:var(--paper);border-radius:var(--radius-mark)}
.fr-tag{white-space:nowrap}
.fr-snippet{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--ink)}
.fr-snippet.fr-empty{color:var(--ink-mute)}
.fr-row[aria-expanded="true"] .fr-snippet{display:none}
.fr-body{display:grid;gap:var(--space-base);padding:0 var(--space-loose) var(--space-loose)}
.fr-name-big{font-size:var(--type-lead-size);line-height:1.25;font-variation-settings:"MONO" var(--voice-sans),"wght" 650;overflow-wrap:anywhere}
.fr-card-head{display:none}
.fr-notes[data-mode="one"] .fr-row{display:none}
.fr-notes[data-mode="one"]{--fr-dir:1;display:grid;position:relative;overflow:hidden;overflow-anchor:none;margin-block-end:var(--space-snug);transition:height var(--motion-move) var(--ease-out)}
.fr-notes[data-mode="one"][data-dir="-1"]{--fr-dir:-1}
/* One step is a fade plus the overlay's 8px travel. The card that leaves shares the cell and is taken out of flow. The container's height runs from the old card to the new one on --motion-move, so the pager glides. A margin keeps the card off the sticky pager. */
.fr-notes[data-mode="one"]>.fr-card{grid-area:1/1;margin:0;box-shadow:var(--shadow-raised);transition-behavior:allow-discrete;transition-property:opacity,translate,display;transition-duration:var(--overlay-exit);transition-timing-function:var(--ease-out)}
.fr-notes[data-mode="one"]>.fr-card:not(.is-current){position:absolute;inset-inline:0;inset-block-start:0;inline-size:100%;z-index:0;pointer-events:none;display:none;opacity:0;translate:0 calc(var(--overlay-from-travel) * var(--fr-dir) * -1)}
.fr-notes[data-mode="one"]>.fr-card.is-current{position:relative;z-index:1;align-self:start;opacity:1;translate:0 0;transition-duration:var(--overlay-enter)}
@starting-style{.fr-notes[data-mode="one"]>.fr-card.is-current{opacity:0;translate:0 calc(var(--overlay-from-travel) * var(--fr-dir))}}
.fr-notes[data-mode="one"]>.fr-card>.ui-expand__panel,.fr-notes[data-mode="one"]>.fr-card>.ui-expand__panel>.ui-expand__content{transition:none}
.fr-notes[data-mode="one"]>.fr-card:is(.is-current,.is-leaving)>.ui-expand__panel{grid-template-rows:1fr}
.fr-notes[data-mode="one"]>.fr-card:is(.is-current,.is-leaving)>.ui-expand__panel>.ui-expand__content{opacity:1}
.fr-notes.is-snap>.fr-card>.ui-expand__panel,.fr-notes.is-snap>.fr-card>.ui-expand__panel>.ui-expand__content{transition:none}
html:not(.js) .fr-card>.ui-expand__panel{grid-template-rows:1fr}
html:not(.js) .fr-card>.ui-expand__panel>.ui-expand__content{opacity:1}
.fr-notes[data-mode="one"] .fr-body{padding-block-start:var(--space-loose)}
.fr-notes[data-mode="one"] .fr-card-head{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base);align-items:baseline;justify-content:space-between}
/* The pressed segment is a colour, which is paint, so it does not fade. The pager is what appears and leaves. */
.fr-pager{position:sticky;z-index:2;max-inline-size:44rem;inset-block-end:var(--space-base);display:flex;gap:var(--space-snug);align-items:center;justify-content:space-between;padding:var(--space-tight);background:var(--paper-raised);border-radius:var(--radius-pill);box-shadow:var(--shadow-raised);opacity:0;transition-behavior:allow-discrete;transition-property:opacity,display;transition-duration:var(--overlay-exit);transition-timing-function:var(--ease-out)}
.fr-pager:not(.is-on){display:none}
.fr-pager.is-on{opacity:1;transition-duration:var(--overlay-enter)}
@starting-style{.fr-pager.is-on{opacity:0}}
.fr-pager .fr-button{flex:0 0 auto;min-inline-size:6.5rem}
.fr-pager .fr-button:disabled{opacity:.4;cursor:default}
.fr-pos{font-variation-settings:"MONO" var(--voice-mono),"wght" 500}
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
/* A step keeps the context open or closed. is-kept shows that choice at full size, so the next note does not grow it again. */
.fr-notes[data-mode="one"] details.fr-context.is-kept[open]::details-content{transition:none;height:auto;opacity:1;content-visibility:visible}
.fr-notes[data-mode="one"] details.fr-context.is-kept:not([open])::details-content{transition:none;height:0;opacity:0}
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
.fr-notes,.fr-notes-head{max-inline-size:44rem}
.fr-export{display:flex;flex-wrap:wrap;gap:var(--space-snug)}
.fr-label{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-input{font:inherit;font-variation-settings:inherit;flex:1 1 12rem;min-inline-size:0;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--line);border-radius:var(--radius-pill);background:var(--paper);color:var(--ink)}
.fr-gen{display:grid;gap:var(--space-snug);padding:var(--space-base) var(--space-loose);margin-block-end:var(--space-loose);background:var(--paper-raised);border-radius:var(--radius-panel);max-inline-size:44rem}
.fr-gen .fr-h2{margin-block-end:0}
.fr-gen-form,.fr-gen-out{display:grid;gap:var(--space-tight)}
.fr-gen-label{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-gen-row{display:flex;flex-wrap:wrap;gap:var(--space-snug)}
.fr-gen-counts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base)}
.fr-gen-counts li{white-space:nowrap}
.fr-gen-n{font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-gen-wait{margin-inline-start:var(--space-hair)}
.fr-matrix{margin-block-end:var(--space-section)}
.fr-matrix-note{margin-block-end:var(--space-base);max-inline-size:62ch}
.fr-variants{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,17.5rem),1fr));gap:var(--space-base)}
.fr-variant{display:grid;gap:var(--space-snug);align-content:start;padding:var(--space-base) var(--space-loose);background:var(--paper-raised);border-radius:var(--radius-panel)}
.fr-variant-head{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-base);align-items:baseline;justify-content:space-between}
.fr-h3-plain{font-size:var(--type-lead-size);line-height:1.2;font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-testers,.fr-votes strong{font-variation-settings:"MONO" var(--voice-mono),"wght" 650;color:var(--ink)}
.fr-votes{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-snug);align-items:baseline}
.fr-tags{display:flex;flex-wrap:wrap;gap:var(--space-tight)}
.fr-scales{display:grid;gap:var(--space-snug)}
.fr-scale{display:grid;gap:var(--space-hair)}
.fr-scale-head{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-snug);justify-content:space-between;align-items:baseline}
.fr-scale-name{font-variation-settings:"MONO" var(--voice-sans),"wght" 600}
.fr-scale-ends{font-size:var(--type-label-size)}
.fr-dist{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--space-tight);align-items:end}
.fr-dist li{display:grid;justify-items:center;gap:var(--space-hair);font-size:var(--type-label-size);line-height:var(--type-label-leading)}
.fr-dist-track{display:flex;align-items:end;inline-size:100%;block-size:2.25rem;background:var(--line);border-radius:var(--radius-mark);overflow:hidden}
.fr-dist-fill{display:block;inline-size:100%;background:var(--accent);min-block-size:2px}
.fr-dist-n{font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-dist-v{color:var(--ink-mute)}
.fr-quotes{display:grid;gap:var(--space-snug);padding-block-start:var(--space-tight);border-block-start:1px solid var(--line)}
.fr-quote{display:grid;gap:var(--space-hair)}
.fr-quote-text{margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;line-clamp:4;overflow:hidden;white-space:pre-line;overflow-wrap:anywhere}
.fr-quote-by a{color:var(--ink);overflow-wrap:anywhere}
.fr-quote-by .fr-flag{margin-inline-start:var(--space-tight)}
.fr-flag{display:inline-block;white-space:nowrap;padding:0 var(--space-snug);border:1px solid var(--ink-mute);border-radius:var(--radius-pill);font-size:var(--type-label-size);line-height:1.6;color:var(--ink)}
.fr-flags{display:flex;flex-wrap:wrap;gap:var(--space-tight)}
.fr-friction{font-size:var(--type-lead-size);line-height:1.35}
.fr-followup{display:grid;gap:var(--space-tight);padding:var(--space-snug) var(--space-base);border:1px dashed var(--line);border-radius:var(--radius-mark)}
.fr-legacy-row{display:grid;grid-template-columns:1fr auto;gap:var(--space-tight) var(--space-base);align-items:start;padding-block:var(--space-snug);border-block-end:1px solid var(--line)}
.fr-legacy-row>*{grid-column:1}
.fr-legacy-row .fr-button{grid-row:1 / span 3;grid-column:2}
.fr-legacy-text{color:var(--ink);overflow-wrap:anywhere}
.fr-foot{margin-block-start:var(--space-loose)}
.fr-foot a{color:var(--ink-mute)}
@media (max-width:30rem){.fr-scores{gap:var(--space-snug)}.fr-bar{grid-template-columns:7rem 1fr 1.5rem}.fr-row{padding:var(--space-base)}.fr-body{padding:0 var(--space-base) var(--space-base)}.fr-notes[data-mode="one"] .fr-body{padding-block-start:var(--space-base)}}
`
