// The notes: the view toggle, the pager, one card for each note with its follow-up and its
// context, and the environment line. The script is the list / one-by-one reader, with its
// scroll and glide.

import type { FeedbackConfig } from "@strm/feedback"
import type { Note } from "../feedback-data.ts"
import {
  environmentFields,
  environmentGroups,
  environmentNote,
  type SessionEnvironment,
} from "../feedback-environment.ts"
import {
  FLAG_LABELS,
  chipName,
  followupPrompt,
  personaLine,
  reasonName,
  variantName,
} from "../feedback-labels.ts"
import { deviceIcon, flagBadge, letterMark, scoreTone, shortDate } from "./codes.ts"
import { esc, formatDuration, furthestText, isoAt } from "./shared.ts"
import { freshAttr, freshKey } from "../private-fresh.ts"

export const MODE_TOGGLE = `<div class="ui-segs fr-mode" role="group" aria-label="View"><div class="ui-segs__track">
      <button type="button" class="ui-segs__item fr-seg" data-mode="list" aria-pressed="true">List</button>
      <button type="button" class="ui-segs__item fr-seg" data-mode="one" aria-pressed="false">One by one</button>
    </div>
    </div>`

export const PAGER = (total: number): string => `
<nav class="fr-pager" id="pager" aria-label="Notes">
  <button type="button" class="fr-button" data-step="-1">Previous</button>
  <p class="fr-pos" id="pos" aria-live="polite">1 / ${total}</p>
  <button type="button" class="fr-button" data-step="1">Next</button>
</nav>`

function scoreRow(label: string, value: number, max = 5): string {
  const marks = Array.from({ length: max }, (_, i) =>
    i + 1 <= value
      ? `<span class="fr-mark fr-tone" style="--tone:${scoreTone(i + 1)}"></span>`
      : `<span class="fr-mark"></span>`
  ).join("")
  return `<div class="fr-score"><dt>${esc(label)}</dt><dd><span class="fr-marks" aria-hidden="true">${marks}</span><span class="fr-num">${value}</span></dd></div>`
}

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

/** The kind of device a session ran on, for the icon: what the Worker read, else the viewport. */
function deviceKind(
  env: SessionEnvironment,
  device: "phone" | "desktop" | null
): "phone" | "tablet" | "desktop" | null {
  const read = env.environment?.deviceType
  if (read === "phone" || read === "tablet" || read === "desktop") return read
  return device
}

/** The device icon of a row; its tooltip is the environment line. Empty when nothing is known. */
export function deviceCell(env: SessionEnvironment, device: "phone" | "desktop" | null): string {
  const kind = deviceKind(env, device)
  if (!kind) return ""
  const groups = environmentGroups(env)
  const title = groups.length > 0 ? groups.join(" · ") : environmentNote(env) || kind
  return deviceIcon(kind, title)
}

export function renderNote(note: Note, id: string, config: FeedbackConfig): string {
  const c = note.context
  const switchedText =
    c.switches.length === 0
      ? "none"
      : c.switches.map((s) => `${esc(variantName(s.from))} to ${esc(variantName(s.to))}`).join(", ")
  const name = note.testerName || note.signature || "Anonymous"
  const signed =
    note.signature && note.signature !== note.testerName ? ` (signed ${esc(note.signature)})` : ""
  const favourite = esc(variantName(note.favorite))
  const reasons = note.favoriteReasons.map((r) => reasonName(config, r))
  const snippet = firstLine(note.friction)
  const { clarity, level, conviction } = note.scores
  const label = `Clarity ${clarity}, level ${level}, conviction ${conviction}, out of 5`
  const persona = esc(personaLine(config, note.persona, note.personaNote))
  const letter = letterMark(variantName(note.variantRated))
  const bar = (title: string, score: number): string =>
    `<b class="fr-tone" title="${title} ${score}" style="--s:${score};--tone:${scoreTone(score)}">${score}</b>`
  return `<article class="fr-card ui-expand" id="${esc(id)}" data-at="${esc(isoAt(note.receivedAt))}"${freshAttr(note.receivedAt, freshKey.note(note.submissionId))} data-session="${esc(note.sessionId)}" data-persona="${esc(note.persona)}" data-variant="${esc(note.variantRated)}">
  <button type="button" class="fr-row ui-expand__trigger" aria-controls="${esc(id)}-body">
    <span class="fr-note-var">${letter}</span>
    <span class="fr-row-top"><span class="fr-name">${esc(name)}</span></span>
    <span class="fr-mini" role="img" aria-label="${esc(label)}" title="${esc(label)}">${bar("Clarity", clarity)}${bar("Level", level)}${bar("Conviction", conviction)}</span>
    <span class="fr-snippet${snippet ? "" : " fr-empty"}">${snippet ? esc(snippet) : "No friction written"}</span>
    <span class="fr-note-flags">${note.flags.map(flagBadge).join("")}</span>
    <span class="fr-note-dev">${deviceCell(c.environment, c.device)}</span>
    <span class="fr-note-meta"><span class="fr-note-nums">${clarity} · ${level} · ${conviction}</span><span class="fr-note-persona">${persona}</span><span class="fr-note-date">${shortDate(note.receivedAt)}</span></span>
  </button>
  <div class="ui-expand__panel" id="${esc(id)}-body">
  <div class="ui-expand__content">
  <div class="fr-body">
    <header class="fr-card-head">
      <h3 class="fr-name-big"><span class="fr-note-var">${letter}</span>${esc(name)}<span class="fr-signed">${signed}</span></h3>
      ${shortDate(note.receivedAt)}
    </header>
    ${note.friction ? `<p class="fr-comment fr-friction">${esc(note.friction)}</p>` : `<p class="fr-empty">No friction written.</p>`}
    ${note.flags.length ? `<p class="fr-flags" aria-label="Flags">${note.flags.map((flag) => `<span class="fr-flag" data-flag="${esc(flag)}">${flagBadge(flag)}<span>${esc(FLAG_LABELS[flag])}</span></span>`).join("")}</p>` : ""}
    <p class="fr-facts"><span>Persona <strong>${persona}</strong></span><span>Favourite <strong>${favourite}</strong>${reasons.length ? ` · ${esc(reasons.join(", "))}` : ""}</span></p>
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
      <button type="button" class="fr-button fr-quiet fr-danger-quiet" data-delete="${esc(note.sessionId)}" data-label="${esc(name)}">Delete session</button>
    </footer>
  </div>
  </div>
  </div>
</article>`
}

