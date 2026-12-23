// The game's shared board in the panel (#317, ADR 0021): every saved time, fastest first, by
// stage, in the rows of the quiet lists. Hide takes a time off the board; it stays on record.

import type { BoardEntry, Stage } from "../board.ts"
import { shortDate } from "./codes.ts"
import { esc } from "./shared.ts"
import { freshAttr, freshKey } from "../private-fresh.ts"

const seconds = (ms: number): string => `${(ms / 1000).toFixed(1)} s`

/** Which board a time is on and the size it was set at. The times saved before the split went
 * on the narrow board with no size (Jan, 19 Dec 2026). */
const screenOf = (e: BoardEntry): string => {
  const size = e.w && e.h ? `${e.w}×${e.h}` : "size unknown"
  return `${e.screen ?? "no board"} ${size}`
}

/** The Board room's body (`null` when the board could not be read: it says so). The room is the
 *  section: no fold and no heading repeating the title; the count is in the head's line. Only
 *  the times of `stage` can be marked new, as the rail's badge counts only those (#508). */
export function renderBoard(entries: BoardEntry[] | null, stage?: Stage): string {
  if (entries === null) {
    return `<section class="fr-room fr-board">
  <p class="fr-meta">The game's board could not be read (are migrations 0004 and 0006 applied?).</p>
</section>`
  }
  if (entries.length === 0) {
    return `<section class="fr-room fr-board">
  <p class="fr-empty">No times on the board yet.</p>
</section>`
  }
  const rows = entries
    .map(
      (
        e
      ) => `<li class="fr-board-row fr-quiet-row" data-board="${e.id}"${e.hidden ? " data-hidden" : stage === undefined || e.stage === stage ? freshAttr(e.at, freshKey.board(e.id)) : ""}>
    <span class="fr-name">${esc(e.name)}</span>
    <span class="fr-board-time">${seconds(e.ms)}</span>
    <span class="fr-quiet-fav">${esc(e.stage)} · ${esc(screenOf(e))}</span>
    <span class="fr-quiet-date">${shortDate(e.at.replace(" ", "T") + "Z")}</span>
    ${e.hidden ? `<span class="fr-quiet-fav fr-board-off">hidden</span>` : `<button type="button" class="fr-button fr-quiet fr-danger-quiet fr-quiet-del" data-board-hide="${e.id}" data-label="${esc(e.name)}">Hide</button>`}
  </li>`
    )
    .join("")
  return `<section class="fr-room fr-board">
  <p class="fr-meta">Every saved time, fastest first, by stage and by board (narrow or wide screens, with the size it was played at). Hide takes one off the board and keeps it on record.</p>
  <ul class="fr-silent-list">${rows}</ul>
</section>`
}

/** Style: a row is a name, a time, the stage, the date and Hide. */
export const boardStyle = `.fr-board-row{grid-template-columns:minmax(0,1fr) auto auto auto auto;grid-template-areas:"name time fav date act"}
.fr-board-off{grid-area:act}
.fr-board-time{grid-area:time;font-variant-numeric:tabular-nums;color:var(--ink)}
.fr-board-row[data-hidden]{background:color-mix(in oklab,var(--paper-raised) 45%,transparent)}
.fr-board-row[data-hidden] .fr-name{color:var(--ink-mute);text-decoration:line-through}
@container (max-width:47.99rem){.fr-board-row{grid-template-columns:minmax(0,1fr) auto auto;grid-template-areas:"name name time" "fav date act"}.fr-board-row .fr-quiet-fav{min-inline-size:0;white-space:normal;overflow-wrap:anywhere}}`

/** Script: Hide, after the one confirm dialog. */
export const boardScript = `document.addEventListener("click", (event) => {
  const button = event.target instanceof Element ? event.target.closest("[data-board-hide]") : null
  if (!button) return
  const id = button.dataset.boardHide
  confirmAction({
    title: "Hide this time?",
    text: button.dataset.label + " goes off the game's board. The row stays on record.",
    ok: "Hide",
    run: async () => {
      button.disabled = true
      const response = await fetch("/_/api/board/" + encodeURIComponent(id), { method: "DELETE" })
      if (!response.ok) {
        button.disabled = false
        return
      }
      const row = button.closest("[data-board]")
      row?.setAttribute("data-hidden", "")
      const mark = document.createElement("span")
      mark.className = "fr-quiet-fav fr-board-off"
      mark.textContent = "hidden"
      button.replaceWith(mark)
    },
  })
})`
