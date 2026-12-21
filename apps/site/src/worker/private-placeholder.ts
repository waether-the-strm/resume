// A room that is not built yet (`soon`, `planned`): the frame, the room's title, what will be
// here, a sketch of its layout and where it is tracked (#496). The status, "Not built yet." and
// where it is tracked are the head's line (`placeholderMeta`, the frame's `meta`); the body
// (`renderPlaceholder`) is the room's line, what will be here and the sketch. Nothing here is invented: the
// line, the items, the sketch and the reference come from the model (lib/private-rooms.ts).
// The sketch is drawn empty: every value is "–", the rows are skeleton bars.

import { refLinks, type Room } from "../lib/private-rooms.ts"
import { esc } from "./feedback-page/shared.ts"

/** The few rules of the sketch, passed to the frame as the page's own style. Tokens only. */
export const PLACEHOLDER_STYLE = `
.ph-will { margin: 0 0 var(--space-block); padding-inline-start: 1.25rem; max-inline-size: 40rem; }
.ph-will li { margin-block-end: var(--space-tight); line-height: var(--type-body-leading); }
.ph-sketch { display: grid; gap: var(--space-base); margin: 0 0 var(--space-block); padding: var(--space-base); border: 1px dashed var(--line); border-radius: var(--radius-panel); }
.ph-sketch .pf-meta, .ph-sketch .pf-tiles { margin: 0; }
.ph-sketch .ui-stat { border: 1px dashed var(--line); background: transparent; }
.ph-table { inline-size: 100%; border-collapse: collapse; }
.ph-table th { padding: var(--space-snug) var(--space-snug) var(--space-snug) 0; text-align: start; font-size: var(--type-label-size); font-weight: 600; letter-spacing: var(--type-label-tracking); color: var(--ink-mute); border-block-end: 1px solid var(--line); }
.ph-table td { padding: var(--space-snug) var(--space-snug) var(--space-snug) 0; border-block-end: 1px solid var(--line); }
.ph-bar { display: block; block-size: 0.75rem; max-inline-size: 100%; border-radius: var(--radius-control); background: var(--line); transition: background-color var(--motion-micro) var(--ease-out); }
.ph-table tr:nth-child(2) .ph-bar { inline-size: 70%; }
.ph-table tr:nth-child(3) .ph-bar { inline-size: 55%; }
.ph-table tr:nth-child(1) .ph-bar { inline-size: 85%; }
`

function sketch(room: Room): string {
  const { stats = [], columns = [] } = room.sketch ?? {}
  if (!stats.length && !columns.length) return ""
  // A sketch tile in the tiles' order: what it will count as the label on top, then an empty
  // figure.
  const tiles = stats.length
    ? `<ul class="pf-tiles">${stats
        .map(
          (line) =>
            `<li><div class="ui-stat"><span class="ui-stat__room">${esc(line)}</span><span class="ui-stat__value">–</span></div></li>`
        )
        .join("")}</ul>`
    : ""
  const rows = [0, 1, 2]
    .map(
      () =>
        `<tr>${columns.map(() => `<td><span class="ph-bar" aria-hidden="true"></span></td>`).join("")}</tr>`
    )
    .join("")
  const table = columns.length
    ? `<table class="ph-table"><thead><tr>${columns.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead><tbody aria-hidden="true">${rows}</tbody></table>`
    : ""
  return `<section class="ph-sketch" aria-labelledby="ph-sketch-h">
<p class="pf-meta"><span class="ui-tag ui-tag--planned">sketch, no data</span><strong id="ph-sketch-h" class="pf-sketch-title">Sketch: ${esc(room.title)}</strong></p>
${tiles}${table}
</section>`
}

/** The head's line of a placeholder room: its status, that it is not built, where it is tracked.
 *  HTML, escaped here; `worker/private.ts` passes it to the frame as `meta`. */
export function placeholderMeta(room: Room): string {
  const mark =
    room.status === "planned"
      ? `<span class="ui-tag ui-tag--planned">planned</span>`
      : `<span class="ui-tag">soon</span>`
  const tracked = room.ref
    ? refLinks(room.ref)
        .map((r) =>
          r.url ? `<a href="${esc(r.url)}" rel="noreferrer">${esc(r.text)}</a>` : esc(r.text)
        )
        .join(", ")
    : ""
  return `${mark} Not built yet.${tracked ? ` Tracked in ${tracked}.` : ""}`
}

/** The body of a placeholder room: the room's line, what will be here, the sketch. */
export function renderPlaceholder(room: Room): string {
  const will = room.will?.length
    ? `<h2 class="pf-h2">What will be here</h2>
<ul class="ph-will">${room.will.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`
    : ""
  return `<p class="pf-lead">${esc(room.line)}</p>
${will}
${sketch(room)}`
}