/** The full fields in the context list. The Device row above stays: it is the viewport. */
function envFields(env: SessionEnvironment): string {
  return environmentFields(env)
    .map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`)
    .join("")
}

/** Style: the heading row of the notes. */
export const notesStyleHead = `.fr-notes-head{display:flex;flex-wrap:wrap;gap:var(--space-snug);align-items:center;justify-content:space-between;margin-block-end:var(--space-snug)}
.fr-notes-head .fr-h2{margin-block-end:0}`

/** Style: a note's row, the open note, the one-by-one reader, the pager, the scores and the context. */
export const notesStyleCards = `.fr-card{background:var(--paper-raised);border-radius:var(--radius-panel);margin-block-end:var(--space-hair);overflow:hidden}
.fr-notes[data-mode="one"]>.fr-card{margin-block-end:var(--space-snug)}
.fr-card.is-open{box-shadow:var(--shadow-raised)}
/* A row is one line of 44px: chevron, letter, name, three bars, the friction, flags, device, and the facts that come on hover. */
.fr-row{font:inherit;font-variation-settings:inherit;text-align:start;inline-size:100%;box-sizing:border-box;display:grid;grid-template-columns:auto 2.25rem 10rem auto minmax(0,1fr) auto 1rem auto;grid-template-areas:"chev var name scores snip flags dev meta";align-items:center;gap:var(--space-hair) var(--space-snug);padding:var(--space-tight) var(--space-base);border:0;background:transparent;color:var(--ink);cursor:pointer;block-size:2.75rem}
.fr-row::before{grid-area:chev;align-self:center}
.fr-row:hover{background:color-mix(in oklab,var(--paper) 40%,var(--paper-raised))}
.fr-row[aria-expanded="true"]{cursor:default;background:transparent}
.fr-note-var{grid-area:var;font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-row-top{grid-area:name;display:flex;align-items:baseline;min-inline-size:0}
.fr-name{font-variation-settings:"MONO" var(--voice-sans),"wght" 650;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-inline-size:0}
.fr-mini{grid-area:scores;display:inline-flex;align-items:end;gap:2px;block-size:1.25rem;border-block-end:2px solid var(--line);transition:opacity var(--motion-micro) var(--ease-out),visibility var(--motion-micro) var(--ease-out)}
.fr-mini b{inline-size:.5rem;block-size:calc(var(--s) * 20%);font-size:0;border-radius:var(--radius-mark) var(--radius-mark) 0 0}
.fr-snippet{grid-area:snip;min-inline-size:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--ink)}
.fr-snippet.fr-empty{color:var(--ink-mute)}
.fr-note-flags{grid-area:flags;display:inline-flex;gap:var(--space-hair);justify-content:flex-end;transition:opacity var(--motion-micro) var(--ease-out),visibility var(--motion-micro) var(--ease-out)}
.fr-note-dev{grid-area:dev;display:inline-flex;inline-size:1rem}
.fr-note-meta{grid-area:meta;display:inline-flex;gap:var(--space-snug);align-items:baseline;white-space:nowrap;overflow:hidden;max-inline-size:0;opacity:0;font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);transition:max-inline-size var(--motion-enter) var(--ease-out),opacity var(--motion-micro) var(--ease-out)}
.fr-note-nums{font-variation-settings:"MONO" var(--voice-mono),"wght" 500}
@media (hover:hover){.fr-row:hover .fr-note-meta,.fr-row:focus-visible .fr-note-meta{max-inline-size:26rem;opacity:1}}
@media (hover:none){.fr-note-meta{max-inline-size:26rem;opacity:1}}
/* An open note: the head keeps the letter, the name and the date. The body says the rest. */
.fr-row[aria-expanded="true"] .fr-note-meta{max-inline-size:26rem;opacity:1}
.fr-row[aria-expanded="true"] :is(.fr-note-nums,.fr-note-persona,.fr-snippet){display:none}
.fr-row[aria-expanded="true"] :is(.fr-mini,.fr-note-flags){opacity:0;visibility:hidden}
@container (max-width:47.99rem){
  .fr-row{block-size:auto;min-block-size:2.75rem;grid-template-columns:auto 2.25rem minmax(0,1fr) auto auto 1rem;grid-template-areas:"chev var name scores flags dev" "chev snip snip snip snip snip"}
  .fr-note-meta{display:none}
  .fr-row[aria-expanded="true"] .fr-note-meta{display:inline-flex;grid-area:snip}
}
.fr-body{display:grid;gap:var(--space-base);padding:0 var(--space-loose) var(--space-loose)}
.fr-name-big{font-size:var(--type-lead-size);line-height:1.25;font-variation-settings:"MONO" var(--voice-sans),"wght" 650;overflow-wrap:anywhere}
.fr-name-big .fr-note-var{color:var(--ink-mute);margin-inline-end:var(--space-snug)}
.fr-card-head{display:none}
.fr-card-head time{font-size:var(--type-label-size);color:var(--ink-mute)}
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
.fr-mark.fr-tone{background:color-mix(in oklab,var(--fr-scale) var(--tone,100%),var(--fr-scale-0))}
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
html:not(.js) .fr-note-meta{display:inline-flex;max-inline-size:26rem;opacity:1}
@container (max-width:47.99rem){html:not(.js) .fr-card-head{display:flex;flex-wrap:wrap;gap:var(--space-tight) var(--space-base);align-items:baseline;justify-content:space-between;padding-block-start:var(--space-base)}}`

/** Style: flags in a note, its friction and its follow-up. */
export const notesStyleDetail = `.fr-flags{display:flex;flex-wrap:wrap;gap:var(--space-snug) var(--space-base)}
.fr-flags .fr-flag{display:inline-flex;gap:var(--space-tight);align-items:baseline;white-space:nowrap;font-size:var(--type-label-size);line-height:1.6;color:var(--fr-warn-text)}
.fr-friction{font-size:var(--type-lead-size);line-height:1.35}
.fr-followup{display:grid;gap:var(--space-tight);padding:var(--space-snug) var(--space-base);border:1px dashed var(--line);border-radius:var(--radius-mark)}`

/** Style: the space above the notes heading. */
export const notesStyleSpacing = `.fr-notes-head{margin-block-start:var(--space-block)}`

/** Script: the notes, as a list or one by one, with the pager, the glide and the scroll. */
export const notesScript = `const notes = document.getElementById("notes")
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
  // The frame's sticky top bar on a phone (0 where it is not drawn): a step lands the notes below it.
  const barGap = () => { const bar = document.querySelector(".pf-bar"); return bar ? bar.getBoundingClientRect().height : 0 }
  // Where the page may sit once the notes are at the new height and the spacer is gone.
  function scrollTarget(locked, to) {
    const rect = notes.getBoundingClientRect()
    const startY = window.scrollY
    const spacer = document.getElementById("fr-scroll-hold")
    const spacerNow = spacer ? spacer.getBoundingClientRect().height : 0
    const finalHeight = document.documentElement.scrollHeight - locked + to - spacerNow
    const max = Math.max(0, finalHeight - window.innerHeight)
    const gap = barGap()
    const docTop = Math.max(0, rect.top + startY - gap)
    if (rect.top >= gap - 1) return { startY, target: Math.min(startY, max) }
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
    const gap = barGap()
    const docTop = Math.max(0, rect.top + window.scrollY - gap)
    if (rect.top < gap - 1) pinScroll(Math.min(docTop, max))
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
          const bar = barGap()
          const docTop = Math.max(0, rect.top + window.scrollY - bar)
          if (rect.top < bar - 1) pinScroll(Math.min(docTop, max))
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
}`
