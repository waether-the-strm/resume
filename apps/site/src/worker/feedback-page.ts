// The HTML of GET /_feedback-review (#174). One reader, Jan. Every tester string goes
// through `esc`; the styles read strm-ui tokens only (the built stylesheet is linked, and
// the few rules below use its roles), so light, dark and the phone follow the site.
//
// When the Worker does not find that stylesheet, the motion roles are undefined, so a
// fade does not run and the end state shows at once. A grid rule placed before the link
// still closes a row, and loses to the same selectors in strm-ui when the file is found.
// The closed state and `inert` are added by the script. Without JavaScript a note body
// stays open (`html:not(.js)`), which is how the page read before the disclosure.

import type { FeedbackConfig } from "@strm/feedback"
import { feedbackConfig } from "../testing/config.ts"
import type { FeedbackReport } from "./feedback-data.ts"
import { exportJson, exportMarkdown } from "./feedback-export.ts"
import { personaName } from "./feedback-labels.ts"
import type { InviteView } from "./feedback.ts"
import {
  invitesScript,
  invitesStyle,
  invitesStyleWide,
  renderInvites,
} from "./feedback-page/invites.ts"
import {
  MODE_TOGGLE,
  PAGER,
  notesScript,
  notesStyleCards,
  notesStyleDetail,
  notesStyleHead,
  notesStyleSpacing,
  renderNote,
} from "./feedback-page/notes.ts"
import {
  quietListsStyleLegacy,
  quietListsStyleSilent,
  renderLegacy,
  renderSilent,
} from "./feedback-page/quiet-lists.ts"
import { codesStyle } from "./feedback-page/codes.ts"
import {
  FALLBACK,
  esc,
  formatDate,
  noteId,
  renderFilters,
  sharedScriptFolds,
  sharedScriptHead,
  sharedScriptMotion,
  sharedScriptTheme,
  sharedStyleBase,
  sharedStyleButtons,
  sharedStyleFields,
  sharedStyleFolds,
  sharedStyleSegments,
  sharedStyleTail,
  sharedStyleUtility,
} from "./feedback-page/shared.ts"
import {
  renderStatus,
  statusScript,
  statusStyle,
  statusStyleNarrow,
  statusStyleNew,
} from "./feedback-page/status.ts"
import { renderMatrix, variantsScript, variantsStyle } from "./feedback-page/variants.ts"
import { boardScript, boardStyle, renderBoard } from "./feedback-page/board.ts"
import type { BoardEntry } from "./board.ts"

// What other files import from here. The code lives in ./feedback-page/, one file for each section.
export { esc, formatDate, formatDuration } from "./feedback-page/shared.ts"
export { inviteHref } from "./feedback-page/invites.ts"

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
  /** The game's board, every stage, hidden too. `null` when it could not be read. */
  board?: BoardEntry[] | null | undefined
}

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
  <div class="fr-head-tools">
    <button type="button" class="fr-theme" id="fr-theme" aria-label="Switch to the dark theme"><svg class="fr-sun" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="2.75"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/></svg><svg class="fr-moon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 9.5A5.5 5.5 0 0 1 6.5 2.5a5.5 5.5 0 1 0 7 7z"/></svg></button>
  <div class="fr-export" role="group" aria-label="Export the notes shown${persona === null ? "" : ` (${esc(personaName(config, persona))})`}">
    <a class="fr-button" id="export-json" href="${esc(dataUrl("application/json", exportJson(shown, exportOptions)))}" download="feedback-${esc(slug)}.json">Export JSON</a>
    <a class="fr-button" id="export-md" href="${esc(dataUrl("text/markdown", exportMarkdown(shown, exportOptions)))}" download="feedback-${esc(slug)}.md">Export Markdown</a>
  </div>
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
${options.board === undefined ? "" : renderBoard(options.board)}
${renderSilent(report.silent)}
${renderLegacy(report.legacy)}
<p class="fr-meta fr-foot"><a href="/api/feedback-list" download="feedback-raw-${esc(report.generatedAt.slice(0, 10))}.json">All stored data as raw JSON</a> · <a href="/_feedback-review/usage.json">Usage rows as JSON</a></p>
<p class="fr-meta fr-measure-off">Opening this page turns measuring off in this browser.</p>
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

// The sheet and the script are the sections' slices in the order the original single string had
// them, so the page is byte for byte what it was. Where one section's rules sit between another's,
// the section has more than one slice.
const STYLE = `
${[
  sharedStyleBase,
  codesStyle,
  notesStyleHead,
  sharedStyleSegments,
  notesStyleCards,
  sharedStyleButtons,
  quietListsStyleSilent,
  sharedStyleFields,
  invitesStyle,
  variantsStyle,
  notesStyleDetail,
  quietListsStyleLegacy,
  sharedStyleUtility,
  statusStyle,
  sharedStyleFolds,
  notesStyleSpacing,
  statusStyleNew,
  invitesStyleWide,
  statusStyleNarrow,
  sharedStyleTail,
  boardStyle,
].join("\n")}
`

// The script carries three functions as their source text (`inviteLine`, `freshLine`,
// `nextVariant`), so the page and the server write the same sentence from one source. The Worker's
// bundler keeps function names by wrapping a nested function in a helper, `__name(fn, "name")`,
// and that call travels inside the source text: without the first line below the page threw
// "__name is not defined" the first time such a function ran (a return visit), and every script
// after it, the notes' rows included, never started.
const SCRIPT = `
const __name = (fn) => fn
${[
  sharedScriptHead,
  invitesScript,
  sharedScriptMotion,
  sharedScriptFolds,
  sharedScriptTheme,
  statusScript,
  variantsScript,
  notesScript,
  boardScript,
].join("\n\n")}
`
