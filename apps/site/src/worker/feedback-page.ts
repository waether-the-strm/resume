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
import {
  environmentFields,
  environmentGroups,
  environmentNote,
  type SessionEnvironment,
} from "./feedback-environment.ts"
import { exportJson, exportMarkdown } from "./feedback-export.ts"
import type { InviteView } from "./feedback.ts"
import type { Invite } from "./invites.ts"
import {
  freshLine,
  inviteCounts,
  inviteLine,
  statusLines,
  variantsLine,
} from "./feedback-status.ts"
import {
  FLAG_LABELS,
  INVITE_WORDS,
  STATUS_WORDS,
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
  /** The invitations, newest first. `null` when they could not be read; none given is none made. */
  invites?: InviteView[] | null | undefined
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
  const invites = options.invites === undefined ? [] : options.invites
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
${renderStatus(shown, persona === null ? report.silent : [], invites, config)}
${renderFilters(report, config, persona)}
${renderMatrix(shown, config)}
<section aria-labelledby="notes-h">
  <div class="fr-notes-head">
    <h2 id="notes-h" class="fr-h2">${heading} <span class="fr-count">${shown.length}</span><span class="fr-new-count" id="fr-notes-new" hidden></span></h2>
    ${shown.length > 1 ? MODE_TOGGLE : ""}
  </div>
  ${shown.length === 0 ? `<p class="fr-empty">${report.notes.length === 0 ? "No notes yet." : "No notes from this persona."}</p>` : `<div class="fr-notes" id="notes" data-mode="list">\n${shown.map((note, index) => renderNote(note, noteId(shown, index), config)).join("\n")}\n</div>${shown.length > 1 ? PAGER(shown.length) : ""}`}
</section>
${renderInvites(report, config, invites, persona)}
${renderSilent(report.silent)}
${renderLegacy(report.legacy)}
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

/** The status block: one line for each question, each with its link when it has a target. */
function renderStatus(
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

/** A time as ISO for a `data-at`, or none when it cannot be read. */
function isoAt(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) || date.getTime() === 0 ? "" : date.toISOString()
}

/** JSON for a script tag: `<` is escaped so a tester's text cannot close the tag. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c")
}

/** A time from the invitations table is UTC without a zone ("2026-12-16 09:00:00"); name the zone. */
function storedTime(value: string): string {
  return /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value) ? `${value.replace(" ", "T")}Z` : value
}

/** The address a tester opens, relative so it is right on any origin. */
export function inviteHref(invite: Pick<Invite, "key" | "name" | "variant">): string {
  const params = new URLSearchParams()
  params.set("tester", invite.name)
  params.set("k", invite.key)
  if (invite.variant) params.set("copy", invite.variant)
  return `/t/?${params.toString()}`
}

const OPEN: ReadonlySet<string> = new Set(["created", "opened"])

function renderInviteRow(invite: InviteView, noteHref: string | null): string {
  const w = INVITE_WORDS
  const revoked = invite.status === "revoked"
  const href = inviteHref(invite)
  const dates = [
    `<span data-slot="created">${w.created} ${esc(formatDate(storedTime(invite.createdAt)))}</span>`,
    invite.firstSeenAt === null
      ? ""
      : `<span>${w.firstOpened} ${esc(formatDate(storedTime(invite.firstSeenAt)))}</span>`,
    invite.lastSeenAt === null
      ? ""
      : `<span>${w.lastOpened} ${esc(formatDate(storedTime(invite.lastSeenAt)))}</span>`,
    invite.feedbackAt === null
      ? ""
      : `<span>${w.feedback} ${esc(formatDate(invite.feedbackAt))}</span>`,
  ]
    .filter((part) => part !== "")
    .join("")
  const tools = revoked
    ? ""
    : `
  <div class="fr-inv-tools"><div class="fr-inv-tools-in">
    <p class="fr-inv-link"><a class="fr-inv-href" data-slot="link" href="${esc(href)}">${esc(href)}</a></p>
    <div class="fr-inv-actions">
      <button type="button" class="fr-button" data-copy aria-label="${w.copyLink} for ${esc(invite.name)}">${w.copyLink}</button>
      <button type="button" class="fr-button fr-quiet" data-revoke data-label="${esc(invite.name)}" aria-label="${w.revoke} the link for ${esc(invite.name)}">${w.revoke}</button>
    </div>
  </div></div>`
  const opened = invite.firstSeenAt === null ? "" : isoAt(storedTime(invite.firstSeenAt))
  return `<li class="fr-inv-row" tabindex="-1"${opened ? ` data-at="${opened}"` : ""} data-key="${esc(invite.key)}" data-status="${invite.status}" data-variant="${esc(invite.variant)}">
  <div class="fr-inv-top"><span class="fr-name" data-slot="name">${esc(invite.name)}</span><span class="fr-tag" data-slot="variant">Variant ${esc(variantName(invite.variant))}</span><span class="fr-inv-state" data-slot="status">${w.status[invite.status]}</span></div>
  <p class="fr-meta fr-inv-dates">${dates}</p>
  ${invite.note ? `<p class="fr-inv-note" data-slot="note">${esc(invite.note)}</p>` : ""}
  ${noteHref ? `<p class="fr-meta"><a class="fr-inv-notelink" href="${esc(noteHref)}">${w.seeNote}</a></p>` : ""}${tools}
</li>`
}

