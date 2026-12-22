// The invitations: who has a link, who opened it, who answered. Two views in the address,
// Active and Revoked (with the list of deleted ones behind it), and a state filter inside Active; the views, the filter, the list and each
// link are plain HTML. The script creates, copies, revokes, restores and acts on many at once.

import { nextVariant, type FeedbackConfig } from "@strm/feedback"
import type { FeedbackReport } from "../feedback-data.ts"
import { INVITE_WORDS, variantName } from "../feedback-labels.ts"
import type { InviteView } from "../feedback.ts"
import { inviteStatus, type Invite } from "../invites.ts"
import { letterMark, shortDay, variantLetter } from "./codes.ts"
import { esc, formatDate, isoAt } from "./shared.ts"
import { freshAttr, freshKey, inviteFreshAt } from "../private-fresh.ts"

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

const PATH = "/_/feedback/invites/"
/** The states of a live invitation, as the filter lists them. */
const STATES = ["feedback", "opened", "created"] as const
type State = (typeof STATES)[number]
export type InviteViewName = "active" | "revoked" | "deleted"

/** The view and the state filter the address asks for; anything unknown is the default. */
export function inviteAddress(params: URLSearchParams): {
  view: InviteViewName
  state: State | ""
} {
  const asked = params.get("view")
  const view = asked === "revoked" || asked === "deleted" ? asked : "active"
  const raw = params.get("state")
  const state = view === "active" ? (STATES.find((id) => id === raw) ?? "") : ""
  return { view, state }
}

/** The words of the creation dialog (#364); the sentences with a number carry `{n}`. */
const DIALOG_WORDS = {
  open: "Create invitations",
  name: "Name",
  note: "Note, optional",
  notePlaceholder: "Who they are, where the link went",
  variant: "Variant",
  table: "New invitations",
  remove: "Remove this row",
  cancel: "Cancel",
  create: "Create invitations",
  createOne: "Create 1 invitation",
  createMany: "Create {n} invitations",
  creating: "Creating…",
  hintNext: "next row",
  hintCreate: "create",
  hintRemove: "on an empty row removes it",
  created: "{n} invitations created.",
  createdOne: "1 invitation created.",
  made: "{n} created. ",
  notCreated: "Not created: {name}. {reason} It stays here; try again.",
  discard: "Press Esc again to discard {n} rows.",
  discardOne: "Press Esc again to discard 1 row.",
  balance: "rated and open, per variant",
  rated: "rated",
  next: "Auto gives this one next.",
} as const

/** How a card says its state: the word and the share of the scale its swatch is drawn at. */
const STATE_CARD: Record<string, { word: string; tone: string }> = {
  feedback: { word: "answered", tone: "100%" },
  opened: { word: "opened", tone: "56%" },
  created: { word: "not opened", tone: "26%" },
  revoked: { word: "revoked", tone: "" },
}

/** The swatch of a state: a tone of the scale, or the stripes of a link that is void. */
function stateSwatch(status: string): string {
  const tone = STATE_CARD[status]?.tone ?? ""
  return tone === ""
    ? `<i class="fr-sw is-void" aria-hidden="true"></i>`
    : `<i class="fr-sw fr-tone" style="--tone:${tone}" aria-hidden="true"></i>`
}

/** What the testing layer holds under a key: the sessions, and the notes among them. */
export interface Trace {
  sessions: Set<string>
  notes: string[]
}

export function traces(report: FeedbackReport): Map<string, Trace> {
  const found = new Map<string, Trace>()
  const of = (key: string): Trace => {
    const trace = found.get(key) ?? { sessions: new Set<string>(), notes: [] }
    found.set(key, trace)
    return trace
  }
  for (const note of report.notes) {
    if (!note.inviteKey) continue
    const trace = of(note.inviteKey)
    trace.sessions.add(note.sessionId)
    trace.notes.push(note.submissionId)
  }
  for (const session of report.silent) {
    if (session.inviteKey) of(session.inviteKey).sessions.add(session.sessionId)
  }
  return found
}

/** One note and nothing else goes to the note; anything more to the Notes room filtered to it. */
function sessionsLink(key: string, trace: Trace | undefined): string {
  if (!trace || trace.sessions.size === 0) return ""
  const [note] = trace.notes
  const href =
    trace.sessions.size === 1 && trace.notes.length === 1 && note
      ? `/_/feedback/?note=${encodeURIComponent(note)}`
      : `/_/feedback/?invite=${encodeURIComponent(key)}`
  return `<p class="fr-meta fr-inv-seenote"><a class="fr-inv-notelink" href="${esc(href)}">${INVITE_WORDS.sessions} (${trace.sessions.size})</a></p>`
}

/** The deleted ones: a plain list, nothing to do with them. */
function renderDeleted(invites: InviteView[]): string {
  const w = INVITE_WORDS
  const rows = [...invites]
    .sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? ""))
    .map((invite) => {
      const was = inviteStatus({ ...invite, revokedAt: null }, invite.feedbackAt)
      return `<li class="fr-inv-gone"><span class="fr-name">${esc(invite.name)}</span><span>${stateSwatch(was)}${esc(STATE_CARD[was]?.word ?? was)}</span><span>${w.created} ${formatDate(storedTime(invite.createdAt))}</span><span>${w.deletedOn} ${formatDate(storedTime(invite.deletedAt ?? ""))}</span></li>`
    })
    .join("")
  return `<section aria-labelledby="fr-inv-gone-h">
  <h2 class="fr-h2" id="fr-inv-gone-h">${w.deletedHeading}</h2>
  ${rows ? `<ul class="fr-inv-gonelist">${rows}</ul>` : `<p class="fr-empty">${w.deletedEmpty}</p>`}
</section>`
}

