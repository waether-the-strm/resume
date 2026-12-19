// The private part of the site, /_/ (ADR 0022): Jan's panels and the pages that are on
// production but not yet public. Everything under it passes the one gate (`authorize`, Cloudflare
// Access on strm.dev, the panel's password on previews) before anything else is looked at, so
// an outsider learns nothing, not even which addresses exist.
//
//   /_/                 the index: what is here
//   /_/feedback/        the feedback panel (was /_feedback-review)
//   /_/api/...          the panel's API (feedback.ts, board.ts)

import { authorize, type AuthOptions, type FeedbackAuthEnv } from "./feedback-auth.ts"

export const PRIVATE_ROOT = "/_/"
const LEGACY_PANEL = "/_feedback-review"

/** The rooms of /_/, in the order the index lists them. A new private page adds a row. */
export const ROOMS: ReadonlyArray<{ href: string; title: string; line: string }> = [
  {
    href: "/_/feedback/",
    title: "Feedback",
    line: "Testers' notes, invitations, the game's board.",
  },
]

/** True for the addresses this module answers itself: the index, `/_` and the old panel. */
export function isPrivateIndexPath(pathname: string): boolean {
  return (
    pathname === "/_" ||
    pathname === PRIVATE_ROOT ||
    pathname === "/_/feedback" ||
    pathname === LEGACY_PANEL
  )
}

export async function handlePrivateIndex(
  request: Request,
  env: FeedbackAuthEnv,
  options: AuthOptions = {}
): Promise<Response> {
  const url = new URL(request.url)
  // The old address keeps working for links in old mails; it reveals nothing, so no gate.
  if (url.pathname === LEGACY_PANEL) {
    return redirect(new URL(`/_/feedback/${url.search}`, url))
  }
  const denied = await authorize(request, env, options)
  if (denied) return priv(denied)
  if (url.pathname === "/_" || url.pathname === "/_/feedback") {
    return redirect(new URL(`${url.pathname}/${url.search}`, url))
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    return priv(new Response(null, { status: 405, headers: { allow: "GET, HEAD" } }))
  }
  return priv(
    new Response(renderIndex(), { headers: { "content-type": "text/html; charset=utf-8" } })
  )
}

function redirect(to: URL): Response {
  return priv(new Response(null, { status: 301, headers: { location: to.toString() } }))
}

/** Never cached by anyone else, never indexed, never framed. */
function priv(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set("cache-control", "private, no-store")
  headers.set("x-robots-tag", "noindex, nofollow")
  headers.set("x-frame-options", "DENY")
  headers.set("referrer-policy", "no-referrer")
  return new Response(response.body, { status: response.status, headers })
}

function renderIndex(): string {
  const rows = ROOMS.map(
    (room) => `<li><a href="${room.href}">${room.title}</a><p>${room.line}</p></li>`
  ).join("")
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Private · strm.dev</title>
<style>
  :root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif; }
  body { max-width: 40rem; margin: 0 auto; padding: 4rem 1.5rem; }
  h1 { font-size: 0.8rem; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.6; }
  ul { list-style: none; padding: 0; }
  li { padding: 1rem 0; border-top: 1px solid color-mix(in oklab, currentColor 15%, transparent); }
  a { font-size: 1.25rem; }
  p { margin: 0.25rem 0 0; opacity: 0.7; }
</style>
</head>
<body>
<h1>Private</h1>
<ul>${rows}</ul>
</body>
</html>
`
}
