// The HTML of GET /_/feedback/ (#174). One reader, Jan. Every tester string goes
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
import { ROOMS } from "../lib/private-rooms.ts"
import { renderFrame, type Counts } from "./private-frame.ts"

// What other files import from here. The code lives in ./feedback-page/, one file for each section.
export { esc, formatDate, formatDuration } from "./feedback-page/shared.ts"
export { inviteHref } from "./feedback-page/invites.ts"

/** The three pages of the panel: the notes, and the two rooms that were once its sections. */
export type PanelRoom = "notes" | "invites" | "board"

const ROOM_ID: Record<PanelRoom, string> = {
  notes: "notes",
  invites: "invitations",
  board: "board",
}

export interface PageOptions {
  /** Which page: the notes (default), the invitations room or the board room. */
  room?: PanelRoom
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
  /** The rail's numbers. */
  counts?: Counts
  /** The request's address (the frame's breadcrumb and prefix); defaults to the room's own. */
  url?: URL
  signOut?: boolean
  prefix?: "" | "/_"
}

/** The head of a panel page: the line under the title, and (notes only) the exports. */
function renderHead(report: FeedbackReport, exportsHtml: string): string {
  const stamp = formatDate(report.generatedAt)
  return `<header class="fr-head">
  <p class="fr-meta">Read ${esc(stamp)} (Oslo) · ${report.summary.notes} ${report.summary.notes === 1 ? "note" : "notes"}, ${report.summary.sessions} ${report.summary.sessions === 1 ? "session" : "sessions"}</p>${exportsHtml}
</header>`
}

const CONFIRM_DIALOG = `<dialog class="fr-dialog ui-overlay" id="confirm" aria-labelledby="confirm-h">
  <form method="dialog">
    <h2 id="confirm-h" class="fr-h2">Delete this session?</h2>
    <p id="confirm-text" class="fr-meta"></p>
    <div class="fr-actions">
      <button class="fr-button" value="cancel">Keep it</button>
      <button class="fr-button fr-danger" value="delete">Delete session</button>
    </div>
  </form>
</dialog>`

/** Old links: the invitations and the board were sections of the notes page, with anchors. A
 *  script on the notes page sends such a hash to the room that has the section now. */
const HASH_SCRIPT = `{
  const toRoom = () => {
    const hash = location.hash
    const to = /^#(fr-invites|inv-h|fr-inv-)/.test(hash) ? "/_/feedback/invites/" : /^#(board-h|fr-board)/.test(hash) ? "/_/game/board/" : null
    if (to) location.replace(to + hash)
  }
  toRoom()
  window.addEventListener("hashchange", toRoom)
}`

export function renderPage(report: FeedbackReport, options: PageOptions = {}): string {
  const config = options.config ?? feedbackConfig
  const room = options.room ?? "notes"
  const roomModel = ROOMS.find((r) => r.id === ROOM_ID[room]) ?? null
  const invites = options.invites === undefined ? [] : options.invites
  const url = options.url ?? new URL(roomModel?.path ?? "/_/feedback/", "https://strm.dev")
  const common = {
    url,
    room: roomModel,
    title: roomModel?.title ?? "Notes",
    stylesheet: options.stylesheet ?? null,
    counts: options.counts ?? {},
    signOut: options.signOut ?? false,
    prefix: options.prefix ?? "",
    style: `${options.stylesheet ? "" : FALLBACK}\n${STYLE}`,
  }

  if (room === "invites") {
    return renderFrame({
      ...common,
      body: `<div class="fr">
${renderHead(report, "")}
${renderInvites(report, config, invites, options.persona ?? null, true)}
${CONFIRM_DIALOG}
</div>`,
      script: `${SCRIPT_HEAD}\n${invitesScript}\n\n${sharedScriptMotion}\n\n${sharedScriptFolds}`,
    })
  }
  if (room === "board") {
    return renderFrame({
      ...common,
      body: `<div class="fr">
${renderHead(report, "")}
${renderBoard(options.board === undefined ? null : options.board, true)}
${CONFIRM_DIALOG}
</div>`,
      script: `${SCRIPT_HEAD}\n${sharedScriptMotion}\n\n${sharedScriptFolds}\n\n${boardScript}`,
    })
  }

  const focused = report.notes.some((n) => n.submissionId === options.focus)
  const persona = focused ? null : (options.persona ?? null)
  const shown = persona === null ? report.notes : report.notes.filter((n) => n.persona === persona)
  const exportOptions = { generatedAt: report.generatedAt, persona, config }
  const slug = `${persona ?? "all"}-${report.generatedAt.slice(0, 10)}`
  const dataUrl = (type: string, text: string): string =>
    `data:${type};charset=utf-8,${encodeURIComponent(text)}`
  const heading =
    persona === null
      ? "Notes, newest first"
      : `Notes, persona: ${esc(personaName(config, persona))}`
  const exportsHtml = `
  <div class="fr-head-tools"><div class="fr-export" role="group" aria-label="Export the notes shown${persona === null ? "" : ` (${esc(personaName(config, persona))})`}">
    <a class="fr-button" id="export-json" href="${esc(dataUrl("application/json", exportJson(shown, exportOptions)))}" download="feedback-${esc(slug)}.json">Export JSON</a>
    <a class="fr-button" id="export-md" href="${esc(dataUrl("text/markdown", exportMarkdown(shown, exportOptions)))}" download="feedback-${esc(slug)}.md">Export Markdown</a>
  </div></div>`
  return renderFrame({
    ...common,
    body: `<div class="fr">
${renderHead(report, exportsHtml)}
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
${renderSilent(report.silent)}
${renderLegacy(report.legacy)}
<p class="fr-meta fr-foot"><a href="/_/api/feedback-list" download="feedback-raw-${esc(report.generatedAt.slice(0, 10))}.json">All stored data as raw JSON</a> · <a href="/_/api/usage.json">Usage rows as JSON</a></p>
<p class="fr-meta fr-measure-off">Opening this page turns measuring off in this browser.</p>
${CONFIRM_DIALOG}
</div>`,
    script: `${HASH_SCRIPT}\n${SCRIPT_NOTES}`,
  })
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
//
// The theme switch is the frame's now (the same `fr-theme` key), so the panel has none of its own.
const SCRIPT_HEAD = `const __name = (fn) => fn
${sharedScriptHead}`

const SCRIPT_NOTES = `${SCRIPT_HEAD}

${[sharedScriptMotion, sharedScriptFolds, statusScript, variantsScript, notesScript].join("\n\n")}
`