function renderInviteRow(invite: InviteView, sessions = "", off = false): string {
  const w = INVITE_WORDS
  const revoked = invite.status === "revoked"
  const href = inviteHref(invite)
  const dates = [
    `${w.created} ${formatDate(storedTime(invite.createdAt))}`,
    invite.firstSeenAt === null
      ? ""
      : `${w.firstOpened} ${formatDate(storedTime(invite.firstSeenAt))}`,
    invite.lastSeenAt === null
      ? ""
      : `${w.lastOpened} ${formatDate(storedTime(invite.lastSeenAt))}`,
    invite.feedbackAt === null ? "" : `${w.feedback} ${formatDate(invite.feedbackAt)}`,
    revoked && invite.revokedAt !== null
      ? `${w.status.revoked} ${formatDate(storedTime(invite.revokedAt))}`
      : "",
  ].filter((part) => part !== "")
  const last =
    revoked && invite.revokedAt !== null
      ? storedTime(invite.revokedAt)
      : invite.feedbackAt !== null
        ? invite.feedbackAt
        : storedTime(invite.lastSeenAt ?? invite.firstSeenAt ?? invite.createdAt)
  const card = STATE_CARD[invite.status] ?? { word: invite.status, tone: "" }
  // The state a revoked invitation would go back to.
  const was = revoked
    ? inviteStatus({ ...invite, revokedAt: null }, invite.feedbackAt)
    : invite.status
  const tools = revoked
    ? `
  <div class="fr-inv-tools">
    <div class="fr-inv-actions">
      <button type="button" class="fr-button" data-restore aria-label="${w.restore} the link for ${esc(invite.name)}">${w.restore}</button>
      <button type="button" class="fr-button fr-quiet fr-danger-quiet" data-remove aria-label="${w.delete} the invitation for ${esc(invite.name)}">${w.delete}</button>
    </div>
  </div>`
    : `
  <div class="fr-inv-tools">
    <p class="fr-inv-link"><a class="fr-inv-href" data-slot="link" href="${esc(href)}">${esc(href)}</a></p>
    <div class="fr-inv-actions">
      <button type="button" class="fr-button" data-copy title="${esc(href)}" aria-label="${w.copyLink} for ${esc(invite.name)}">${w.copyLink}</button>
      <button type="button" class="fr-button fr-quiet fr-danger-quiet" data-revoke data-label="${esc(invite.name)}" aria-label="${w.revoke} the link for ${esc(invite.name)}">${w.revoke}</button>
    </div>
  </div>`
  const opened = invite.firstSeenAt === null ? "" : isoAt(storedTime(invite.firstSeenAt))
  return `<li class="fr-inv-row${off ? " is-off" : ""}" tabindex="-1"${opened ? ` data-at="${opened}"` : ""}${freshAttr(inviteFreshAt(invite), freshKey.invite(invite.key))} data-key="${esc(invite.key)}" data-name="${esc(invite.name)}" data-status="${invite.status}" data-was="${was}" data-variant="${esc(invite.variant)}">
  <label class="fr-inv-pick"><input type="checkbox" data-pick><span class="fr-sr">${esc(w.select.replace("{name}", invite.name))}</span></label>
  <div class="fr-inv-head" data-slot="variant">${letterMark(variantName(invite.variant))}<span class="fr-name" data-slot="name">${esc(invite.name)}</span></div>
  ${invite.note ? `<p class="fr-inv-note" data-slot="note">${esc(invite.note)}</p>` : `<p class="fr-inv-note" data-slot="note" hidden></p>`}
  <div class="fr-inv-foot" data-slot="dates" title="${esc(dates.join(" · "))}"><span class="fr-inv-state">${stateSwatch(invite.status)}<span${revoked ? ' class="fr-sr"' : ""} data-slot="status">${esc(card.word)}</span>${revoked ? `<span data-slot="was">${esc(STATE_CARD[was]?.word ?? was)}</span>` : ""}</span><span class="fr-inv-date" data-slot="last">${shortDay(last)}</span></div>
  ${sessions}${tools}
</li>`
}

/**
 * The Invitations view (#291): who has a link, who opened it, who answered. The list and each
 * link are plain HTML; the script adds creating, copying, revoking and restoring. The split between
 * variants is counted here: rated notes plus open invitations, the rule the API uses to
 * choose a variant.
 */
export function renderInvites(
  report: FeedbackReport,
  config: FeedbackConfig,
  all: InviteView[] | null,
  address: URLSearchParams = new URLSearchParams()
): string {
  const w = INVITE_WORDS
  const D = DIALOG_WORDS
  if (all === null) {
    return `<section class="fr-room fr-gen fr-inv" id="fr-invites">
  <p class="fr-empty" id="fr-inv-unreadable">${w.unreadable}</p>
</section>`
  }
  const invites = all.filter((invite) => !invite.deletedAt)
  const gone = all.filter((invite) => invite.deletedAt)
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
  const split = Object.fromEntries(order.map((id) => [id, (rated[id] ?? 0) + (waiting[id] ?? 0)]))
  const next = nextVariant(split, order)
  const names = Object.fromEntries(order.map((id) => [id, variantName(id)]))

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
  const { view, state } = inviteAddress(address)
  const byState = { feedback: 0, opened: 0, created: 0, revoked: 0 }
  for (const invite of invites) byState[invite.status] += 1
  const active = invites.length - byState.revoked
  const views = (
    [
      ["active", PATH, active],
      ["revoked", `${PATH}?view=revoked`, byState.revoked],
    ] as const
  )
    .map(
      ([id, href, n]) =>
        `<a class="fr-inv-view" href="${href}" data-view="${id}"${id === view ? ' aria-current="page"' : id === "revoked" && view === "deleted" ? ' aria-current="true"' : ""}>${w.views[id]} <span class="fr-count">${n}</span></a>`
    )
    .join("")
  const segs = (["", ...STATES] as const)
    .map((id) => {
      const href = id === "" ? PATH : `${PATH}?state=${id}`
      const label = id === "" ? w.anyState : (STATE_CARD[id]?.word ?? id)
      const n = id === "" ? active : byState[id]
      return `<a class="fr-seg" data-filter="${id || "any"}" href="${href}"${id === state ? ' aria-current="true"' : ""}>${id === "" ? "" : stateSwatch(id)}${esc(label)} <span class="fr-count">${n}</span></a>`
    })
    .join("")
  const shown =
    view === "deleted"
      ? []
      : invites.filter((invite) => (invite.status === "revoked") === (view === "revoked"))
  const traced = traces(report)
  const total = invites.length + gone.length
  const rows = shown
    .map((invite) =>
      renderInviteRow(
        invite,
        sessionsLink(invite.key, traced.get(invite.key)),
        state !== "" && invite.status !== state
      )
    )
    .join("\n")
  const noneLit = state !== "" && shown.length > 0 && byState[state] === 0
  const bulk = `<button type="button" class="fr-button fr-quiet fr-danger-quiet" data-bulk="revoke"${view === "active" ? "" : " hidden"}>${w.revoke}</button><button type="button" class="fr-button" data-bulk="restore"${view === "revoked" ? "" : " hidden"}>${w.restore}</button><button type="button" class="fr-button fr-quiet fr-danger-quiet" data-bulk="delete"${view === "revoked" ? "" : " hidden"}>${w.delete}</button>`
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
  const letters = Object.fromEntries(order.map((id) => [id, variantLetter(names[id] ?? id)]))
  const data = {
    order,
    names,
    letters,
    words: w,
    dialog: DIALOG_WORDS,
    states: STATE_CARD,
    view,
    state,
    counts: { ...byState, deleted: gone.length },
    path: PATH,
  }
  // The room is the section: no fold, no heading repeating the title (the count is in the head's line).
  return `<section class="fr-room fr-gen fr-inv" id="fr-invites">
  <div class="fr-inv-barline" id="fr-inv-bar"${total === 0 ? " hidden" : ""}>
    <nav class="fr-inv-views" aria-label="${w.views.label}">${views}</nav>
    ${view === "active" ? `<div class="fr-mode fr-inv-filter fr-inv-segs" id="fr-inv-filter" role="group" aria-label="${w.filterLabel}">${segs}</div>` : ""}
    ${view === "active" ? `<label class="fr-inv-hideswitch" id="fr-inv-hide"${state === "" || byState[state] === active ? " data-idle" : ""}><input type="checkbox" id="fr-inv-hide-box">Hide dimmed</label>` : ""}
  </div>
  <p class="fr-empty" id="fr-inv-empty"${total === 0 ? "" : " hidden"}>${w.empty}</p>
  <p class="fr-empty" id="fr-inv-viewempty"${view !== "deleted" && total > 0 && shown.length === 0 ? "" : " hidden"}>${view === "deleted" ? "" : w.viewEmpty[view]}</p>
  <p class="fr-empty" id="fr-inv-none"${noneLit ? "" : " hidden"}>${w.none}</p>
  <div class="fr-inv-body">
  <label class="fr-inv-all" id="fr-inv-all"${shown.length === 0 || noneLit ? " hidden" : ""}><input type="checkbox" id="fr-inv-all-box">${w.selectEvery}</label>
  <ul class="fr-inv-list fr-inv-grid" id="fr-inv-list">
${rows}
  </ul>
  <div class="fr-inv-pickbar" id="fr-inv-pickbar" role="group" aria-label="${w.selectedBar}" hidden>
    <p class="fr-inv-picked" id="fr-inv-picked" role="status"></p>
    <div class="fr-inv-pickacts">${bulk}<button type="button" class="fr-button fr-quiet" data-bulk="clear">${w.clear}</button></div>
  </div>
  </div>
  ${view === "revoked" ? `<p class="fr-inv-gonelink"${gone.length === 0 ? " hidden" : ""} id="fr-inv-gonelink"><a class="fr-button fr-quiet" href="${PATH}?view=deleted">${w.deletedLink} (<span data-slot="gone">${gone.length}</span>)</a></p>` : ""}
  ${view === "deleted" ? `${renderDeleted(gone)}\n  <p class="fr-inv-gonelink"><a class="fr-button fr-quiet" href="${PATH}?view=revoked">${w.backToRevoked}</a></p>` : ""}
  <dialog class="fr-inv-dlg" id="fr-inv-dialog" aria-labelledby="fr-inv-dlg-h">
    <div class="fr-inv-dlg-in">
      <div class="fr-inv-dlg-head">
        <h2 class="fr-h2" id="fr-inv-dlg-h">${D.open}</h2>
        <ul class="fr-inv-bars" id="fr-inv-bars" aria-label="${w.split}, ${D.balance}"></ul>
      </div>
      <div class="fr-inv-table" id="fr-inv-table" role="group" aria-label="${D.table}">
        <div class="fr-inv-cols" aria-hidden="true"><span>${D.name}</span><span>${D.note}</span><span>${D.variant}</span><span></span></div>
      </div>
      <p class="fr-meta fr-inv-msg" id="fr-inv-dlg-msg" role="status"></p>
      <div class="fr-inv-foot-dlg">
        <p class="fr-meta fr-inv-keys"><kbd>Enter</kbd><span>${D.hintNext}</span><kbd>Cmd/Ctrl Enter</kbd><span>${D.hintCreate}</span><kbd>Backspace</kbd><span>${D.hintRemove}</span></p>
        <div class="fr-inv-dlg-actions"><button type="button" class="fr-button fr-quiet" data-cancel>${D.cancel}</button><button type="button" class="fr-button" data-create disabled>${D.create}</button></div>
      </div>
    </div>
    <template id="fr-inv-rowtpl"><div class="fr-inv-trow">
      <input class="fr-input" name="name" type="text" maxlength="80" autocomplete="off" placeholder="${D.name}" aria-label="${D.name}">
      <input class="fr-input" name="note" type="text" maxlength="200" autocomplete="off" placeholder="${D.notePlaceholder}" aria-label="${D.note}">
      <select class="fr-input" name="variant" aria-label="${D.variant}"><option value="">${w.autoPrefix}${esc(names[next])}</option>${options}</select>
      <button type="button" class="fr-inv-x" aria-label="${D.remove}" title="${D.remove}">&times;</button>
    </div></template>
  </dialog>
  <p class="fr-meta" id="fr-inv-status" role="status"></p>
  <p class="fr-meta" id="fr-inv-next">${w.next}: <strong>${esc(names[next])}</strong></p>
  <ul class="fr-gen-counts" id="fr-inv-counts" aria-label="${w.split}">${counts}</ul>
  <template id="fr-inv-tpl">${renderInviteRow(blank)}</template>
  <script type="application/json" id="fr-inv-data">${jsonForScript(data)}</script>
</section>`
}

