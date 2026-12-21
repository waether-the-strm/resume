// The invitations: who has a link, who opened it, who answered. The list and each link are
// plain HTML; the script creates, copies and revokes.

import { nextVariant, type FeedbackConfig } from "@strm/feedback"
import type { FeedbackReport } from "../feedback-data.ts"
import { INVITE_WORDS, variantName } from "../feedback-labels.ts"
import type { InviteView } from "../feedback.ts"
import type { Invite } from "../invites.ts"
import { letterMark, shortDay, variantLetter } from "./codes.ts"
import { esc, formatDate, isoAt, noteId } from "./shared.ts"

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

function renderInviteRow(invite: InviteView, noteHref: string | null): string {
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
  const tools = revoked
    ? ""
    : `
  <div class="fr-inv-tools">
    <p class="fr-inv-link"><a class="fr-inv-href" data-slot="link" href="${esc(href)}">${esc(href)}</a></p>
    <div class="fr-inv-actions">
      <button type="button" class="fr-button" data-copy title="${esc(href)}" aria-label="${w.copyLink} for ${esc(invite.name)}">${w.copyLink}</button>
      <button type="button" class="fr-button fr-quiet fr-danger-quiet" data-revoke data-label="${esc(invite.name)}" aria-label="${w.revoke} the link for ${esc(invite.name)}">${w.revoke}</button>
    </div>
  </div>`
  const opened = invite.firstSeenAt === null ? "" : isoAt(storedTime(invite.firstSeenAt))
  return `<li class="fr-inv-row" tabindex="-1"${opened ? ` data-at="${opened}"` : ""} data-key="${esc(invite.key)}" data-status="${invite.status}" data-variant="${esc(invite.variant)}">
  <div class="fr-inv-head" data-slot="variant">${letterMark(variantName(invite.variant))}<span class="fr-name" data-slot="name">${esc(invite.name)}</span></div>
  ${invite.note ? `<p class="fr-inv-note" data-slot="note">${esc(invite.note)}</p>` : `<p class="fr-inv-note" data-slot="note" hidden></p>`}
  <div class="fr-inv-foot" data-slot="dates" title="${esc(dates.join(" · "))}"><span class="fr-inv-state">${stateSwatch(invite.status)}<span data-slot="status">${esc(card.word)}</span></span><span class="fr-inv-date" data-slot="last">${shortDay(last)}</span></div>
  ${noteHref ? `<p class="fr-meta fr-inv-seenote"><a class="fr-inv-notelink" href="${esc(noteHref)}">${w.seeNote}</a></p>` : ""}${tools}
</li>`
}

/**
 * The Invitations view (#291): who has a link, who opened it, who answered. The list and each
 * link are plain HTML; the script adds creating, copying and revoking. The split between
 * variants is counted here: rated notes plus open invitations, the rule the API uses to
 * choose a variant.
 */
