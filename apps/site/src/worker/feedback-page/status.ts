// The status block: one line for each question. Its `new since the last visit` script is here
// too, because it writes into the status line and the heading and marks rows of the other sections.

import {
  MIN_FOR_AVERAGE,
  summariseVariants,
  type FeedbackConfig,
  type FlagId,
} from "@strm/feedback"
import type { Note, SilentSession } from "../feedback-data.ts"
import { INVITE_WORDS, STATUS_WORDS, variantName } from "../feedback-labels.ts"
import { inviteCounts, statusLines } from "../feedback-status.ts"
import type { InviteView } from "../feedback.ts"
import { deviceIcon, flagBadge, letterMark, variantLetter } from "./codes.ts"
import { esc } from "./shared.ts"

/** A short label for each tile; "People" of the sentences is "Flags" on the tile. */
const TILE_LABELS = { ...STATUS_WORDS.labels, people: "Flags" } as const

/** The environment as one key, "phone · iOS · Safari"; empty when none was shared. */
function environmentKey(env: Note["context"]["environment"]): string {
  if (env.shared !== true || !env.environment) return ""
  const e = env.environment
  return [e.deviceType, e.os, e.browser].filter((part) => part && part.trim() !== "").join(" · ")
}

function fig(big: string, small: string): string {
  return `<p class="fr-fig"><b>${big}</b><small>${esc(small)}</small></p>`
}

function cap(text: string): string {
  return `<p class="fr-tile-cap">${esc(text)}</p>`
}

function variantsTile(notes: Note[], config: FeedbackConfig): { fig: string; vis: string } {
  const v = STATUS_WORDS.variants
  if (notes.length === 0) return { fig: fig("—", ""), vis: cap(v.noNotes) }
  const summaries = summariseVariants(notes, config)
  const top = Math.max(0, ...summaries.map((s) => s.favoriteVotes))
  const leaders = summaries.filter((s) => s.favoriteVotes === top && top > 0)
  const rated = summaries.filter((s) => s.testers >= MIN_FOR_AVERAGE).length
  const five = cap(`${rated} of ${summaries.length} with five ratings`)
  const bars = summaries
    .map((s) => {
      const lead = top > 0 && s.favoriteVotes === top
      const name = variantName(s.variant)
      const h = top > 0 ? Math.round((s.favoriteVotes / top) * 100) : 0
      return `<span${lead ? ' class="is-lead"' : ""} title="${esc(`${name}: ${s.favoriteVotes} favourite ${s.favoriteVotes === 1 ? "vote" : "votes"}`)}"><b><i style="--h:${h}%"></i></b>${esc(variantLetter(name))}</span>`
    })
    .join("")
  const big =
    leaders.length === 0
      ? fig("—", v.noVotes)
      : fig(
          leaders.map((s) => letterMark(variantName(s.variant))).join(" "),
          `${top} of ${notes.length} votes${leaders.length > 1 ? " each" : ""}`
        )
  return { fig: big, vis: `<span class="fr-vbars" aria-hidden="true">${bars}</span>${five}` }
}

function flagsTile(notes: Note[]): { fig: string; vis: string } {
  const p = STATUS_WORDS.people
  if (notes.length === 0) return { fig: fig("—", ""), vis: cap(p.noNotes) }
  const tally = new Map<FlagId, number>()
  for (const note of notes)
    for (const flag of note.flags) tally.set(flag, (tally.get(flag) ?? 0) + 1)
  const flagged = notes.filter((n) => n.flags.length > 0).length
  const counts = [...tally]
    .sort((a, b) => b[1] - a[1])
    .map(([flag, n]) => `<span>${flagBadge(flag)}<span class="fr-num">${n}</span></span>`)
    .join("")
  return {
    fig: fig(String(flagged), `of ${notes.length} notes`),
    vis: counts === "" ? cap(p.noFlags) : `<span class="fr-counts">${counts}</span>`,
  }
}

function devicesTile(notes: Note[], silent: SilentSession[]): { fig: string; vis: string } {
  const d = STATUS_WORDS.devices
  if (notes.length + silent.length === 0) return { fig: fig("—", ""), vis: cap(d.noSessions) }
  const known = new Set<string>()
  const quick = new Set<string>()
  let none = 0
  for (const note of notes) {
    const key = environmentKey(note.context.environment)
    if (key === "") none += 1
    else {
      known.add(key)
      if (note.flags.includes("quick-scan")) quick.add(key)
    }
  }
  for (const session of silent) {
    const key = environmentKey(session.environment)
    if (key === "") none += 1
    else known.add(key)
  }
  if (known.size === 0) return { fig: fig("—", ""), vis: cap(d.noneRecorded) }
  const envs = [...quick]
    .map((key) => {
      const [kind = "", ...rest] = key.split(" · ")
      const icon = kind === "phone" || kind === "tablet" ? kind : "desktop"
      return `<span>${flagBadge("quick-scan")}${deviceIcon(icon, key)}<span class="fr-env-name" title="${esc(key)}">${esc(rest.join(" · "))}</span></span>`
    })
    .join("")
  const noneText =
    none > 0
      ? cap((none === 1 ? d.recordedNone.one : d.recordedNone.other).replace("{n}", String(none)))
      : ""
  return {
    fig: fig(String(known.size), known.size === 1 ? "environment" : "environments"),
    vis: `${envs === "" ? "" : `<span class="fr-envs">${envs}</span>`}${noneText}`,
  }
}