/** Where the script puts the creation dialog's opener: the room's action, in the frame's head. */
export const INVITE_CREATE_SLOT = `<div class="fr-inv-create" id="fr-inv-create-slot"></div>`

/** Style: the invitations list and its form. */
export const invitesStyle = `.fr-inv-dlg{inline-size:min(46rem,calc(100vw - 2 * var(--space-base)));max-block-size:calc(100dvh - 2 * var(--space-base));padding:0;border:0;border-radius:var(--radius-panel);background:var(--paper-raised);color:var(--ink);box-shadow:var(--shadow-raised);box-sizing:border-box}
.fr-inv-dlg::backdrop{background:var(--veil)}
.fr-inv-dlg[open]{display:flex}
/* The head, the table (the only part that scrolls), the result line and the buttons: the last two stay in view while the rows scroll. */
.fr-inv-dlg-in{display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;inline-size:100%;min-block-size:0;max-block-size:100%;gap:var(--space-base);padding:var(--space-base);box-sizing:border-box}
.fr-inv-dlg-head{display:flex;flex-wrap:wrap;gap:var(--space-snug) var(--space-base);align-items:flex-start;justify-content:space-between}
.fr-inv-dlg-head .fr-h2{margin:0}
.fr-inv-bars{display:grid;grid-auto-flow:column;grid-auto-columns:2.25rem;gap:var(--space-tight);block-size:3.75rem;margin:0;padding:0;list-style:none}
.fr-inv-bars>li{display:grid;grid-template-rows:minmax(0,1fr) auto;justify-items:center;gap:var(--space-hair);font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute)}
.fr-inv-bars>li>b{display:flex;flex-direction:column;justify-content:flex-end;inline-size:100%;block-size:100%;border-block-end:2px solid var(--line)}
.fr-inv-bars i{display:block;inline-size:100%;block-size:var(--h)}
.fr-inv-bars i.is-open{background:color-mix(in oklab,var(--fr-scale) 26%,var(--fr-scale-0));border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.fr-inv-bars i.is-rated{background:var(--fr-bar)}
.fr-inv-bars .is-next{color:var(--ink);font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-inv-bars .is-next i.is-rated{background:var(--fr-scale)}
.fr-inv-table{display:grid;align-content:start;gap:var(--space-snug);min-block-size:0;overflow-y:auto;overscroll-behavior:contain;padding:var(--space-hair);margin:calc(var(--space-hair) * -1)}
.fr-inv-cols{display:none}
.fr-inv-trow{display:grid;grid-template-columns:minmax(0,1fr) 2rem;gap:var(--space-tight);align-items:center;padding-block-end:var(--space-snug);border-block-end:1px solid var(--line)}
.fr-inv-trow .fr-input{inline-size:100%;min-inline-size:0;box-sizing:border-box;flex:none}
.fr-inv-trow>[name="name"]{grid-row:1;grid-column:1}
.fr-inv-trow>.fr-inv-x{grid-row:1;grid-column:2}
.fr-inv-trow>[name="note"],.fr-inv-trow>[name="variant"]{grid-column:1/-1}
.fr-inv-x{font:inherit;inline-size:2rem;block-size:2.75rem;padding:0;border:0;background:none;color:var(--ink-mute);cursor:pointer;font-variation-settings:"MONO" var(--voice-mono)}
.fr-inv-x:hover{color:var(--ink)}
.fr-inv-x:focus-visible{outline:2px solid var(--ink);outline-offset:-2px;border-radius:var(--radius-mark)}
.fr-inv-table[data-single] .fr-inv-x{visibility:hidden}
.fr-inv-trow.is-fail .fr-input[name="name"]{outline:2px solid var(--fr-danger-text);outline-offset:-2px}
.fr-inv-msg{margin:0;min-block-size:var(--type-label-leading)}
.fr-inv-msg[data-kind="ok"]{color:var(--fr-ok)}
.fr-inv-msg[data-kind="fail"]{color:var(--fr-danger-text)}
.fr-inv-foot-dlg{display:flex;flex-wrap:wrap;gap:var(--space-snug) var(--space-base);align-items:center;justify-content:space-between}
.fr-inv-keys{margin:0;display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-snug);align-items:center}
.fr-inv-keys kbd{font:inherit;font-variation-settings:"MONO" var(--voice-mono),"wght" 500;padding:0 var(--space-tight);border-radius:var(--radius-mark);background:var(--paper);color:var(--ink)}
@media (hover:none){.fr-inv-keys{display:none}}
.fr-inv-dlg-actions{display:flex;gap:var(--space-tight);margin-inline-start:auto}
.fr-inv-dlg-actions .fr-button{white-space:nowrap}
.fr-inv-dlg-actions .fr-button[disabled]{opacity:.5;cursor:default}
.fr-inv-x,.fr-inv-dlg-actions .fr-button{transition:color var(--motion-micro) var(--ease-out),background-color var(--motion-micro) var(--ease-out),opacity var(--motion-micro) var(--ease-out)}
html.js #fr-inv-next,html.js #fr-inv-counts{display:none}
.fr-inv [hidden]{display:none}
html:not(.js) .fr-inv-hideswitch,html:not(.js) .fr-inv-all,html:not(.js) .fr-inv-pick{display:none}
.fr-inv-barline{display:flex;flex-wrap:wrap;gap:var(--space-snug) var(--space-base);align-items:center;justify-content:space-between;margin-block-end:var(--space-snug)}
.fr-inv-barline>*{flex:none;inline-size:auto;max-inline-size:100%;margin:0}
.fr-inv-barline,.fr-inv-barline .fr-button,.fr-inv-hideswitch{white-space:nowrap}
.fr-inv-views{display:inline-flex;gap:var(--space-base)}
.fr-inv-views a{display:inline-flex;align-items:center;gap:var(--space-tight);min-block-size:2.75rem;color:var(--ink-mute);text-decoration:none;border-block-end:2px solid transparent;box-sizing:border-box;transition:color var(--motion-micro) var(--ease-out),border-color var(--motion-micro) var(--ease-out)}
.fr-inv-views a:hover{color:var(--ink)}
.fr-inv-views a[aria-current]{color:var(--ink);border-block-end-color:var(--ink);font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-inv-segs .fr-seg{display:inline-flex;align-items:center;gap:var(--space-tight);white-space:nowrap;padding-inline:var(--space-snug);text-decoration:none;box-sizing:border-box}
.fr-inv-segs .fr-seg[aria-current]{background:var(--accent-fill);color:var(--on-accent)}
.fr-inv-segs .fr-seg[aria-current] .fr-count{color:inherit}
.fr-inv-segs .fr-seg[aria-current] .fr-sw.fr-tone{background:color-mix(in oklab,var(--on-accent) var(--tone,100%),transparent)}
.fr-inv-all{display:inline-flex;align-items:center;gap:var(--space-snug);min-block-size:2.75rem;margin-block-end:var(--space-tight);padding-inline:var(--space-base);font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);cursor:pointer}
.fr-inv-all input,.fr-inv-pick input{inline-size:1.125rem;block-size:1.125rem;margin:0;accent-color:var(--accent-fill);cursor:pointer}
.fr-inv-pick{position:absolute;inset-block-start:0;inset-inline-end:0;display:flex;align-items:center;justify-content:center;inline-size:2.75rem;block-size:2.75rem;cursor:pointer}
html.js .fr-inv-head{padding-inline-end:var(--space-base)}
.fr-inv-row.is-off .fr-inv-pick{display:none}
/* A ring over everything in the card, the actions' band too. */
.fr-inv-row:has([data-pick]:checked)::after{content:"";position:absolute;inset:0;border:2px solid var(--ink);border-radius:inherit;pointer-events:none}
.fr-inv-row.is-leaving{opacity:0;scale:.96}
/* The bar of what is selected stays at the foot of the window while the list is in view. */
.fr-inv-pickbar{position:sticky;inset-block-end:var(--space-base);z-index:2;display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base);align-items:center;justify-content:space-between;margin-block-end:var(--space-base);padding:var(--space-snug) var(--space-base);background:var(--paper-raised);border:1px solid var(--line);border-radius:var(--radius-panel);box-shadow:var(--shadow-raised);transition:opacity var(--motion-enter) var(--ease-out),translate var(--motion-enter) var(--ease-out),display var(--motion-enter) allow-discrete}
@starting-style{.fr-inv-pickbar{opacity:0;translate:0 .5rem}}
.fr-inv .fr-inv-pickbar[hidden]{display:none;opacity:0;translate:0 .5rem}
.fr-inv-gonelink{margin:0 0 var(--space-base)}
.fr-inv-gonelist{display:grid;gap:var(--space-hair);margin:0 0 var(--space-base);padding:0;list-style:none}
.fr-inv-gone{display:grid;grid-template-columns:minmax(0,1fr) 7rem auto auto;gap:var(--space-hair) var(--space-base);align-items:center;min-block-size:2.75rem;padding:var(--space-hair) var(--space-base);background:var(--paper-raised);border-radius:var(--radius-panel);font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-inv-gone>span{display:inline-flex;gap:var(--space-tight);align-items:center;min-inline-size:0;overflow-wrap:anywhere}
.fr-inv-gone>.fr-name{color:var(--ink)}
@container (max-width:47.99rem){.fr-inv-gone{grid-template-columns:minmax(0,1fr) auto;padding-block:var(--space-snug)}.fr-inv-gone>span:nth-child(2){justify-self:end}.fr-inv-gone>span:nth-child(n+3){grid-column:1/-1}}
.fr-inv-picked{margin:0;font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-inv-pickacts{display:flex;flex-wrap:wrap;gap:var(--space-tight)}
.fr-inv-create:empty{display:none}
@container (max-width:47.99rem){.fr-inv-segs{flex-wrap:wrap;white-space:normal}.fr-inv-hideswitch[data-idle]{display:none}}
.fr-inv-hideswitch{display:inline-flex;align-items:center;gap:var(--space-tight);min-block-size:2.75rem;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);cursor:pointer;margin-inline-end:auto}
.fr-inv-hideswitch[data-idle]{visibility:hidden}
.fr-inv-hideswitch input{appearance:none;inline-size:2rem;block-size:1.125rem;margin:0;border-radius:var(--radius-pill);background:var(--line);position:relative;cursor:pointer;transition:background var(--motion-micro) var(--ease-out)}
.fr-inv-hideswitch input::after{content:"";position:absolute;inset-block:2px;inset-inline-start:2px;inline-size:calc(1.125rem - 4px);border-radius:50%;background:var(--paper-raised);transition:translate var(--motion-micro) var(--ease-out)}
.fr-inv-hideswitch input:checked{background:var(--ink)}
.fr-inv-hideswitch input:checked::after{translate:calc(2rem - 1.125rem) 0}
.fr-inv-hideswitch input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.fr-inv-hideswitch:has(input:checked){color:var(--ink)}
.fr-inv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(13.5rem,1fr));gap:var(--space-snug);padding:0;margin:0 0 var(--space-base);list-style:none}
.fr-inv-row{position:relative;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:var(--space-tight);min-block-size:7.75rem;padding:var(--space-snug) var(--space-base) var(--space-base);box-sizing:border-box;background:var(--paper-raised);border-radius:var(--radius-panel);overflow:hidden;outline-offset:2px;transition:opacity var(--motion-micro) var(--ease-out),scale var(--motion-micro) var(--ease-out)}
.fr-inv-row[data-status="revoked"]{background:color-mix(in oklab,var(--paper-raised) 45%,transparent)}
.fr-inv-row[hidden]{display:none}
.fr-inv-row.is-off{opacity:.1}
.fr-inv-row.is-off:hover,.fr-inv-row.is-off:focus-within{opacity:.5}
.fr-inv-row.is-off .fr-inv-tools{display:none}
.fr-inv-row.is-new{box-shadow:inset 0 0 0 2px var(--fr-ok)}
.fr-inv-head{display:flex;gap:var(--space-snug);align-items:baseline;min-inline-size:0}
.fr-inv-head .fr-name{font-size:var(--type-lead-size);line-height:1.2;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.fr-inv-head .fr-letter{color:var(--ink-mute)}
.fr-inv-row[data-status="revoked"] .fr-name{color:var(--ink-mute);text-decoration:line-through}
.fr-inv-row .fr-inv-note{margin:0;font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-clamp:2;overflow:hidden;overflow-wrap:anywhere}
.fr-inv-foot{grid-row:3;display:flex;justify-content:space-between;align-items:center;gap:var(--space-snug)}
.fr-inv-state{display:inline-flex;align-items:center;gap:var(--space-tight);font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);font-variation-settings:"MONO" var(--voice-mono),"wght" 500}
.fr-inv-row[data-status="revoked"] .fr-inv-state{color:var(--ink-mute)}
.fr-inv-date{font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute);white-space:nowrap}
/* The link to the sessions sits above the band of actions, which covers the state line only; a
   note beside it keeps to one line. */
.fr-inv-seenote{margin:0 0 var(--space-tight);position:relative;grid-row:2;align-self:end}
.fr-inv-row:has(.fr-inv-seenote) .fr-inv-note:not([hidden]){-webkit-line-clamp:1;line-clamp:1}
.fr-inv-notelink,.fr-inv-href{color:var(--ink);overflow-wrap:anywhere}
.fr-inv-href{word-break:break-all;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking)}
.fr-inv-row .fr-inv-link{display:none;margin:0}
/* The band of actions over a card (Jan, 22 Dec): no solid block with a hard edge, but the card
   blurred and lightly veiled under the buttons, fading in from above, in the card's own ground
   (a revoked card is fainter). The veil is a layer behind the buttons, so they stay sharp. */
.fr-inv-row{--fr-inv-ground:var(--paper-raised)}
.fr-inv-row[data-status="revoked"]{--fr-inv-ground:color-mix(in oklab,var(--paper-raised) 45%,transparent)}
/* The band itself never fades: an ancestor with opacity below 1 cuts a backdrop filter off, so
   the blur came in only at the end (Jan). The veil and the buttons fade, each on its own, at once. */
.fr-inv-row .fr-inv-tools{display:block;position:absolute;inset-inline:0;inset-block-end:0;isolation:isolate;padding:var(--space-base) var(--space-base) var(--space-snug)}
.fr-inv-row .fr-inv-tools::before{content:"";position:absolute;inset:0;z-index:-1;background:color-mix(in oklab,var(--fr-inv-ground) 72%,transparent);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);-webkit-mask-image:linear-gradient(transparent,#000 var(--space-base));mask-image:linear-gradient(transparent,#000 var(--space-base));opacity:0;transition:opacity var(--motion-micro) var(--ease-out)}
/* On a new card the veil carries the card's wash too, so the mark does not fade under the buttons. */
.fr-inv-row.pf-fresh .fr-inv-tools::before{background-image:linear-gradient(var(--pf-fresh-wash),var(--pf-fresh-wash))}
.fr-inv-row .fr-inv-tools>*{opacity:0;transition:opacity var(--motion-micro) var(--ease-out)}
.fr-inv-row:hover .fr-inv-tools::before,.fr-inv-row:focus-within .fr-inv-tools::before,.fr-inv-row:hover .fr-inv-tools>*,.fr-inv-row:focus-within .fr-inv-tools>*{opacity:1}
.fr-inv-row .fr-inv-actions{display:flex;gap:var(--space-tight);margin:0}
.fr-inv-row .fr-button{min-block-size:2.25rem;padding-block:0;padding-inline:var(--space-snug);font-size:var(--type-label-size)}
@media (hover:none){.fr-inv-row{grid-template-rows:auto minmax(0,1fr) auto auto}.fr-inv-row .fr-inv-tools{position:static;grid-row:4;padding:0}.fr-inv-row .fr-inv-tools::before{content:none}.fr-inv-row .fr-inv-tools>*{opacity:1}}
html:not(.js) .fr-inv-row{grid-template-rows:auto minmax(0,1fr) auto auto}
html:not(.js) .fr-inv-row .fr-inv-tools{position:static;grid-row:4;padding:0}
html:not(.js) .fr-inv-row .fr-inv-tools::before{content:none}
html:not(.js) .fr-inv-row .fr-inv-tools>*{opacity:1}
html:not(.js) .fr-inv-row .fr-inv-link{display:block}
html:not(.js) .fr-inv-row .fr-inv-actions{display:none}
.fr-gen-counts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base)}
.fr-gen-counts li{white-space:nowrap}
.fr-gen-n{font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-gen-wait{margin-inline-start:var(--space-hair)}`

