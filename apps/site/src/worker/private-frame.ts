// The frame of /_/ (#496): one HTML document for every page the Worker draws under the private
// part. A rail on the left on a desktop (the nav, the foot), a top bar with a Menu on a phone
// (the same nav as a sheet, a `ui-overlay` dialog). The markup is lib/private-shell.ts (shared
// with the Astro pages of the lab and /ui); the layout is styles/private-frame.css, appended to
// /_/app.css by the build and linked here. This file is the document around them.
//
// The head of every room is drawn here, never by the room: the breadcrumb, the title, then
// (when the room gives them) its actions at the end of the title's row and one line under it.
// A room's body starts at the same place on every page, and shares the head's left edge.
//
// Without JavaScript: the rail is plain links (on a phone it is below the content, and the Menu
// is a link to it), planned rooms stay hidden, the theme follows the system.

import { APP_CSS_PATH, type Room } from "../lib/private-rooms.ts"
import {
  THEME_KEY,
  esc,
  frameScript,
  headScript,
  renderBar,
  renderCrumbs,
  renderFreshData,
  renderRail,
  renderSheet,
  renderSkip,
  type Fresh,
  type Prefix,
} from "../lib/private-shell.ts"

export { PLANNED_KEY, THEME_KEY, type Fresh } from "../lib/private-shell.ts"

export interface FrameOptions {
  url: URL
  /** The room this page is; null for a page that is no room. */
  room: Room | null
  /** The page's h1 (and the document title). */
  title: string
  /** The main column, below the head. */
  body: string
  /** The line under the title: what was read, and when. HTML, already escaped by the caller. */
  meta?: string
  /** The room's own actions (an export, a create button), at the end of the title's row. HTML,
   *  already escaped by the caller. */
  tools?: string
  /** A page's own CSS, after the frame's. */
  style?: string
  /** A page's own script, at the end of the body. */
  script?: string
  /** Href of the built strm-ui stylesheet, when the Worker found it. */
  stylesheet: string | null
  /** What the rail's badges count (#545); none: no badges. */
  fresh?: Fresh | undefined
  /** True when the request came through Cloudflare Access: only then is Sign out drawn. */
  signOut?: boolean
  /** The prefix a built page's path gets on this stage (`privatePrefix`). */
  prefix?: Prefix
}

/** The whole document of a private page. */
export function renderFrame(options: FrameOptions): string {
  const { room, prefix = "" } = options
  const link = options.stylesheet ? `<link rel="stylesheet" href="${esc(options.stylesheet)}">` : ""
  const app = `<link rel="stylesheet" href="${APP_CSS_PATH}">`
  const where = room?.title ?? options.title
  const shell = { room, signOut: options.signOut, prefix }
  return `<!doctype html>
<html lang="en" class="pf-doc">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${esc(options.title)} · Private · strm.dev</title>
<script>${headScript(THEME_KEY)}</script>
${link}
${app}
${options.style ? `<style>${options.style}</style>` : ""}
</head>
<body>
${renderSkip("main")}
<div class="pf">
${renderBar(where)}
<main class="pf-main" id="main" tabindex="-1">
<header class="pf-head">
${renderCrumbs(room, options.title)}
<div class="pf-head__row"><h1 class="pf-title">${esc(options.title)}</h1>${options.tools ? `<div class="pf-head__tools">${options.tools}</div>` : ""}</div>${options.meta ? `\n<p class="pf-head__meta">${options.meta}</p>` : ""}
</header>
${options.body}
</main>
${renderRail(shell)}
</div>
${renderSheet()}
${renderFreshData(options.fresh, room)}
<script>${frameScript(THEME_KEY)}</script>
${options.script ? `<script>${options.script}</script>` : ""}
</body>
</html>
`
}
