// A room that is not built yet (`soon`, `planned`): the frame, the room's title, what will be
// here and where it is tracked (#496). Nothing here is invented: the line and the reference come
// from the model.

import { refLinks, type Room } from "../lib/private-rooms.ts"
import { esc } from "./feedback-page/shared.ts"

export function renderPlaceholder(room: Room): string {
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
  return `<p class="pf-meta">${mark}<span>Not built yet.</span></p>
<p class="pf-lead">${esc(room.line)}</p>
${tracked ? `<p class="pf-meta">Tracked in ${tracked}</p>` : ""}`
}
