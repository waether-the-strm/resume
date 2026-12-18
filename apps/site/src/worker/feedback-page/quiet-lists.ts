// The two quiet lists at the foot: sessions that sent no note, and the first form's notes.

import type { LegacyNote, SilentSession } from "../feedback-data.ts"
import { variantName } from "../feedback-labels.ts"
import { envLine } from "./notes.ts"
import { esc, formatDate, furthestText, isoAt } from "./shared.ts"

export function renderLegacy(legacy: LegacyNote[]): string {
  if (legacy.length === 0) return ""
  const rows = legacy
    .map((n) => {
      const name = n.testerName || n.signature || "Anonymous"
      return `<li class="fr-legacy-row" data-session="${esc(n.sessionId)}">
    <span class="fr-legacy-top"><span class="fr-name">${esc(name)}</span> <span class="fr-meta">${esc(formatDate(n.receivedAt))}</span></span>
    <span class="fr-row-meta"><span class="fr-tag">Visuals ${n.scores.visuals} · Clarity ${n.scores.clarity} · Tone ${n.scores.tone}</span><span class="fr-tag">Favourite ${esc(variantName(n.favorite))}</span><span class="fr-tag">Saw ${esc(variantName(n.copy))}</span></span>
    <span class="fr-legacy-text">${n.comment ? esc(n.comment) : '<span class="fr-empty">No comment</span>'}</span>
    <button class="fr-button fr-quiet fr-danger-quiet" data-delete="${esc(n.sessionId)}" data-label="${esc(name)}">Delete</button>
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

export function renderSilent(silent: SilentSession[]): string {
  if (silent.length === 0) return ""
  const rows = silent
    .map((s) => {
      const label = s.testerName || "Unnamed"
      return `<li class="fr-silent-row"${isoAt(s.startedAt) ? ` data-at="${isoAt(s.startedAt)}"` : ""} data-session="${esc(s.sessionId)}">
    <span class="fr-silent-main"><span class="fr-silent-name">${esc(label)}</span> <span class="fr-meta">${esc(formatDate(s.startedAt))}</span></span>
    <span class="fr-meta">${esc(furthestText(s.furthest))}${s.device ? `, ${s.device}` : ""}</span>
    ${envLine(s.environment)}
    <button class="fr-button fr-quiet fr-danger-quiet" data-delete="${esc(s.sessionId)}" data-label="${esc(label)}">Delete</button>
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

/** Style: sessions without a note. */
export const quietListsStyleSilent = `.fr-silent{color:var(--ink-mute)}
.fr-silent-list{display:grid;gap:var(--space-tight);padding-block-start:var(--space-tight)}
.fr-silent-row{display:grid;grid-template-columns:1fr auto;gap:var(--space-tight) var(--space-base);align-items:center;padding-block:var(--space-tight);border-block-end:1px solid var(--line)}
.fr-silent-row .fr-meta:nth-child(2){grid-column:1}
.fr-silent-row .fr-button{grid-row:1 / span 3;grid-column:2}`

/** Style: the first form's notes. */
export const quietListsStyleLegacy = `.fr-legacy-row{display:grid;grid-template-columns:1fr auto;gap:var(--space-tight) var(--space-base);align-items:start;padding-block:var(--space-snug);border-block-end:1px solid var(--line)}
.fr-legacy-row>*{grid-column:1}
.fr-legacy-row .fr-button{grid-row:1 / span 3;grid-column:2}
.fr-legacy-text{color:var(--ink);overflow-wrap:anywhere}`