export function renderInvites(
  report: FeedbackReport,
  config: FeedbackConfig,
  invites: InviteView[] | null,
  persona: string | null,
  open = false
): string {
  const w = INVITE_WORDS
  const D = DIALOG_WORDS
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

  // The newest note under each key. The link goes to the notes page (this one is a room of its own): a hash, or `?note=` under a filter.
  const noteHrefs = new Map<string, string>()
  report.notes.forEach((note, index) => {
    if (!note.inviteKey || noteHrefs.has(note.inviteKey)) return
    noteHrefs.set(
      note.inviteKey,
      persona === null
        ? `/_/feedback/#${noteId(report.notes, index)}`
        : `/_/feedback/?note=${encodeURIComponent(note.submissionId)}`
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
    ...(["feedback", "opened", "created", "revoked"] as const).map(
      (id): [string, string, number] => [id, STATE_CARD[id]?.word ?? id, count((s) => s === id)]
    ),
  ]
  const segs = filters
    .map(
      ([id, label, n]) =>
        `<button type="button" class="fr-seg" data-filter="${id}" aria-pressed="${id === "all"}">${id === "all" ? "" : stateSwatch(id)}${esc(label)} <span class="fr-count">${n}</span></button>`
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
  const letters = Object.fromEntries(order.map((id) => [id, variantLetter(names[id] ?? id)]))
  const data = { order, names, letters, words: w, dialog: DIALOG_WORDS, states: STATE_CARD }
  const answer = String(invites.length)
  return `<section class="fr-fold fr-gen fr-inv" id="fr-invites" aria-labelledby="inv-h">
<details class="ui-expand" data-fold="invites"${open ? " open" : ""}>
  <summary class="ui-expand__trigger"><h2 id="inv-h" class="fr-h2">${w.heading}</h2><span class="fr-answer fr-count" id="fr-inv-answer">${esc(answer)}</span></summary>
  <div class="ui-expand__panel"><div class="ui-expand__content"><div class="fr-fold-body">
  <div class="fr-inv-barline" id="fr-inv-bar">
    <div class="fr-mode fr-inv-filter fr-inv-segs" id="fr-inv-filter" role="group" aria-label="Show invitations"${invites.length === 0 ? " hidden" : ""}>${segs}</div>
    <label class="fr-inv-hideswitch" id="fr-inv-hide" data-idle${invites.length === 0 ? " hidden" : ""}><input type="checkbox" id="fr-inv-hide-box">Hide dimmed</label>
    <div class="fr-inv-create" id="fr-inv-create-slot"></div>
  </div>
  <p class="fr-empty" id="fr-inv-empty"${invites.length === 0 ? "" : " hidden"}>${w.empty}</p>
  <p class="fr-empty" id="fr-inv-none" hidden>${w.none}</p>
  <ul class="fr-inv-list fr-inv-grid" id="fr-inv-list">
${rows}
  </ul>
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
  <template id="fr-inv-tpl">${renderInviteRow(blank, null)}</template>
  <script type="application/json" id="fr-inv-data">${jsonForScript(data)}</script>
  </div></div></div>
</details>
</section>`
}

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
html:not(.js) .fr-inv-barline{display:none}
.fr-inv-barline{display:flex;flex-wrap:wrap;gap:var(--space-snug) var(--space-base);align-items:center;justify-content:space-between;margin-block-end:var(--space-snug)}
.fr-inv-barline>*{flex:none;inline-size:auto;max-inline-size:100%;margin:0}
.fr-inv-barline,.fr-inv-barline .fr-button,.fr-inv-hideswitch{white-space:nowrap}
.fr-inv-segs .fr-seg{display:inline-flex;align-items:center;gap:var(--space-tight);white-space:nowrap;padding-inline:var(--space-snug)}
.fr-inv-segs .fr-seg[aria-pressed="true"] .fr-count{color:inherit}
.fr-inv-segs .fr-seg[aria-pressed="true"] .fr-sw.fr-tone{background:color-mix(in oklab,var(--on-accent) var(--tone,100%),transparent)}
.fr-inv-segs .fr-seg[aria-pressed="true"] .fr-sw.is-void{background:repeating-linear-gradient(135deg,var(--on-accent) 0 2px,transparent 2px 5px)}
.fr-inv-create:empty{display:none}
@media (max-width:47.99rem){.fr-inv-segs{flex-wrap:wrap;white-space:normal}.fr-inv-hideswitch[data-idle]{display:none}}
.fr-inv-hideswitch{display:inline-flex;align-items:center;gap:var(--space-tight);min-block-size:2.75rem;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);cursor:pointer;margin-inline-end:auto}
.fr-inv-hideswitch[data-idle]{visibility:hidden}
.fr-inv-hideswitch input{appearance:none;inline-size:2rem;block-size:1.125rem;margin:0;border-radius:var(--radius-pill);background:var(--line);position:relative;cursor:pointer;transition:background var(--motion-micro) var(--ease-out)}
.fr-inv-hideswitch input::after{content:"";position:absolute;inset-block:2px;inset-inline-start:2px;inline-size:calc(1.125rem - 4px);border-radius:50%;background:var(--paper-raised);transition:translate var(--motion-micro) var(--ease-out)}
.fr-inv-hideswitch input:checked{background:var(--ink)}
.fr-inv-hideswitch input:checked::after{translate:calc(2rem - 1.125rem) 0}
.fr-inv-hideswitch input:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.fr-inv-hideswitch:has(input:checked){color:var(--ink)}
.fr-inv-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(13.5rem,1fr));gap:var(--space-snug);padding:0;margin:0 0 var(--space-base);list-style:none}
.fr-inv-row{position:relative;display:grid;grid-template-rows:auto minmax(0,1fr) auto;gap:var(--space-tight);min-block-size:7.75rem;padding:var(--space-snug) var(--space-base) var(--space-base);box-sizing:border-box;background:var(--paper-raised);border-radius:var(--radius-panel);overflow:hidden;outline-offset:2px;transition:opacity var(--motion-micro) var(--ease-out)}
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
.fr-inv-seenote{margin:0;position:relative;grid-row:2;align-self:end}
.fr-inv-notelink,.fr-inv-href{color:var(--ink);overflow-wrap:anywhere}
.fr-inv-href{word-break:break-all;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking)}
.fr-inv-row .fr-inv-link{display:none;margin:0}
.fr-inv-row .fr-inv-tools{display:block;position:absolute;inset-inline:0;inset-block-end:0;padding:var(--space-snug) var(--space-base);background:var(--paper-raised);opacity:0;transition:opacity var(--motion-micro) var(--ease-out)}
.fr-inv-row:hover .fr-inv-tools,.fr-inv-row:focus-within .fr-inv-tools{opacity:1}
.fr-inv-row .fr-inv-actions{display:flex;gap:var(--space-tight);margin:0}
.fr-inv-row .fr-button{min-block-size:2.25rem;padding-block:0;padding-inline:var(--space-snug);font-size:var(--type-label-size)}
@media (hover:none){.fr-inv-row{grid-template-rows:auto minmax(0,1fr) auto auto}.fr-inv-row .fr-inv-tools{position:static;grid-row:4;padding:0;opacity:1}}
html:not(.js) .fr-inv-row{grid-template-rows:auto minmax(0,1fr) auto auto}
html:not(.js) .fr-inv-row .fr-inv-tools{position:static;grid-row:4;padding:0;opacity:1}
html:not(.js) .fr-inv-row .fr-inv-link{display:block}
html:not(.js) .fr-inv-row .fr-inv-actions{display:none}
.fr-gen-counts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base)}
.fr-gen-counts li{white-space:nowrap}
.fr-gen-n{font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-gen-wait{margin-inline-start:var(--space-hair)}`

/** Style: the dialog's table in four columns, from a tablet up; below it each row is stacked. */
export const invitesStyleWide = `@media (min-width:40rem){.fr-inv-dlg-in{padding:var(--space-loose)}.fr-inv-cols,.fr-inv-trow{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr) 11.5rem 2rem;gap:var(--space-tight);align-items:center}.fr-inv-cols{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}.fr-inv-trow{padding-block-end:0;border-block-end:0}.fr-inv-trow>[name="note"],.fr-inv-trow>[name="variant"],.fr-inv-trow>[name="name"],.fr-inv-trow>.fr-inv-x{grid-row:auto;grid-column:auto}}`

/** Script: create, copy and revoke an invitation. */
export const invitesScript = `// The invitations. The list and the links are already in the page; this creates, copies and
// revokes without leaving it. The rotation is the package's nextVariant, carried as source.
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
    let filter = "all"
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

    const rows = () => [...list.querySelectorAll(".fr-inv-row")]
    const matches = (row) => filter === "all" || row.dataset.status === filter
    function applyFilter() {
      const all = rows()
      let shown = 0
      let dimmed = 0
      for (const row of all) {
        const on = matches(row)
        row.classList.toggle("is-off", !on)
        if (on) shown += 1
        else dimmed += 1
      }
      // "Hide dimmed" is only offered while something is dimmed; with nothing dimmed it rests off.
      if (dimmed === 0) hideBox.checked = false
      for (const row of all) row.hidden = hideBox.checked && !matches(row)
      hideLabel.toggleAttribute("data-idle", dimmed === 0)
      const counts = { all: all.length, feedback: 0, opened: 0, created: 0, revoked: 0 }
      for (const row of all) counts[row.dataset.status] += 1
      for (const seg of filterBar.querySelectorAll(".fr-seg")) {
        seg.setAttribute("aria-pressed", String(seg.dataset.filter === filter))
        seg.querySelector(".fr-count").textContent = String(counts[seg.dataset.filter])
      }
      const line = inviteLine({ created: counts.created, opened: counts.opened, feedback: counts.feedback, revoked: counts.revoked }, W.summary)
      const head = document.getElementById("fr-inv-answer")
      if (head) head.textContent = String(all.length)
      const tile = document.querySelector("#fr-status-invitations .fr-status-text")
      if (tile) tile.textContent = line
      filterBar.hidden = all.length === 0
      hideLabel.hidden = all.length === 0
      empty.hidden = all.length !== 0
      none.hidden = all.length === 0 || shown !== 0
    }
    hideBox.addEventListener("change", applyFilter)
    filterBar.addEventListener("click", (event) => {
      const seg = event.target instanceof Element ? event.target.closest(".fr-seg") : null
      if (!seg) return
      filter = seg.dataset.filter
      applyFilter()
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
      row.dataset.variant = invite.variant
      row.classList.add("is-new")
      row.querySelector('[data-slot="name"]').textContent = invite.name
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
            filter = "all"
            addRow(invite)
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
      if (list.querySelector(".is-new")) list.querySelector(".is-new").scrollIntoView({ block: "nearest" })
      opener.focus()
    })

    function markRevoked(row) {
      const state = row.dataset.status
      if (state === "created" || state === "opened") bump(row.dataset.variant, -1)
      paintState(row, "revoked")
      const tools = row.querySelector(".fr-inv-tools")
      if (tools) tools.remove()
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
          try { ok = (await fetch("/_/api/invites/" + encodeURIComponent(row.dataset.key), { method: "DELETE" })).ok } catch {}
          if (ok) markRevoked(row)
          else { revokeButton.disabled = false; say(W.revokeFailed) }
        },
      })
    })
    paintSplit()
    applyFilter()
  }
}`
