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
import { INVITE_WORDS, personaName } from "./feedback-labels.ts"
import { readKey } from "../lib/invite-key.ts"
import type { InviteView } from "./feedback.ts"
import {
  INVITE_CREATE_SLOT,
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
  sharedScriptHead,
  sharedScriptMotion,
  sharedStyleBase,
  sharedStyleButtons,
  sharedStyleFields,
  sharedStyleFolds,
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
import type { BoardEntry, BoardTime, Stage } from "./board.ts"
import { ROOMS } from "../lib/private-rooms.ts"
import { renderFrame, type Fresh } from "./private-frame.ts"
import { freshOf } from "./private-fresh.ts"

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
  /** The stage of the request: the board's badge counts, and its room marks, only this stage's
   *  times (#508). None: every stage's (a test that renders a page by itself). */
  stage?: Stage | undefined
  /** This stage's newest visible times, read for the rail's badge (`BoardStore.recent`). None:
   *  taken from `board`. `null`: could not be read. */
  boardTimes?: BoardTime[] | null | undefined
  /** What the rail's badges count (#545). By default, read from this page's own data. */
  fresh?: Fresh
  /** The request's address (the frame's breadcrumb and prefix); defaults to the room's own. */
  url?: URL
  signOut?: boolean
  prefix?: "" | "/_"
}

/** The start of the line under a room's title (the frame draws it): when the data was read. */
function readAt(report: FeedbackReport): string {
  return `Read ${esc(formatDate(report.generatedAt))} (Oslo)`
}

const plural = (n: number, one: string, other: string): string => `${n} ${n === 1 ? one : other}`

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

/** The rail's badges from what this page has read: nothing is read twice (#545). A filtered view
 *  (a persona, one invitation, the revoked list) marks what it shows but does not count as having
 *  seen the room. */
function pageFresh(
  report: FeedbackReport,
  invites: InviteView[] | null,
  options: PageOptions,
  room: PanelRoom,
  url: URL
): Fresh {
  const view = url.searchParams.get("view")
  const whole =
    room === "notes"
      ? (options.persona ?? null) === null && !url.searchParams.get("invite")
      : room === "invites"
        ? view !== "revoked" && view !== "deleted"
        : true
  const board =
    options.boardTimes !== undefined
      ? options.boardTimes
      : options.board
        ? options.board.filter(
            (e) => !e.hidden && (options.stage === undefined || e.stage === options.stage)
          )
        : null
  return freshOf({ report, invites, board }, new Date(report.generatedAt), whole)
}

