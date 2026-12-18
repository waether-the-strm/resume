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
  const data = { order, names, letters, words: w, states: STATE_CARD }
  const answer = String(invites.length)
  return `<section class="fr-fold fr-gen fr-inv" id="fr-invites" aria-labelledby="inv-h">
<details class="ui-expand" data-fold="invites">
  <summary class="ui-expand__trigger"><h2 id="inv-h" class="fr-h2">${w.heading}</h2><span class="fr-answer" id="fr-inv-answer">${esc(answer)}</span></summary>
  <div class="ui-expand__panel"><div class="ui-expand__content"><div class="fr-fold-body">
  <div class="fr-inv-barline" id="fr-inv-bar"${invites.length === 0 ? " hidden" : ""}>
    <div class="fr-mode fr-inv-filter fr-inv-segs" id="fr-inv-filter" role="group" aria-label="Show invitations">${segs}</div>
    <label class="fr-inv-hideswitch" id="fr-inv-hide" data-idle><input type="checkbox" id="fr-inv-hide-box">Hide dimmed</label>
    <div class="fr-inv-create" id="fr-inv-create-slot"></div>
  </div>
  <p class="fr-empty" id="fr-inv-empty"${invites.length === 0 ? "" : " hidden"}>${w.empty}</p>
  <p class="fr-empty" id="fr-inv-none" hidden>${w.none}</p>
  <ul class="fr-inv-list fr-inv-grid" id="fr-inv-list">
${rows}
  </ul>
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
  <template id="fr-inv-tpl">${renderInviteRow(blank, null)}</template>
  <script type="application/json" id="fr-inv-data">${jsonForScript(data)}</script>
  </div></div></div>
</details>
</section>`
}

/** Style: the invitations list and its form. */
export const invitesStyle = `.fr-inv-form{display:grid;gap:var(--space-snug)}
.fr-inv-field:last-child::before{content:"";display:none}
.fr-inv-field{display:grid;gap:var(--space-hair);justify-items:start}
.fr-inv-field .fr-input{inline-size:100%;flex:none}
.fr-inv-field .fr-button{inline-size:auto}
.fr-inv-err{color:var(--fr-danger-text)}
.fr-inv [aria-invalid="true"]{border-color:var(--ink);border-width:2px}
.fr-inv-out{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows var(--expand-open) var(--ease-out),opacity var(--expand-open) var(--ease-out)}
.fr-inv-out.is-on{grid-template-rows:1fr;opacity:1}
.fr-inv-out-in{min-block-size:0;overflow:hidden;display:grid;gap:var(--space-tight);padding:var(--space-hair)}
.fr-inv [hidden]{display:none}
html:not(.js) .fr-inv-barline,html:not(.js) .fr-inv-form,html:not(.js) .fr-inv-out{display:none}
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
.fr-gen-label{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-gen-row{display:flex;flex-wrap:wrap;gap:var(--space-snug)}
.fr-gen-counts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base)}
.fr-gen-counts li{white-space:nowrap}
.fr-gen-n{font-variation-settings:"MONO" var(--voice-mono),"wght" 650}
.fr-gen-wait{margin-inline-start:var(--space-hair)}`

/** Style: the form's four columns on a wide screen. */
export const invitesStyleWide = `@media (min-width:48rem){.fr-inv-form{grid-template-columns:minmax(0,1fr) minmax(0,1.6fr) minmax(0,1fr) auto;align-items:start;gap:var(--space-base)}.fr-inv-field:last-child::before{display:block;block-size:var(--type-label-leading);margin-block-end:var(--space-hair)}}`

/** Script: create, copy and revoke an invitation. */
export const invitesScript = `// The invitations. The list and the links are already in the page; this creates, copies and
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
    const bar = document.getElementById("fr-inv-bar")
    const hideLabel = document.getElementById("fr-inv-hide")
    const hideBox = document.getElementById("fr-inv-hide-box")
    const empty = document.getElementById("fr-inv-empty")
    const none = document.getElementById("fr-inv-none")
    const nextNode = document.getElementById("fr-inv-next")
    const countNodes = [...document.querySelectorAll("#fr-inv-counts li")]
    const fields = { name: nameField, note: noteField, variant: variantField }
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
      variantField.options[0].textContent = W.autoPrefix + name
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
      bar.hidden = all.length === 0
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
          try { ok = (await fetch("/api/invites/" + encodeURIComponent(row.dataset.key), { method: "DELETE" })).ok } catch {}
          if (ok) markRevoked(row)
          else { revokeButton.disabled = false; say(W.revokeFailed) }
        },
      })
    })
    paintSplit()
    applyFilter()
  }
}`