/** Style: the dialog's table in four columns, from a tablet up; below it each row is stacked. */
export const invitesStyleWide = `@media (min-width:40rem){.fr-inv-dlg-in{padding:var(--space-loose)}.fr-inv-cols,.fr-inv-trow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) 11.5rem 2rem;gap:var(--space-tight);align-items:center}.fr-inv-cols{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}.fr-inv-trow{padding-block-end:0;border-block-end:0}.fr-inv-trow>[name="note"],.fr-inv-trow>[name="variant"],.fr-inv-trow>[name="name"],.fr-inv-trow>.fr-inv-x{grid-row:auto;grid-column:auto}}`

/** Script: create, copy, revoke and restore invitations, one or many. */
export const invitesScript = `// The invitations. The views, the list and the links are already in the page; this creates,
// copies, revokes and restores without leaving it. The rotation is the package's nextVariant,
// carried as source.
{
  const dataNode = document.getElementById("fr-inv-data")
  const dlg = document.getElementById("fr-inv-dialog")
  if (dataNode && dlg) {
    const nextVariant = (${nextVariant.toString()})
    const data = JSON.parse(dataNode.textContent)
    const W = data.words
    const list = document.getElementById("fr-inv-list")
    const tpl = document.getElementById("fr-inv-tpl")
    const status = document.getElementById("fr-inv-status")
    const D = data.dialog
    const filterBar = document.getElementById("fr-inv-filter")
    const hideLabel = document.getElementById("fr-inv-hide")
    const hideBox = document.getElementById("fr-inv-hide-box")
    const empty = document.getElementById("fr-inv-empty")
    const none = document.getElementById("fr-inv-none")
    const nextNode = document.getElementById("fr-inv-next")
    const countNodes = [...document.querySelectorAll("#fr-inv-counts li")]
    const rowTpl = document.getElementById("fr-inv-rowtpl")
    const bars = document.getElementById("fr-inv-bars")
    const view = data.view
    let state = data.state
    const counts = data.counts
    const goneLink = document.querySelector("#fr-inv-gonelink")
    const viewNav = document.querySelector(".fr-inv-views")
    const barline = document.getElementById("fr-inv-bar")
    const viewEmpty = document.getElementById("fr-inv-viewempty")
    const allLabel = document.getElementById("fr-inv-all")
    const allBox = document.getElementById("fr-inv-all-box")
    const pickbar = document.getElementById("fr-inv-pickbar")
    const pickedNode = document.getElementById("fr-inv-picked")
    let copiedTimer = 0

    const stamp = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })
    const dayFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", day: "numeric", month: "short" })
    const when = (iso) => {
      const date = new Date(iso.length === 19 && iso[10] === " " ? iso.replace(" ", "T") + "Z" : iso)
      return Number.isNaN(date.getTime()) ? W.unknownTime : stamp.format(date)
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
      const auto = W.autoPrefix + name
      for (const option of dlg.querySelectorAll('select option[value=""]')) option.textContent = auto
      for (const option of rowTpl.content.querySelectorAll('select option[value=""]')) option.textContent = auto
      paintBars(total, nextVariant(total, data.order))
    }
    // The balance in the dialog's head: a bar per variant, open links on top of the rated notes;
    // the variant "Auto" would give next is marked.
    function paintBars(total, next) {
      const most = Math.max(1, ...Object.values(total))
      bars.replaceChildren(...data.order.map((id) => {
        const own = split[id] || { rated: 0, open: 0 }
        const li = document.createElement("li")
        const text = (data.names[id] || id) + ": " + own.rated + " " + D.rated + ", " + own.open + " " + W.open + (id === next ? ". " + D.next : "")
        li.title = text
        if (id === next) li.className = "is-next"
        const column = document.createElement("b")
        for (const [kind, value] of [["is-open", own.open], ["is-rated", own.rated]]) {
          const part = document.createElement("i")
          part.className = kind
          part.style.setProperty("--h", Math.round((value / most) * 100) + "%")
          column.append(part)
        }
        const hidden = document.createElement("span")
        hidden.className = "fr-sr"
        hidden.textContent = text
        const letter = document.createElement("span")
        letter.setAttribute("aria-hidden", "true")
        letter.textContent = data.letters[id] || id
        li.append(column, hidden, letter)
        return li
      }))
    }
    const bump = (variant, step) => {
      if (split[variant]) split[variant].open = Math.max(0, split[variant].open + step)
      paintSplit()
    }

    const rows = () => [...list.querySelectorAll(".fr-inv-row:not(.is-leaving)")]
    const matches = (row) => state === "" || row.dataset.status === state
    const lit = () => rows().filter(matches)
    const pickOf = (row) => row.querySelector("[data-pick]")
    const picked = () => lit().filter((row) => pickOf(row).checked)
    const plural = (forms, n) => (n === 1 ? forms.one : forms.other).replace("{n}", String(n))
    // The bar sits sticky at the window's foot, so the page keeps that much room at its end
    // when it scrolls a focused control into view (scroll-padding), or Tab lands behind the bar.
    const root = document.documentElement
    function keepFocusClear() {
      if (pickbar.hidden) {
        root.style.removeProperty("scroll-padding-block-end")
        return
      }
      const gap = parseFloat(getComputedStyle(pickbar).insetBlockEnd) || 0
      root.style.scrollPaddingBlockEnd = Math.ceil(pickbar.offsetHeight + 2 * gap) + "px"
    }
    if ("ResizeObserver" in window) new ResizeObserver(keepFocusClear).observe(pickbar)
    function paintPicked() {
      const n = picked().length
      const of = lit().length
      pickbar.hidden = n === 0
      keepFocusClear()
      if (n) pickedNode.textContent = W.selected.replace("{n}", String(n))
      allLabel.hidden = of === 0
      allBox.checked = n > 0 && n === of
      allBox.indeterminate = n > 0 && n < of
    }
    function applyFilter() {
      const all = rows()
      let dimmed = 0
      for (const row of all) {
        const on = matches(row)
        row.classList.toggle("is-off", !on)
        // Nothing dimmed stays selected: an action never reaches what the filter set aside.
        if (!on) { pickOf(row).checked = false; dimmed += 1 }
      }
      // "Hide dimmed" is only offered while something is dimmed; with nothing dimmed it rests off.
      if (hideBox) {
        if (dimmed === 0) hideBox.checked = false
        for (const row of all) row.hidden = hideBox.checked && !matches(row)
        hideLabel.toggleAttribute("data-idle", dimmed === 0)
      }
      const active = counts.created + counts.opened + counts.feedback
      const total = active + counts.revoked
      const inView = { active, revoked: counts.revoked }
      for (const link of viewNav.querySelectorAll("a")) link.querySelector(".fr-count").textContent = String(inView[link.dataset.view])
      if (filterBar) for (const seg of filterBar.querySelectorAll(".fr-seg")) {
        const id = seg.dataset.filter === "any" ? "" : seg.dataset.filter
        if (id === state) seg.setAttribute("aria-current", "true")
        else seg.removeAttribute("aria-current")
        seg.querySelector(".fr-count").textContent = String(id === "" ? active : counts[id])
      }
      // The count in the head's line under the title (the frame draws it; the room fills the number).
      const head = document.getElementById("fr-inv-answer")
      if (head) head.textContent = String(total)
      const headWord = document.getElementById("fr-inv-answer-word")
      if (headWord) headWord.textContent = total === 1 ? "invitation" : "invitations"
      barline.hidden = total + counts.deleted === 0
      empty.hidden = total + counts.deleted !== 0
      viewEmpty.hidden = view === "deleted" || total + counts.deleted === 0 || all.length !== 0
      if (goneLink) {
        goneLink.hidden = counts.deleted === 0
        goneLink.querySelector('[data-slot="gone"]').textContent = String(counts.deleted)
      }
      none.hidden = all.length === 0 || all.length !== dimmed
      paintPicked()
    }
    if (hideBox) hideBox.addEventListener("change", applyFilter)
    // The chips are links, so the page works without this; with it the cards dim in place and the
    // address follows.
    if (filterBar) filterBar.addEventListener("click", (event) => {
      const seg = event.target instanceof Element ? event.target.closest(".fr-seg") : null
      if (!seg || event.metaKey || event.ctrlKey || event.shiftKey) return
      event.preventDefault()
      state = seg.dataset.filter === "any" ? "" : seg.dataset.filter
      history.replaceState(null, "", seg.getAttribute("href"))
      applyFilter()
    })
    list.addEventListener("change", paintPicked)
    allBox.addEventListener("change", () => {
      const on = allBox.checked
      for (const row of lit()) pickOf(row).checked = on
      paintPicked()
    })

    // A card made here is a card like the server's: the template is rendered by the same function.
    function paintState(row, status) {
      const state = data.states[status]
      row.dataset.status = status
      const swatch = row.querySelector(".fr-inv-state .fr-sw")
      swatch.className = state.tone ? "fr-sw fr-tone" : "fr-sw is-void"
      if (state.tone) swatch.style.setProperty("--tone", state.tone)
      else swatch.style.removeProperty("--tone")
      row.querySelector('[data-slot="status"]').textContent = state.word
    }
    function addRow(invite) {
      const row = tpl.content.firstElementChild.cloneNode(true)
      row.dataset.key = invite.key
      row.dataset.name = invite.name
      row.dataset.was = "created"
      row.dataset.variant = invite.variant
      row.classList.add("is-new")
      row.querySelector('[data-slot="name"]').textContent = invite.name
      row.querySelector(".fr-inv-pick .fr-sr").textContent = W.select.replace("{name}", invite.name)
      const letter = row.querySelector(".fr-letter")
      letter.textContent = data.letters[invite.variant] || invite.variant
      letter.title = "Variant " + (data.names[invite.variant] || invite.variant)
      row.querySelector('[data-slot="dates"]').title = W.created + " " + when(invite.createdAt)
      const day = row.querySelector('[data-slot="last"] time')
      const created = new Date(invite.createdAt.length === 19 && invite.createdAt[10] === " " ? invite.createdAt.replace(" ", "T") + "Z" : invite.createdAt)
      if (!Number.isNaN(created.getTime())) {
        day.dateTime = created.toISOString()
        day.textContent = dayFormat.format(created)
      }
      day.title = when(invite.createdAt)
      const note = row.querySelector('[data-slot="note"]')
      if (invite.note) { note.textContent = invite.note; note.hidden = false }
      else note.remove()
      paintState(row, invite.status || "created")
      const link = row.querySelector('[data-slot="link"]')
      link.href = href(invite)
      link.textContent = href(invite)
      const copyButton = row.querySelector("[data-copy]")
      copyButton.setAttribute("aria-label", W.copyLink + " for " + invite.name)
      copyButton.title = href(invite)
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

    // The creation dialog (#364): a table of rows, driven from the keyboard. One request per row,
    // in order, so the server balances "Auto" from the result before.
    const slot = document.getElementById("fr-inv-create-slot")
    const opener = document.createElement("button")
    opener.type = "button"
    opener.className = "fr-button"
    opener.textContent = D.open
    opener.setAttribute("aria-haspopup", "dialog")
    slot.append(opener)
    const table = document.getElementById("fr-inv-table")
    const msgNode = document.getElementById("fr-inv-dlg-msg")
    const createButton = dlg.querySelector("[data-create]")
    let busy = false
    let armed = false
    let closeTimer = 0
    let madeAway = false
    const tableRows = () => [...table.querySelectorAll(".fr-inv-trow")]
    const field = (row, name) => row.querySelector('[name="' + name + '"]')
    const val = (row, name) => field(row, name).value.trim()
    const filled = () => tableRows().filter((row) => val(row, "name"))
    const msg = (text, kind) => { msgNode.textContent = text; msgNode.dataset.kind = kind || "" }
    const count = (template, n) => template.replace("{n}", String(n))
    function label() {
      const n = filled().length
      if (!busy) createButton.textContent = n === 0 ? D.create : n === 1 ? D.createOne : count(D.createMany, n)
      createButton.disabled = busy || n === 0
      table.toggleAttribute("data-single", tableRows().length === 1)
    }
    function addTableRow() {
      const row = rowTpl.content.firstElementChild.cloneNode(true)
      table.append(row)
      label()
      return row
    }
    function reset() {
      for (const row of tableRows()) row.remove()
      addTableRow()
      msg("", "")
      armed = false
      label()
    }
    function focusName(row) { if (row) field(row, "name").focus() }
    function removeRow(row, focusRow) {
      row.remove()
      if (tableRows().length === 0) addTableRow()
      label()
      focusName(focusRow && focusRow.isConnected ? focusRow : tableRows()[0])
    }

    async function create() {
      if (busy) return
      const todo = filled()
      if (todo.length === 0) return
      clearTimeout(closeTimer)
      for (const row of tableRows()) {
        row.classList.remove("is-fail")
        field(row, "name").removeAttribute("aria-invalid")
      }
      armed = false
      busy = true
      createButton.textContent = D.creating
      label()
      msg("", "")
      let made = 0
      let failure = null
      for (const row of todo) {
        const body = { name: field(row, "name").value, note: field(row, "note").value }
        if (field(row, "variant").value) body.variant = field(row, "variant").value
        let reason = ""
        try {
          const response = await fetch("/_/api/invites", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
          if (response.status === 201) {
            const { invite } = await response.json()
            // A new invitation is active: in the Revoked view it is counted, not drawn.
            if (view === "active") {
              if (state !== "") { state = ""; history.replaceState(null, "", data.path) }
              addRow(invite)
            } else madeAway = true
            counts.created += 1
            bump(invite.variant, 1)
            applyFilter()
            row.remove()
            made += 1
            continue
          }
          if (response.status === 400) {
            let code = "invalid"
            try { code = (await response.json()).error || "invalid" } catch {}
            reason = W.errors[code] || W.errors.invalid
          } else reason = W.errors.failed
        } catch { reason = W.errors.failed }
        failure = { row, reason }
        break
      }
      busy = false
      if (failure) {
        for (const row of tableRows()) if (row !== failure.row && !val(row, "name") && !val(row, "note")) row.remove()
        failure.row.classList.add("is-fail")
        field(failure.row, "name").setAttribute("aria-invalid", "true")
        label()
        msg((made ? count(D.made, made) : "") + D.notCreated.replace("{name}", val(failure.row, "name")).replace("{reason}", failure.reason), "fail")
        focusName(failure.row)
        return
      }
      if (tableRows().length === 0) addTableRow()
      label()
      msg(made === 1 ? D.createdOne : count(D.created, made), "ok")
      closeTimer = setTimeout(() => dlg.close(), 1100)
    }

    opener.addEventListener("click", () => {
      clearTimeout(closeTimer)
      reset()
      dlg.showModal()
      focusName(tableRows()[0])
    })
    dlg.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) { event.preventDefault(); create(); return }
      const target = event.target instanceof Element ? event.target : null
      const row = target ? target.closest(".fr-inv-trow") : null
      if (!row || busy) return
      if (event.key === "Enter" && target.tagName !== "BUTTON") {
        event.preventDefault()
        const all = tableRows()
        const next = all[all.indexOf(row) + 1] || (val(row, "name") ? addTableRow() : null)
        focusName(next || row)
      }
      if (event.key === "Backspace" && target.name === "name" && !target.value && !val(row, "note") && tableRows().length > 1) {
        event.preventDefault()
        const all = tableRows()
        const at = all.indexOf(row)
        removeRow(row, all[at - 1] || all[at + 1])
      }
    })
    dlg.addEventListener("input", () => {
      clearTimeout(closeTimer)
      if (armed || msgNode.dataset.kind === "ok") { armed = false; msg("", "") }
      label()
    })
    dlg.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null
      if (!target || busy) return
      if (target.closest("[data-create]")) create()
      else if (target.closest("[data-cancel]")) dlg.close()
      else {
        const remove = target.closest(".fr-inv-x")
        if (!remove) return
        const row = remove.closest(".fr-inv-trow")
        const all = tableRows()
        removeRow(row, all[all.indexOf(row) - 1] || all[1])
      }
    })
    // Escape closes at once when nothing is typed; with text in the table it asks once.
    dlg.addEventListener("cancel", (event) => {
      if (busy) { event.preventDefault(); return }
      const n = filled().length
      if (n && !armed) {
        event.preventDefault()
        armed = true
        msg(n === 1 ? D.discardOne : count(D.discard, n), "")
      }
    })
    dlg.addEventListener("close", () => {
      clearTimeout(closeTimer)
      if (madeAway) { location.assign(data.path); return }
      if (list.querySelector(".is-new")) list.querySelector(".is-new").scrollIntoView({ block: "nearest" })
      opener.focus()
    })

    // A card that changed views folds away. The wait is the card's own transition, so reduced
    // motion removes it at once.
    function leave(row) {
      row.classList.add("is-leaving")
      pickOf(row).checked = false
      const ms = parseFloat(getComputedStyle(row).transitionDuration) * 1000 || 0
      setTimeout(() => { row.remove(); applyFilter() }, ms)
    }
    function focusAfter(row) {
      const all = [...list.querySelectorAll(".fr-inv-row")]
      const at = all.indexOf(row)
      const open = (other) => !other.classList.contains("is-leaving") && !other.hidden
      const next = all.slice(at + 1).find(open) || all.slice(0, at).reverse().find(open)
      const target = next || viewNav.querySelector("[aria-current]")
      target.focus({ preventScroll: true })
    }
    function markRevoked(row) {
      const was = row.dataset.status
      if (was === "created" || was === "opened") bump(row.dataset.variant, -1)
      counts[was] -= 1
      counts.revoked += 1
      row.dataset.was = was
      paintState(row, "revoked")
      leave(row)
    }
    function markRestored(row) {
      const was = row.dataset.was
      if (was === "created" || was === "opened") bump(row.dataset.variant, 1)
      counts.revoked -= 1
      counts[was] += 1
      paintState(row, was)
      leave(row)
    }
    function markDeleted(row) {
      counts.revoked -= 1
      counts.deleted += 1
      leave(row)
    }
    const ACTIONS = {
      delete: { mark: markDeleted, one: W.deleted, many: W.deletedMany, failed: W.deleteFailed },
      revoke: { mark: markRevoked, one: W.revoked, many: W.revokedMany, failed: W.revokeFailed },
      restore: { mark: markRestored, one: W.restored, many: W.restoredMany, failed: W.restoreFailed },
    }
    // A 503 says why in words (deleting waits for a migration).
    async function refused(response) {
      if (response.status !== 503) return ""
      try { return (await response.json()).error || "" } catch { return "" }
    }
    async function actOne(name, row, button) {
      const action = ACTIONS[name]
      const base = "/_/api/invites/" + encodeURIComponent(row.dataset.key)
      button.disabled = true
      let ok = false
      let reason = ""
      try {
        const response = name === "revoke" ? await fetch(base, { method: "DELETE" }) : await fetch(base + "/" + name, { method: "POST" })
        ok = response.ok
        reason = await refused(response)
      } catch {}
      if (!ok) { button.disabled = false; say(reason || action.failed); return }
      focusAfter(row)
      action.mark(row)
      say(action.one.replace("{name}", row.dataset.name))
    }
    let bulkBusy = false
    async function actMany(name, chosen) {
      if (bulkBusy) return
      bulkBusy = true
      const action = ACTIONS[name]
      let done = []
      let reason = ""
      try {
        const response = await fetch("/_/api/invites/" + name, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ keys: chosen.map((row) => row.dataset.key) }) })
        if (response.ok) done = (await response.json()).done
        else reason = await refused(response)
      } catch {}
      bulkBusy = false
      const gone = chosen.filter((row) => done.includes(row.dataset.key))
      for (const row of gone) action.mark(row)
      const left = chosen.length - gone.length
      say(reason || [gone.length ? plural(action.many, gone.length) : "", left ? plural(W.someFailed, left) : ""].filter(Boolean).join(" "))
      paintPicked()
      if (gone.length) {
        const next = rows().find((row) => !row.hidden)
        const target = next || viewNav.querySelector("[aria-current]")
        target.focus({ preventScroll: true })
      }
    }
    pickbar.addEventListener("click", (event) => {
      const button = event.target instanceof Element ? event.target.closest("[data-bulk]") : null
      if (!button) return
      const name = button.dataset.bulk
      const chosen = picked()
      if (name === "clear") {
        for (const row of rows()) pickOf(row).checked = false
        paintPicked()
        allBox.focus()
        return
      }
      if (chosen.length === 0) return
      const asks = {
        revoke: [W.revokeManyTitle, W.revokeManyText, W.revokeManyOk],
        delete: [W.deleteTitle, W.deleteText, W.deleteOk],
      }[name]
      if (!asks) { actMany(name, chosen); return }
      const [title, text, ok] = asks.map((forms) => plural(forms, chosen.length))
      confirmAction({ title, text, ok, run: () => actMany(name, chosen) })
    })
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
      const restoreButton = target.closest("[data-restore]")
      if (restoreButton) { actOne("restore", row, restoreButton); return }
      const removeButton = target.closest("[data-remove]")
      if (removeButton) {
        confirmAction({
          title: plural(W.deleteTitle, 1),
          text: plural(W.deleteText, 1),
          ok: plural(W.deleteOk, 1),
          run: () => actOne("delete", row, removeButton),
        })
        return
      }
      const revokeButton = target.closest("[data-revoke]")
      if (!revokeButton) return
      confirmAction({
        title: W.revokeTitle,
        text: W.revokeText.replace("{name}", row.dataset.name),
        ok: W.revokeOk,
        run: () => actOne("revoke", row, revokeButton),
      })
    })
    paintSplit()
    applyFilter()
  }
}`
