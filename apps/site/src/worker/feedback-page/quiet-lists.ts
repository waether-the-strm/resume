// The two quiet lists at the foot: sessions that sent no note, and the first form's notes.
// Each is a list of rows of the notes' grid (44px), folded as before.

import type { LegacyNote, SilentSession } from "../feedback-data.ts"
import { variantName } from "../feedback-labels.ts"
import { deviceIcon, scoreTone, shortDate, variantLetter } from "./codes.ts"
import { deviceCell } from "./notes.ts"
import { esc, furthestText, isoAt } from "./shared.ts"
import { freshAttr, freshKey } from "../private-fresh.ts"

const SCALES_OF_THE_FIRST_FORM = "scales of the first form"

export function renderLegacy(legacy: LegacyNote[]): string {
  if (legacy.length === 0) return ""
  const rows = legacy
    .map((n) => {
      const name = n.testerName || n.signature || "Anonymous"
      const pairs: [string, number][] = [
        ["Visuals", n.scores.visuals],
        ["Clarity", n.scores.clarity],
        ["Tone", n.scores.tone],
      ]
      const label = `${pairs.map(([word, score]) => `${word} ${score}`).join(", ")} (${SCALES_OF_THE_FIRST_FORM})`
      const bars = pairs
        .map(
          ([word, score]) =>
            `<b class="fr-tone" title="${word} ${score}" style="--s:${score};--tone:${scoreTone(score)}">${score}</b>`
        )
        .join("")
      const saw = variantName(n.copy)
      return `<li class="fr-legacy-row fr-quiet-row" data-session="${esc(n.sessionId)}">
    <span class="fr-note-var"><span class="fr-letter" title="${esc(`Saw variant: ${saw}`)}">${esc(variantLetter(saw))}</span></span>
    <span class="fr-name">${esc(name)}</span>
    <span class="fr-mini" role="img" aria-label="${esc(label)}" title="${esc(label)}">${bars}</span>
    <span class="fr-snippet fr-legacy-text${n.comment ? "" : " is-quiet"}">${n.comment ? esc(n.comment) : "No comment"}</span>
    <span class="fr-quiet-fav" title="${esc(`Favourite: ${variantName(n.favorite)}`)}">Favourite <b>${esc(variantLetter(variantName(n.favorite)))}</b></span>
    <span class="fr-note-dev">${n.device ? deviceIcon(n.device, n.device) : ""}</span>
    <span class="fr-quiet-date">${shortDate(n.receivedAt)}</span>
    <button class="fr-button fr-quiet fr-danger-quiet fr-quiet-del" data-delete="${esc(n.sessionId)}" data-label="${esc(name)}">Delete</button>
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

export function renderSilent(silent: SilentSession[], open = false): string {
  if (silent.length === 0) return ""
  const rows = silent
    .map((s) => {
      const label = s.testerName || "Unnamed"
      return `<li class="fr-silent-row fr-quiet-row"${isoAt(s.startedAt) ? ` data-at="${isoAt(s.startedAt)}"` : ""}${freshAttr(s.startedAt, freshKey.session(s.sessionId))} data-session="${esc(s.sessionId)}">
    <span class="fr-silent-main"><span class="fr-name fr-silent-name${s.testerName ? "" : " is-quiet"}">${esc(label)}</span></span>
    <span class="fr-snippet is-quiet">${esc(furthestText(s.furthest))}</span>
    <span class="fr-note-dev">${deviceCell(s.environment, s.device)}</span>
    <span class="fr-quiet-date">${shortDate(s.startedAt)}</span>
    <button class="fr-button fr-quiet fr-danger-quiet fr-quiet-del" data-delete="${esc(s.sessionId)}" data-label="${esc(label)}">Delete</button>
  </li>`
    })
    .join("")
  return `<section class="fr-silent" aria-labelledby="silent-h">
  <details class="ui-expand"${open ? " open" : ""}>
    <summary class="ui-expand__trigger" id="silent-h">${silent.length} ${silent.length === 1 ? "session" : "sessions"} without a note</summary>
    <div class="ui-expand__panel"><div class="ui-expand__content">
    <ul class="fr-silent-list">${rows}</ul>
    </div></div>
  </details>
</section>`
}

/** Style: sessions without a note, and the rows both lists share. */
export const quietListsStyleSilent = `.fr-silent{color:var(--ink-mute)}
.fr-silent-list{display:grid;gap:var(--space-hair);padding-block-start:var(--space-tight)}
.fr-quiet-row{display:grid;grid-template-columns:.45em 2.25rem 10rem calc(1.5rem + 4px) minmax(0,1fr) auto 1rem auto auto;grid-template-areas:". var name scores snip fav dev date act";align-items:center;gap:var(--space-hair) var(--space-snug);padding:var(--space-hair) var(--space-base);box-sizing:border-box;block-size:2.75rem;background:var(--paper-raised);border-radius:var(--radius-panel);color:var(--ink)}
.fr-quiet-row>.fr-name,.fr-quiet-row .fr-silent-name,.fr-quiet-row>.fr-note-var{color:var(--ink)}
.fr-quiet-row .fr-silent-name.is-quiet,.fr-quiet-row>.fr-snippet.is-quiet{color:var(--ink-mute)}
.fr-silent-main{grid-area:name;display:flex;align-items:baseline;min-inline-size:0}
.fr-quiet-row>.fr-name{grid-area:name}
.fr-quiet-fav,.fr-quiet-date{font-size:var(--type-label-size);letter-spacing:var(--type-label-tracking);color:var(--ink-mute);white-space:nowrap}
.fr-quiet-fav{grid-area:fav}
.fr-quiet-fav b{color:var(--ink);font-variation-settings:"MONO" var(--voice-sans),"wght" 650}
.fr-quiet-date{grid-area:date}
.fr-button.fr-quiet-del{grid-area:act;min-block-size:2.25rem;min-inline-size:0;padding-block:0;padding-inline:var(--space-snug);font-size:var(--type-label-size);transition:opacity var(--motion-micro) var(--ease-out),color var(--motion-micro) var(--ease-out),background-color var(--motion-micro) var(--ease-out),border-color var(--motion-micro) var(--ease-out)}
@media (hover:hover){.fr-quiet-row>.fr-quiet-del{opacity:0}.fr-quiet-row:hover>.fr-quiet-del,.fr-quiet-row:focus-within>.fr-quiet-del{opacity:1}}
@container (max-width:47.99rem){.fr-quiet-row{block-size:auto;min-block-size:2.75rem;grid-template-columns:2.25rem minmax(0,1fr) auto auto auto;grid-template-areas:"var name scores dev act" "var snip snip fav date"}.fr-quiet-date{justify-self:end}}`

/** Style: the first form's notes. */
export const quietListsStyleLegacy = `.fr-legacy-text{overflow-wrap:anywhere}`