const INVITE_STATES = [
  ["feedback", "answered", "answered", "100%"],
  ["opened", "opened", "opened without a note", "56%"],
  ["created", "not opened", "not opened", "26%"],
  ["revoked", "revoked", "revoked", ""],
] as const

function invitesTile(invites: InviteView[] | null): { fig: string; vis: string } {
  if (invites === null) return { fig: fig("—", ""), vis: cap(INVITE_WORDS.unreadable) }
  const counts = inviteCounts(invites)
  if (invites.length === 0) return { fig: fig("0", "invited"), vis: cap(INVITE_WORDS.summary.none) }
  const bar = INVITE_STATES.map(
    ([key, , , t]) =>
      `<i data-inv="${key}" class="${t === "" ? "is-void" : "fr-tone"}" style="flex:${counts[key]}${t === "" ? "" : `;--tone:${t}`}"></i>`
  ).join("")
  const keys = INVITE_STATES.map(
    ([key, word, full, t]) =>
      `<span title="${esc(full)}"><i class="fr-sw${t === "" ? " is-void" : " fr-tone"}"${t === "" ? "" : ` style="--tone:${t}"`}></i><b class="fr-num" data-inv-n="${key}">${counts[key]}</b>${esc(word)}</span>`
  ).join("")
  return {
    fig: fig(`<span data-inv-total>${invites.length}</span>`, "invited"),
    vis: `<span class="fr-stack" aria-hidden="true">${bar}</span><span class="fr-keys">${keys}</span>`,
  }
}

/** The status block: five tiles, each with its label as a link when it has a target. */
export function renderStatus(
  shown: Note[],
  silent: SilentSession[],
  invites: InviteView[] | null,
  config: FeedbackConfig
): string {
  const lines = new Map(
    statusLines({ notes: shown, silent, invites, config }).map((l) => [l.id, l])
  )
  const parts: Record<string, { fig: string; vis: string }> = {
    new: {
      fig: `<p class="fr-fig"><b data-new-fig>—</b><small data-new-small>since your last visit</small></p>`,
      vis: `<p class="fr-tile-cap" data-new-cap>Counted in this browser, so it needs JavaScript.</p>`,
    },
    variants: variantsTile(shown, config),
    people: flagsTile(shown),
    devices: devicesTile(shown, silent),
    invitations: invitesTile(invites),
  }
  const tiles = [...lines.values()]
    .map((line) => {
      const label = TILE_LABELS[line.id]
      const head = line.href
        ? `<a class="fr-status-link" href="${line.href}">${esc(label)}</a>`
        : `<span class="fr-status-label">${esc(label)}</span>`
      const sentence =
        line.id === "new" ? "Counted in this browser, so it needs JavaScript." : line.text
      const part = parts[line.id] as { fig: string; vis: string }
      return `<li class="fr-tile fr-tile-${line.id}" id="fr-status-${line.id}">${head}<span class="fr-status-text fr-sr">${esc(sentence)}</span><div class="fr-tile-body" aria-hidden="true">${part.fig}<div class="fr-vis">${part.vis}</div></div></li>`
    })
    .join("\n")
  return `<section class="fr-status" aria-labelledby="status-h">
  <h2 id="status-h" class="fr-sr">${STATUS_WORDS.heading}</h2>
  <ul class="fr-status-list">
${tiles}
  </ul>
</section>`
}

