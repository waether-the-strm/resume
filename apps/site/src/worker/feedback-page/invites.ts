// The invitations: who has a link, who opened it, who answered. The list and each link are
// plain HTML; the script creates, copies and revokes.

import { nextVariant, type FeedbackConfig } from "@strm/feedback"
import type { FeedbackReport } from "../feedback-data.ts"
import { INVITE_WORDS, variantName } from "../feedback-labels.ts"
import { inviteCounts, inviteLine } from "../feedback-status.ts"
import type { InviteView } from "../feedback.ts"
import type { Invite } from "../invites.ts"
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
      <button type="button" class="fr-button fr-quiet fr-danger-quiet" data-revoke data-label="${esc(invite.name)}" aria-label="${w.revoke} the link for ${esc(invite.name)}">${w.revoke}</button>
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
}`