/**
 * The Invitations view (#291): who has a link, who opened it, who answered. The list and each
 * link are plain HTML; the script adds creating, copying and revoking. The split between
 * variants is counted here: rated notes plus open invitations, the rule the API uses to
 * choose a variant.
 */
function renderInvites(
  report: FeedbackReport,
  config: FeedbackConfig,
  invites: InviteView[] | null,
  persona: string | null
): string {
  const w = INVITE_WORDS
  if (invites === null) {
    return `<section class="fr-fold fr-gen fr-inv" id="fr-invites" aria-labelledby="inv-h">
  <h2 id="inv-h" class="fr-h2">${w.heading}</h2>
  <p class="fr-empty" id="fr-inv-unreadable">${w.unreadable}</p>
</section>`
  }
  const order = [...config.variants.ids]
  const rated: Record<string, number> = {}
  const waiting: Record<string, number> = {}
  for (const id of order) {
    rated[id] = 0
    waiting[id] = 0
  }
  for (const note of report.notes) rated[note.variantRated] = (rated[note.variantRated] ?? 0) + 1
  for (const invite of invites) {
    if (OPEN.has(invite.status)) waiting[invite.variant] = (waiting[invite.variant] ?? 0) + 1
  }
  const total = Object.fromEntries(order.map((id) => [id, (rated[id] ?? 0) + (waiting[id] ?? 0)]))
  const next = nextVariant(total, order)
  const names = Object.fromEntries(order.map((id) => [id, variantName(id)]))

  // The newest note under each key. The link is a hash on this page, or `?note=` under a filter.
  const noteHrefs = new Map<string, string>()
  report.notes.forEach((note, index) => {
    if (!note.inviteKey || noteHrefs.has(note.inviteKey)) return
    noteHrefs.set(
      note.inviteKey,
      persona === null
        ? `#${noteId(report.notes, index)}`
        : `?note=${encodeURIComponent(note.submissionId)}`
    )
  })

  const counts = order
    .map(
      (id) =>
        `<li data-variant="${esc(id)}" data-rated="${rated[id]}" data-open="${waiting[id]}"><span class="fr-gen-name">${esc(names[id])}</span> <b class="fr-gen-n">${rated[id]}</b><span class="fr-gen-wait fr-meta">${waiting[id] ? ` + ${waiting[id]} ${w.open}` : ""}</span></li>`
    )
    .join("")
  const options = order
    .filter((id) => id !== "") // "" is "auto" in the API; the default copy only comes from auto
    .map((id) => `<option value="${esc(id)}">${esc(names[id])}</option>`)
    .join("")
  const count = (match: (status: string) => boolean): number =>
    invites.filter((invite) => match(invite.status)).length
  const filters: [string, string, number][] = [
    ["all", w.filters.all, invites.length],
    ["pending", w.filters.pending, count((s) => OPEN.has(s))],
    ["feedback", w.filters.feedback, count((s) => s === "feedback")],
    ["revoked", w.filters.revoked, count((s) => s === "revoked")],
  ]
  const segs = filters
    .map(
      ([id, label, n]) =>
        `<button type="button" class="fr-seg" data-filter="${id}" aria-pressed="${id === "all"}">${label} <span class="fr-count">${n}</span></button>`
    )
    .join("")
  const rows = invites
    .map((invite) => renderInviteRow(invite, noteHrefs.get(invite.key) ?? null))
    .join("\n")
  const blank: InviteView = {
    key: "",
    name: "",
    variant: "",
    note: "x",
    createdAt: "",
    firstSeenAt: null,
    lastSeenAt: null,
    revokedAt: null,
    status: "created",
    feedbackAt: null,
  }
  const data = { order, names, words: w }
  const answer = inviteLine(inviteCounts(invites), w.summary)
  return `<section class="fr-fold fr-gen fr-inv" id="fr-invites" aria-labelledby="inv-h">
<details class="ui-expand" data-fold="invites">
  <summary class="ui-expand__trigger"><h2 id="inv-h" class="fr-h2">${w.heading}</h2><span class="fr-answer" id="fr-inv-answer">${esc(answer)}</span></summary>
  <div class="ui-expand__panel"><div class="ui-expand__content"><div class="fr-fold-body">
  <form class="fr-inv-form" id="fr-inv-form" novalidate>
    <div class="fr-inv-field">
      <label class="fr-gen-label" for="fr-inv-name">${w.nameLabel}</label>
      <input class="fr-input" id="fr-inv-name" name="name" type="text" maxlength="80" autocomplete="off" aria-describedby="fr-inv-err-name">
      <p class="fr-meta fr-inv-err" id="fr-inv-err-name" role="alert" hidden></p>
    </div>
    <div class="fr-inv-field">
      <label class="fr-gen-label" for="fr-inv-note">${w.noteLabel}</label>
      <input class="fr-input" id="fr-inv-note" name="note" type="text" maxlength="200" autocomplete="off" aria-describedby="fr-inv-hint-note fr-inv-err-note">
      <p class="fr-meta" id="fr-inv-hint-note">${w.noteHint}</p>
      <p class="fr-meta fr-inv-err" id="fr-inv-err-note" role="alert" hidden></p>
    </div>
    <div class="fr-inv-field">
      <label class="fr-gen-label" for="fr-inv-variant">${w.variantLabel}</label>
      <select class="fr-input" id="fr-inv-variant" name="variant" aria-describedby="fr-inv-err-variant">
        <option value="">${w.autoPrefix}${esc(names[next])}</option>${options}
      </select>
      <p class="fr-meta fr-inv-err" id="fr-inv-err-variant" role="alert" hidden></p>
    </div>
    <div class="fr-inv-field"><button class="fr-button" type="submit">${w.create}</button></div>
  </form>
  <div class="fr-inv-out" id="fr-inv-out" inert><div class="fr-inv-out-in">
    <label class="fr-gen-label" for="fr-inv-link" id="fr-inv-who"></label>
    <div class="fr-gen-row">
      <input class="fr-input" id="fr-inv-link" type="text" readonly>
      <button class="fr-button" type="button" id="fr-inv-copy">${w.copy}</button>
    </div>
  </div></div>
  <p class="fr-meta" id="fr-inv-status" role="status"></p>
  <p class="fr-meta" id="fr-inv-next">${w.next}: <strong>${esc(names[next])}</strong></p>
  <ul class="fr-gen-counts" id="fr-inv-counts" aria-label="${w.split}">${counts}</ul>
  <div class="fr-mode fr-inv-filter" id="fr-inv-filter" role="group" aria-label="Show invitations"${invites.length === 0 ? " hidden" : ""}>${segs}</div>
  <p class="fr-empty" id="fr-inv-empty"${invites.length === 0 ? "" : " hidden"}>${w.empty}</p>
  <p class="fr-empty" id="fr-inv-none" hidden>${w.none}</p>
  <ul class="fr-inv-list" id="fr-inv-list">
${rows}
  </ul>
  <template id="fr-inv-tpl">${renderInviteRow(blank, null)}</template>
  <script type="application/json" id="fr-inv-data">${jsonForScript(data)}</script>
  </div></div></div>
</details>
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
  return `<section class="fr-fold fr-matrix" id="variants" aria-labelledby="matrix-h">
<details class="ui-expand" data-fold="variants">
  <summary class="ui-expand__trigger"><h2 id="matrix-h" class="fr-h2">Variants <span class="fr-count">${notes.length}</span></h2><span class="fr-answer">${esc(variantsLine(notes, config))}</span></summary>
  <div class="ui-expand__panel"><div class="ui-expand__content"><div class="fr-fold-body">
  <p class="fr-meta fr-matrix-note">Each tester rated one variant. Counts per score; an average appears from 5 notes. Favourite votes count any variant a tester named, rated or not${onlyOne > 0 ? `; ${onlyOne} ${onlyOne === 1 ? "tester" : "testers"} saw only one` : ""}.</p>
  <div class="fr-variants">
${cards}
  </div>
  </div></div></div>
</details>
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
      return `<div><span class="fr-dist-n">${count}</span><span class="fr-dist-track" aria-hidden="true"><span class="fr-dist-fill" style="height:${height}%"></span></span><span class="fr-dist-v">${scale.min + i}</span></div>`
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
    <div class="fr-dist" role="img" aria-label="${esc(label)}, notes per score. ${esc(spoken)}">${bars}</div>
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
  return `<article class="fr-card ui-expand" id="${esc(id)}" data-at="${esc(isoAt(note.receivedAt))}" data-session="${esc(note.sessionId)}" data-persona="${esc(note.persona)}" data-variant="${esc(note.variantRated)}">
  <button type="button" class="fr-row ui-expand__trigger" aria-controls="${esc(id)}-body">
    <span class="fr-row-top"><span class="fr-name">${esc(name)}</span><span class="fr-meta">${when}</span></span>
    <span class="fr-row-meta">
      <span class="fr-mini" role="img" aria-label="${esc(label)}"><b>${clarity}</b><b>${level}</b><b>${conviction}</b></span>
      <span class="fr-tag">Variant ${esc(variantName(note.variantRated))}</span>
      <span class="fr-tag">${persona}</span>
      ${flagTags(note)}
    </span>
    <span class="fr-snippet${snippet ? "" : " fr-empty"}">${snippet ? esc(snippet) : "No friction written"}</span>
    ${envLine(c.environment)}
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
        ${envFields(c.environment)}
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

/** The environment in one line under the note's row: place, device, screen, where. */
function envLine(env: SessionEnvironment): string {
  const groups = environmentGroups(env)
  if (groups.length > 0) {
    return `<span class="fr-env" data-env>${groups.map((g) => esc(g)).join('<span class="fr-env-sep" aria-hidden="true">·</span>')}</span>`
  }
  const note = environmentNote(env)
  return note ? `<span class="fr-env fr-env-none">${esc(note)}</span>` : ""
}

/** The full fields in the context list. The Device row above stays: it is the viewport. */
function envFields(env: SessionEnvironment): string {
  return environmentFields(env)
    .map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`)
    .join("")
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
      return `<li class="fr-silent-row"${isoAt(s.startedAt) ? ` data-at="${isoAt(s.startedAt)}"` : ""} data-session="${esc(s.sessionId)}">
    <span class="fr-silent-main"><span class="fr-silent-name">${esc(label)}</span> <span class="fr-meta">${esc(formatDate(s.startedAt))}</span></span>
    <span class="fr-meta">${esc(furthestText(s.furthest))}${s.device ? `, ${s.device}` : ""}</span>
    ${envLine(s.environment)}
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
// The sentences the server also writes, from the same source and the same words.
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
})

// The invitations. The list and the links are already in the page; this creates, copies and
// revokes without leaving it. The rotation is the package's nextVariant, carried as source.
{
  const form = document.getElementById("fr-inv-form")
  const dataNode = document.getElementById("fr-inv-data")
  if (form && dataNode) {
    const nextVariant = (${nextVariant.toString()})
    const data = JSON.parse(dataNode.textContent)
    const W = data.words
    const list = document.getElementById("fr-inv-list")
    const tpl = document.getElementById("fr-inv-tpl")
    const status = document.getElementById("fr-inv-status")
    const out = document.getElementById("fr-inv-out")
    const linkField = document.getElementById("fr-inv-link")
    const who = document.getElementById("fr-inv-who")
    const nameField = document.getElementById("fr-inv-name")
    const noteField = document.getElementById("fr-inv-note")
    const variantField = document.getElementById("fr-inv-variant")
    const submit = form.querySelector('button[type="submit"]')
    const filterBar = document.getElementById("fr-inv-filter")
    const empty = document.getElementById("fr-inv-empty")
    const none = document.getElementById("fr-inv-none")
    const nextNode = document.getElementById("fr-inv-next")
    const countNodes = [...document.querySelectorAll("#fr-inv-counts li")]
    const fields = { name: nameField, note: noteField, variant: variantField }
    let filter = "all"
    let copiedTimer = 0

    const stamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
    const when = (iso) => {
      const date = new Date(iso.length === 19 && iso[10] === " " ? iso.replace(" ", "T") + "Z" : iso)
      return Number.isNaN(date.getTime()) ? W.unknownTime : stamp.format(date)
    }
    const cssMs = (name) => {
      const time = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
      const amount = parseFloat(time)
      if (!amount) return 0
      return time.endsWith("ms") ? amount : amount * 1000
    }
    const href = (invite) => {
      const params = new URLSearchParams()
      params.set("tester", invite.name)
      params.set("k", invite.key)
      if (invite.variant) params.set("copy", invite.variant)
      return "/t/?" + params.toString()
    }
    const say = (message) => { status.textContent = message }

    // The split: rated notes (fixed in the page) plus open invitations (moves with this view).
    const split = {}
    for (const li of countNodes) split[li.dataset.variant] = { rated: Number(li.dataset.rated), open: Number(li.dataset.open) }
    function paintSplit() {
      const total = {}
      for (const li of countNodes) {
        const own = split[li.dataset.variant]
        total[li.dataset.variant] = own.rated + own.open
        li.querySelector(".fr-gen-wait").textContent = own.open ? " + " + own.open + " " + W.open : ""
      }
      const name = data.names[nextVariant(total, data.order)]
      nextNode.querySelector("strong").textContent = name
      variantField.options[0].textContent = W.autoPrefix + name
    }
    const bump = (variant, step) => {
      if (split[variant]) split[variant].open = Math.max(0, split[variant].open + step)
      paintSplit()
    }

    const rows = () => [...list.querySelectorAll(".fr-inv-row")]
    const matches = (row) => {
      const state = row.dataset.status
      if (filter === "pending") return state === "created" || state === "opened"
      return filter === "all" || state === filter
    }
    function applyFilter() {
      const all = rows()
      let shown = 0
      for (const row of all) {
        const on = matches(row)
        row.classList.toggle("is-off", !on)
        row.inert = !on
        if (on) shown += 1
      }
      const counts = { all: all.length, pending: 0, feedback: 0, revoked: 0 }
      for (const row of all) {
        const state = row.dataset.status
        if (state === "created" || state === "opened") counts.pending += 1
        else counts[state] += 1
      }
      for (const seg of filterBar.querySelectorAll(".fr-seg")) {
        seg.setAttribute("aria-pressed", String(seg.dataset.filter === filter))
        seg.querySelector(".fr-count").textContent = String(counts[seg.dataset.filter])
      }
      const line = inviteLine({ created: all.filter((r) => r.dataset.status === "created").length, opened: all.filter((r) => r.dataset.status === "opened").length, feedback: counts.feedback, revoked: counts.revoked }, W.summary)
      for (const id of ["fr-inv-answer", "fr-status-invitations"]) {
        const node = id === "fr-inv-answer" ? document.getElementById(id) : document.querySelector("#fr-status-invitations .fr-status-text")
        if (node) node.textContent = line
      }
      filterBar.hidden = all.length === 0
      empty.hidden = all.length !== 0
      none.hidden = all.length === 0 || shown !== 0
    }
    filterBar.addEventListener("click", (event) => {
      const seg = event.target instanceof Element ? event.target.closest(".fr-seg") : null
      if (!seg) return
      filter = seg.dataset.filter
      applyFilter()
    })

    function addRow(invite) {
      const row = tpl.content.firstElementChild.cloneNode(true)
      row.dataset.key = invite.key
      row.dataset.variant = invite.variant
      row.querySelector('[data-slot="name"]').textContent = invite.name
      row.querySelector('[data-slot="variant"]').textContent = "Variant " + (data.names[invite.variant] || invite.variant)
      row.querySelector('[data-slot="created"]').textContent = W.created + " " + when(invite.createdAt)
      const note = row.querySelector('[data-slot="note"]')
      if (invite.note) note.textContent = invite.note
      else note.remove()
      const link = row.querySelector('[data-slot="link"]')
      link.href = href(invite)
      link.textContent = href(invite)
      row.querySelector("[data-copy]").setAttribute("aria-label", W.copyLink + " for " + invite.name)
      const revoke = row.querySelector("[data-revoke]")
      revoke.dataset.label = invite.name
      revoke.setAttribute("aria-label", W.revoke + " the link for " + invite.name)
      list.prepend(row)
    }

    async function copy(field, done) {
      field.select()
      let ok = false
      try { await navigator.clipboard.writeText(field.value); ok = true } catch {}
      if (!ok) { try { ok = document.execCommand("copy") } catch {} }
      done(ok)
    }
    document.getElementById("fr-inv-copy").addEventListener("click", () => {
      copy(linkField, (ok) => say(ok ? W.copied : W.copyFailed))
    })

    function showLink(invite) {
      linkField.value = location.origin + href(invite)
      who.textContent = W.linkFor.replace("{name}", invite.name)
      out.inert = false
      out.classList.add("is-on")
      linkField.focus()
      linkField.select()
    }

    function clearErrors() {
      say("")
      for (const key of Object.keys(fields)) {
        const message = document.getElementById("fr-inv-err-" + key)
        message.hidden = true
        message.textContent = ""
        fields[key].removeAttribute("aria-invalid")
      }
    }
    function showError(key, message) {
      const field = fields[key]
      if (!field) { say(message); return }
      const node = document.getElementById("fr-inv-err-" + key)
      node.textContent = message
      node.hidden = false
      field.setAttribute("aria-invalid", "true")
      field.focus()
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault()
      clearErrors()
      const body = { name: nameField.value, note: noteField.value }
      if (variantField.value) body.variant = variantField.value
      submit.disabled = true
      try {
        let response
        try {
          response = await fetch("/api/invites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
        } catch { say(W.errors.failed); return }
        if (response.status === 201) {
          const { invite } = await response.json()
          filter = "all"
          addRow(invite)
          bump(invite.variant, 1)
          applyFilter()
          showLink(invite)
          nameField.value = ""
          noteField.value = ""
          variantField.value = ""
        } else if (response.status === 400) {
          let code = "invalid"
          try { code = (await response.json()).error || "invalid" } catch {}
          showError(code, W.errors[code] || W.errors.invalid)
        } else say(W.errors.failed)
      } finally { submit.disabled = false }
    })

    function markRevoked(row) {
      const state = row.dataset.status
      if (state === "created" || state === "opened") bump(row.dataset.variant, -1)
      row.dataset.status = "revoked"
      row.querySelector('[data-slot="status"]').textContent = W.status.revoked
      const tools = row.querySelector(".fr-inv-tools")
      if (tools) {
        tools.inert = true
        setTimeout(() => tools.remove(), cssMs("--expand-close") + 40)
      }
      applyFilter()
      row.focus({ preventScroll: true })
    }
    list.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null
      const row = target ? target.closest(".fr-inv-row") : null
      if (!row) return
      const copyButton = target.closest("[data-copy]")
      if (copyButton) {
        const field = document.createElement("input")
        field.value = row.querySelector('[data-slot="link"]').href
        copy(field, (ok) => {
          if (!ok) { say(W.copyFailed); return }
          clearTimeout(copiedTimer)
          copyButton.textContent = W.copied
          copiedTimer = setTimeout(() => { copyButton.textContent = W.copyLink }, 1600)
        })
        return
      }
      const revokeButton = target.closest("[data-revoke]")
      if (!revokeButton) return
      const name = revokeButton.dataset.label
      confirmAction({
        title: W.revokeTitle,
        text: W.revokeText.replace("{name}", name),
        ok: W.revokeOk,
        run: async () => {
          revokeButton.disabled = true
          let ok = false
          try { ok = (await fetch("/api/invites/" + encodeURIComponent(row.dataset.key), { method: "DELETE" })).ok } catch {}
          if (ok) markRevoked(row)
          else { revokeButton.disabled = false; say(W.revokeFailed) }
        },
      })
    })
    paintSplit()
    applyFilter()
    // Rows that arrive after this fade in; the ones the page was sent with do not.
    requestAnimationFrame(() => list.classList.add("is-live"))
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

// The folded sections: a native details each, so a click opens one without this script. The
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
}

// New since the last visit. The time lives in this browser only; nothing is recorded.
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
}

const notes = document.getElementById("notes")
if (notes) {
  const cards = [...notes.querySelectorAll(".fr-card")]
  const pager = document.getElementById("pager")
  const pos = document.getElementById("pos")
  const segs = [...document.querySelectorAll(".fr-notes-head .fr-seg")]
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
.fr-env{display:block;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-env-sep{margin-inline:var(--space-snug)}
.fr-env-none{font-style:italic}
.fr-silent-row .fr-env{grid-column:1}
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
.fr-pager{position:sticky;z-index:2;inset-block-end:var(--space-base);display:flex;gap:var(--space-snug);align-items:center;justify-content:space-between;padding:var(--space-tight);background:var(--paper-raised);border-radius:var(--radius-pill);box-shadow:var(--shadow-raised);opacity:0;transition-behavior:allow-discrete;transition-property:opacity,display;transition-duration:var(--overlay-exit);transition-timing-function:var(--ease-out)}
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
.fr-silent-row .fr-button{grid-row:1 / span 3;grid-column:2}
.fr-dialog{border:0;border-radius:var(--radius-panel);background:var(--paper-raised);color:var(--ink);padding:var(--space-loose);max-inline-size:min(26rem,calc(100vw - 2 * var(--space-base)));box-shadow:var(--shadow-raised)}
.fr-dialog::backdrop{background:var(--veil)}
.fr-actions{display:flex;flex-wrap:wrap;gap:var(--space-snug);justify-content:flex-end;margin-block-start:var(--space-loose)}
.fr-export{display:flex;flex-wrap:wrap;gap:var(--space-snug)}
.fr-label{font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-input{font:inherit;font-variation-settings:inherit;flex:1 1 12rem;min-inline-size:0;min-block-size:2.75rem;padding-inline:var(--space-base);border:1px solid var(--line);border-radius:var(--radius-pill);background:var(--paper);color:var(--ink)}
.fr-inv-form{display:grid;gap:var(--space-snug)}
.fr-inv-field:last-child::before{content:"";display:none}
.fr-inv-field{display:grid;gap:var(--space-hair);justify-items:start}
.fr-inv-field .fr-input{inline-size:100%;flex:none}
.fr-inv-field .fr-button{inline-size:auto}
.fr-inv-err{color:var(--ink)}
.fr-inv [aria-invalid="true"]{border-color:var(--ink);border-width:2px}
.fr-inv-out{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows var(--expand-open) var(--ease-out),opacity var(--expand-open) var(--ease-out)}
.fr-inv-out.is-on{grid-template-rows:1fr;opacity:1}
.fr-inv-out-in{min-block-size:0;overflow:hidden;display:grid;gap:var(--space-tight);padding:var(--space-hair)}
.fr-inv [hidden]{display:none}
.fr-inv-filter{justify-self:start;max-inline-size:100%}
html:not(.js) .fr-inv-filter,html:not(.js) .fr-inv-form,html:not(.js) .fr-inv-out{display:none}
.fr-inv-list{display:grid;gap:var(--space-snug)}
.fr-inv-row{display:grid;gap:var(--space-tight);padding:var(--space-snug) var(--space-base);background:var(--paper);border-radius:var(--radius-mark);outline-offset:2px;transition-behavior:allow-discrete;transition-property:opacity,translate,display;transition-duration:var(--overlay-exit);transition-timing-function:var(--ease-out)}
.fr-inv-row.is-off{display:none;opacity:0;translate:0 calc(var(--overlay-from-travel) * -1)}
.fr-inv-row:not(.is-off){transition-duration:var(--overlay-enter)}
@starting-style{.fr-inv-list.is-live .fr-inv-row:not(.is-off){opacity:0;translate:0 calc(var(--overlay-from-travel) * -1)}}
.fr-inv-top{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-snug);align-items:baseline}
.fr-inv-state{margin-inline-start:auto;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);font-variation-settings:"MONO" var(--voice-mono),"wght" 500}
.fr-inv-row[data-status="revoked"] .fr-name{color:var(--ink-mute);text-decoration:line-through}
.fr-inv-row[data-status="revoked"] .fr-inv-state{color:var(--ink-mute)}
.fr-inv-dates{display:flex;flex-wrap:wrap;gap:0 var(--space-base)}
.fr-inv-note{overflow-wrap:anywhere;white-space:pre-wrap}
.fr-inv-notelink,.fr-inv-href{color:var(--ink);overflow-wrap:anywhere}
.fr-inv-href{word-break:break-all}
.fr-seg[aria-pressed="true"] .fr-count{color:inherit}
.fr-inv-href{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking)}
.fr-inv-tools{display:grid;grid-template-rows:1fr;transition:grid-template-rows var(--expand-close) var(--ease-out),opacity var(--expand-close) var(--ease-out)}
.fr-inv-row[data-status="revoked"] .fr-inv-tools{grid-template-rows:0fr;opacity:0}
.fr-inv-tools-in{min-block-size:0;overflow:hidden;display:grid;gap:var(--space-tight);padding:var(--space-hair)}
.fr-inv-actions{display:flex;flex-wrap:wrap;gap:var(--space-snug)}
.fr-gen-label{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-gen-row{display:flex;flex-wrap:wrap;gap:var(--space-snug)}
.fr-gen-counts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base)}
.fr-gen-counts li{white-space:nowrap}
.fr-gen-n{font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-gen-wait{margin-inline-start:var(--space-hair)}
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
.fr-dist>div{display:grid;justify-items:center;gap:var(--space-hair);font-size:var(--type-label-size);line-height:var(--type-label-leading)}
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
.fr-sr{position:absolute;inline-size:1px;block-size:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
/* The status block: a label and a plain fact on each line, hairlines between. */
.fr-status{margin-block-end:var(--space-block)}
.fr-status-list{display:grid;border-block-start:1px solid var(--line)}
.fr-status-row{display:grid;grid-template-columns:8rem minmax(0,1fr);column-gap:var(--space-base);align-items:center;border-block-end:1px solid var(--line)}
.fr-status-row[hidden]{display:none}
.fr-status-label{display:flex;align-items:center;min-block-size:2.75rem;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-status-link{display:inline-flex;align-items:center;min-block-size:2.75rem;color:var(--ink);text-underline-offset:.2em}
.fr-status-text{padding-block:var(--space-tight);overflow-wrap:anywhere}
/* One section is a hairline, a heading, its one-line answer and a chevron; the content folds under it. */
.fr-fold,.fr-silent{border-block-start:1px solid var(--line);margin-block-start:var(--space-block)}
.fr-fold>details>summary.ui-expand__trigger,.fr-silent>details>summary.ui-expand__trigger{display:grid;grid-template-columns:auto minmax(0,1fr) auto;column-gap:var(--space-base);align-items:center;inline-size:100%;min-block-size:3.5rem;padding-block:var(--space-snug);box-sizing:border-box}
.fr-fold>details>summary.ui-expand__trigger::before,.fr-silent>details>summary.ui-expand__trigger::before{grid-column:3;grid-row:1}
.fr-fold summary .fr-h2{grid-column:1;margin:0}
.fr-answer{grid-column:2;color:var(--ink-mute);overflow-wrap:anywhere}
.fr-fold-body{display:grid;gap:var(--space-snug);padding-block-end:var(--space-base)}
.fr-fold-body>.fr-variants{margin-block-start:var(--space-snug)}
.fr-silent>details>summary.ui-expand__trigger{color:var(--ink-mute)}
.fr-silent>details>summary.ui-expand__trigger:is(#legacy-h,#silent-h){display:grid;grid-template-columns:minmax(0,1fr) auto}
.fr-silent>details>summary.ui-expand__trigger::before{grid-column:2}
.fr-notes-head{margin-block-start:var(--space-block)}
.fr-new{display:inline-block;inline-size:.5rem;block-size:.5rem;margin-inline:var(--space-snug) 0;border-radius:50%;background:var(--accent);vertical-align:middle;flex:none}
.fr-new-count{color:var(--accent-text);font-variation-settings:"MONO" var(--voice-mono),"wght" 500;font-size:var(--type-label-size)}
.fr-new-count[hidden]{display:none}
@media (min-width:48rem){.fr-inv-form{grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) minmax(0,1fr) auto;align-items:start;gap:var(--space-base)}.fr-inv-field:last-child::before{display:block;block-size:var(--type-label-leading);margin-block-end:var(--space-hair)}}
@media (max-width:47.99rem){.fr-fold>details>summary.ui-expand__trigger{grid-template-columns:minmax(0,1fr) auto;row-gap:0}.fr-fold summary .fr-h2{grid-column:1;grid-row:1}.fr-answer{grid-column:1 / span 2;grid-row:2;padding-block-end:var(--space-tight)}.fr-fold>details>summary.ui-expand__trigger::before{grid-column:2;grid-row:1}}
@media (max-width:30rem){.fr-status-row{grid-template-columns:minmax(0,1fr)}.fr-status-label,.fr-status-link{min-block-size:2.75rem}.fr-status-text{padding-block-start:0;padding-block-end:var(--space-snug)}}
.fr-foot a{color:var(--ink-mute)}
@media (max-width:30rem){.fr-inv-filter{display:flex;flex-wrap:wrap;border-radius:var(--radius-panel)}.fr-inv-filter .fr-seg{flex:1 1 auto}.fr-scores{gap:var(--space-snug)}.fr-bar{grid-template-columns:7rem 1fr 1.5rem}.fr-row{padding:var(--space-base)}.fr-body{padding:0 var(--space-base) var(--space-base)}.fr-notes[data-mode="one"] .fr-body{padding-block-start:var(--space-base)}}
`