/** Style: the status tiles. */
export const statusStyle = `/* The status block: five tiles in the cards' language. */
.fr-status{margin-block-end:var(--space-block)}
.fr-status-list{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:var(--space-snug)}
/* Five tiles while the room is wide enough for them (968px at 1280, the rail beside it), two under it. */
@container (max-width:55.99rem){.fr-status-list{grid-template-columns:repeat(2,minmax(0,1fr))}.fr-tile-invitations{grid-column:1/-1}}
.fr-tile{display:grid;grid-template-rows:auto 1fr;align-content:start;gap:var(--space-tight);padding:0 var(--space-base) var(--space-base);background:var(--paper-raised);border-radius:var(--radius-panel);min-inline-size:0;color:var(--ink)}
.fr-status-label,.fr-status-link{display:flex;align-items:center;min-block-size:2.75rem;margin-block-end:calc(-1 * var(--space-snug));font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute)}
.fr-status-link{inline-size:max-content;max-inline-size:100%;text-decoration:none;transition:color var(--motion-micro) var(--ease-out)}
.fr-status-link::after{content:" \\2192";white-space:pre}
.fr-status-link:hover,.fr-status-link:focus-visible{color:var(--ink)}
.fr-tile-body{display:grid;grid-template-rows:auto 1fr;gap:var(--space-tight);min-inline-size:0}
.fr-fig{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 var(--space-tight);margin:0;font-size:var(--type-title-size);line-height:1.1;font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-fig small,.fr-tile-cap{margin:0;font-size:var(--type-label-size);line-height:var(--type-label-leading);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);font-variation-settings:"MONO" var(--voice-sans),"wght" 400}
.fr-tile-variants .fr-fig .fr-letter{color:var(--accent)}
.fr-vis{display:grid;gap:var(--space-tight);align-content:end;font-size:var(--type-label-size);line-height:var(--type-label-leading);min-inline-size:0}
.fr-vbars{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:var(--space-tight);block-size:3.25rem}
.fr-vbars>span{display:grid;grid-template-rows:minmax(0,1fr) auto;justify-items:center;gap:var(--space-hair);font-size:var(--type-micro-size);line-height:var(--type-micro-leading);color:var(--ink-mute)}
.fr-vbars>span>b{display:flex;align-items:end;inline-size:100%;block-size:100%;border-block-end:2px solid var(--line)}
.fr-vbars i{display:block;inline-size:100%;block-size:var(--h);background:var(--fr-bar);border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.fr-vbars .is-lead i{background:var(--accent)}
.fr-vbars .is-lead{color:var(--ink)}
.fr-counts{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-snug);align-items:baseline}
.fr-counts>span,.fr-envs>span{display:inline-flex;gap:var(--space-tight);align-items:baseline}
.fr-envs{display:grid;gap:var(--space-hair)}
.fr-envs>span{align-items:center;min-inline-size:0}
.fr-env-name{min-inline-size:0;overflow-wrap:anywhere}
.fr-stack{display:flex;gap:2px;block-size:var(--space-snug);border-radius:var(--radius-pill);overflow:hidden}
.fr-stack>i.is-void{background:repeating-linear-gradient(135deg,var(--ink-soft) 0 2px,transparent 2px 5px)}
.fr-keys{display:flex;flex-wrap:wrap;gap:var(--space-hair) var(--space-snug);color:var(--ink-mute)}
.fr-keys>span{display:flex;gap:var(--space-tight);align-items:baseline;white-space:nowrap}
.fr-num{color:var(--ink);font-variation-settings:"MONO" var(--voice-sans),"wght" 650}`

/** Style: the new-since marks (the dot and the count in the notes heading). */
export const statusStyleNew = `.fr-new{display:inline-block;inline-size:.5rem;block-size:.5rem;margin-inline:var(--space-snug) 0;border-radius:50%;background:var(--accent);vertical-align:middle;flex:none}
.fr-new-count{color:var(--accent-text);font-variation-settings:"MONO" var(--voice-mono),"wght" 500;font-size:var(--type-label-size)}
.fr-new-count[hidden]{display:none}`

/** Style: the status block on a phone: compact, the secondary lines dropped. */
export const statusStyleNarrow = `@media (max-width:30rem){.fr-tile{padding-inline:var(--space-snug);padding-block-end:var(--space-snug)}.fr-tile-cap{display:none}.fr-vbars{block-size:2rem}.fr-fig{font-size:var(--type-body-size)}.fr-keys{gap:0 var(--space-snug)}.fr-tile-devices .fr-envs>span:nth-child(n+2){display:none}}`

/** Script: new since the last visit. */
export const statusScript = `// New since the last visit. The time lives in this browser only; nothing is recorded.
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
    const short = since === null ? null : new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Oslo", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(since))
    line.querySelector("[data-new-fig]").textContent = since === null ? "\u2014" : String(counts.notes)
    line.querySelector("[data-new-small]").textContent = since === null ? "first visit here" : (counts.notes === 1 ? "new note" : "new notes") + " since " + short
    const more = []
    if (counts.sessions > 0) more.push((counts.sessions === 1 ? fresh.sessions.one : fresh.sessions.other).replace("{n}", String(counts.sessions)))
    if (counts.invites > 0) more.push((counts.invites === 1 ? fresh.invites.one : fresh.invites.other).replace("{n}", String(counts.invites)))
    line.querySelector("[data-new-cap]").textContent = since === null ? "" : more.join(", ")
  }
  // The invitations tile follows the rows: a revoke or a new link changes the counts.
  const tile = document.getElementById("fr-status-invitations")
  const root = document.getElementById("fr-invites")
  if (tile && root && tile.querySelector("[data-inv-total]")) {
    const recount = () => {
      const counts = { feedback: 0, opened: 0, created: 0, revoked: 0 }
      let total = 0
      for (const row of root.querySelectorAll(".fr-inv-row[data-status]")) {
        if (row.dataset.status in counts) { counts[row.dataset.status] += 1; total += 1 }
      }
      tile.querySelector("[data-inv-total]").textContent = String(total)
      for (const key in counts) {
        tile.querySelector('[data-inv="' + key + '"]').style.flexGrow = String(counts[key])
        tile.querySelector('[data-inv-n="' + key + '"]').textContent = String(counts[key])
      }
    }
    new MutationObserver(recount).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-status"] })
  }
  const heading = document.getElementById("fr-notes-new")
  if (heading && newNotes.length > 0) {
    heading.textContent = " · " + fresh.heading.replace("{n}", String(newNotes.length))
    heading.hidden = false
  }
}`