export function renderPage(report: FeedbackReport, options: PageOptions = {}): string {
  const config = options.config ?? feedbackConfig
  const room = options.room ?? "notes"
  const roomModel = ROOMS.find((r) => r.id === ROOM_ID[room]) ?? null
  const invites = options.invites === undefined ? [] : options.invites
  // A deleted invitation counts nowhere (ADR 0029); the Invitations room lists it on its own.
  const kept = invites?.filter((invite) => !invite.deletedAt) ?? null
  const url = options.url ?? new URL(roomModel?.path ?? "/_/feedback/", "https://strm.dev")
  const common = {
    url,
    room: roomModel,
    title: roomModel?.title ?? "Notes",
    stylesheet: options.stylesheet ?? null,
    fresh: options.fresh ?? pageFresh(report, kept, options, room, url),
    signOut: options.signOut ?? false,
    prefix: options.prefix ?? "",
    style: `${options.stylesheet ? "" : FALLBACK}\n${STYLE}`,
  }

  if (room === "invites") {
    const count =
      invites === null
        ? ""
        : ` · <span id="fr-inv-answer">${kept!.length}</span> <span id="fr-inv-answer-word">${kept!.length === 1 ? "invitation" : "invitations"}</span>`
    return renderFrame({
      ...common,
      meta: `${readAt(report)}${count}`,
      // The creation dialog's opener is the room's action; the script puts it here (none without JavaScript).
      tools: invites === null ? "" : INVITE_CREATE_SLOT,
      body: `<div class="fr">
${renderInvites(report, config, invites, url.searchParams)}
${CONFIRM_DIALOG}
</div>`,
      script: `${SCRIPT_HEAD}\n${invitesScript}\n\n${sharedScriptMotion}`,
    })
  }
  if (room === "board") {
    const board = options.board === undefined ? null : options.board
    const shown =
      board === null
        ? ""
        : ` · ${plural(board.filter((e) => !e.hidden).length, "time", "times")} shown`
    return renderFrame({
      ...common,
      meta: `${readAt(report)}${shown}`,
      body: `<div class="fr">
${renderBoard(board, options.stage)}
${CONFIRM_DIALOG}
</div>`,
      script: `${SCRIPT_HEAD}\n${sharedScriptMotion}\n\n${boardScript}`,
    })
  }

  // `?invite=<key>` (#532): the notes and the sessions without a note of one invitation.
  const invite = readKey(url.searchParams.get("invite"))
  const focused = report.notes.some((n) => n.submissionId === options.focus)
  const persona = invite || focused ? null : (options.persona ?? null)
  const shown = invite
    ? report.notes.filter((n) => n.inviteKey === invite)
    : persona === null
      ? report.notes
      : report.notes.filter((n) => n.persona === persona)
  const silent = invite ? report.silent.filter((s) => s.inviteKey === invite) : report.silent
  const invited = invites?.find((i) => i.key === invite)?.name ?? INVITE_WORDS.unknownInvitation
  const exportOptions = { generatedAt: report.generatedAt, persona, config }
  const slug = `${invite || (persona ?? "all")}-${report.generatedAt.slice(0, 10)}`
  const dataUrl = (type: string, text: string): string =>
    `data:${type};charset=utf-8,${encodeURIComponent(text)}`
  const count = (forms: { one: string; other: string }, n: number): string =>
    (n === 1 ? forms.one : forms.other).replace("{n}", String(n))
  const held = [
    shown.length ? count(INVITE_WORDS.withNotes, shown.length) : "",
    silent.length ? count(INVITE_WORDS.withoutNote, silent.length) : "",
  ].filter(Boolean)
  const inviteLine = `<p class="fr-invite-on">${esc(INVITE_WORDS.oneInvitation.replace("{name}", invited))}${held.length ? ` ${held.join(", ")}.` : ""} <a href="/_/feedback/">${INVITE_WORDS.clearInvite}</a></p>`
  const heading =
    persona === null
      ? "Notes, newest first"
      : `Notes, persona: ${esc(personaName(config, persona))}`
  const exportsHtml = `<div class="fr-export" role="group" aria-label="Export the notes shown${persona === null ? "" : ` (${esc(personaName(config, persona))})`}">
    <a class="fr-button" id="export-json" href="${esc(dataUrl("application/json", exportJson(shown, exportOptions)))}" download="feedback-${esc(slug)}.json">Export JSON</a>
    <a class="fr-button" id="export-md" href="${esc(dataUrl("text/markdown", exportMarkdown(shown, exportOptions)))}" download="feedback-${esc(slug)}.md">Export Markdown</a>
  </div>`
  return renderFrame({
    ...common,
    meta: `${readAt(report)} · ${plural(report.summary.notes, "note", "notes")}, ${plural(report.summary.sessions, "session", "sessions")}`,
    tools: exportsHtml,
    body: `<div class="fr">
${invite ? inviteLine : `${renderStatus(shown, persona === null ? report.silent : [], kept, config)}\n${renderFilters(report, config, persona)}\n${renderMatrix(shown, config)}`}
<section aria-labelledby="notes-h">
  <div class="fr-notes-head">
    <h2 id="notes-h" class="fr-h2">${heading} <span class="fr-count">${shown.length}</span><span class="fr-new-count" id="fr-notes-new" hidden></span></h2>
    ${shown.length > 1 ? MODE_TOGGLE : ""}
  </div>
  ${shown.length === 0 ? `<p class="fr-empty">${invite ? INVITE_WORDS.noNoteHere : report.notes.length === 0 ? "No notes yet." : "No notes from this persona."}</p>` : `<div class="fr-notes" id="notes" data-mode="list">\n${shown.map((note, index) => renderNote(note, noteId(shown, index), config)).join("\n")}\n</div>${shown.length > 1 ? PAGER(shown.length) : ""}`}
</section>
${renderSilent(silent, invite !== "")}
${invite ? "" : renderLegacy(report.legacy)}
<p class="fr-meta fr-foot"><a href="/_/api/feedback-list" download="feedback-raw-${esc(report.generatedAt.slice(0, 10))}.json">All stored data as raw JSON</a> · <a href="/_/api/usage.json">Usage rows as JSON</a></p>
<p class="fr-meta fr-measure-off">Opening this page turns measuring off in this browser.</p>
${CONFIRM_DIALOG}
</div>`,
    script: `${HASH_SCRIPT}\n${invite ? SCRIPT_ONE_INVITE : SCRIPT_NOTES}`,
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
.fr-invite-on{margin:0 0 var(--space-block)}
`

// The script carries three functions as their source text (`inviteLine`, `freshLine`,
// `nextVariant`), so the page and the server write the same sentence from one source. The Worker's
// bundler keeps function names by wrapping a nested function in a helper, `__name(fn, "name")`,
// and that call travels inside the source text: without the first line below the page threw
// "__name is not defined" the first time such a function ran (a return visit), and every script
// after it, the notes' rows included, never started.
//
// The theme switch is the frame's (one stored theme for the whole private part), so the panel has none of its own.
const SCRIPT_HEAD = `const __name = (fn) => fn
${sharedScriptHead}`

const SCRIPT_NOTES = `${SCRIPT_HEAD}

${[sharedScriptMotion, statusScript, variantsScript, notesScript].join("\n\n")}
`

/** The notes of one invitation: no status block, so the visit is not stored as "seen". */
const SCRIPT_ONE_INVITE = `${SCRIPT_HEAD}

${[sharedScriptMotion, notesScript].join("\n\n")}
`
