// The private part of the site, /_/ (ADR 0025): Jan's panels and the pages that are on
// production but not yet public. `handlePrivate` is the one way in: it asks the gate
// (`authorize`: Cloudflare Access on strm.dev, the panel's password on previews) before it looks
// at the address, and every answer it gives, refusals and misses included, carries the same
// private headers. So an outsider gets the same answer from every address under /_/ and learns
// nothing, not even which ones exist.
//
//   /_/                 the index: what is here
//   /_/feedback/        the feedback panel (was /_feedback-review)
//   /_/api/...          the panel's API (feedback.ts, board.ts)
//   /_/lab/, /_/ui/, /_/work/  the private pages a production build moves here (ADR 0025)
//   anything else       a file of the build, or the 404 page, only after the gate

import { HIDE_PREFIX, handleBoard, stageOf, type BoardEnv } from "./board.ts"
import { privatePrefix } from "../lib/stage.ts"
import { authorize, type AuthOptions, type FeedbackAuthEnv } from "./feedback-auth.ts"
import { handleFeedback, isFeedbackPath, type FeedbackEnv } from "./feedback.ts"
import { handle, type Env as NotFoundEnv } from "./not-found.ts"

export type PrivateEnv = FeedbackAuthEnv & FeedbackEnv & BoardEnv & NotFoundEnv

export const PRIVATE_ROOT = "/_/"
const LEGACY_PANEL = "/_feedback-review"

/**
 * The rooms of /_/, in the order the index lists them. A new private page adds a row. A row with
 * `page` is a built page: under /_/ on production, at its own path elsewhere (`privatePrefix`).
 */
export const ROOMS: ReadonlyArray<{ path: string; title: string; line: string; page?: true }> = [
  {
    path: "/_/feedback/",
    title: "Feedback",
    line: "Testers' notes, invitations, the game's board.",
  },
  { path: "/lab/", title: "Lab", line: "Experiments, each with a panel to tune it.", page: true },
  { path: "/ui/", title: "strm-ui", line: "The design system: tokens and primitives.", page: true },
]

/** The index's link for a room on the host that asked. */
export function roomHref(room: (typeof ROOMS)[number], url: URL): string {
  return room.page ? `${privatePrefix(stageOf(url))}${room.path}` : room.path
}

/** True for every address this module answers: `/_`, all of `/_/` and the old panel's. */
export function isPrivatePath(pathname: string): boolean {
  return pathname === "/_" || pathname.startsWith(PRIVATE_ROOT) || pathname.startsWith(LEGACY_PANEL)
}

export async function handlePrivate(
  request: Request,
  env: PrivateEnv,
  options: AuthOptions = {}
): Promise<Response> {
  try {
    return priv(await route(request, env, options))
  } catch (error) {
    // Only a request that passed the gate gets this far into a handler, but a failure still
    // answers with the private headers and without the stack.
    console.error("private_failed", error)
    return priv(
      new Response("Something failed.", { status: 500, headers: { "content-type": "text/plain" } })
    )
  }
}

async function route(request: Request, env: PrivateEnv, options: AuthOptions): Promise<Response> {
  const url = new URL(request.url)
  // The old address keeps working for links in old mails; it reveals nothing, so no gate.
  if (url.pathname === LEGACY_PANEL || url.pathname === `${LEGACY_PANEL}/`) {
    return redirect(new URL(`/_/feedback/${url.search}`, url))
  }

  const denied = await authorize(request, env, options)
  if (denied) return denied
  const passed = { ...options, passed: true }

  if (url.pathname === "/_" || url.pathname === "/_/feedback") {
    return redirect(new URL(`${url.pathname}/${url.search}`, url))
  }
  if (url.pathname === PRIVATE_ROOT) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } })
    }
    return new Response(renderIndex(url), {
      headers: { "content-type": "text/html; charset=utf-8" },
    })
  }
  if (isFeedbackPath(url.pathname)) return handleFeedback(request, env, passed)
  if (url.pathname.startsWith(HIDE_PREFIX)) return handleBoard(request, env, { passed: true })
  return handle(request, env)
}

function redirect(to: URL): Response {
  return new Response(null, { status: 301, headers: { location: to.toString() } })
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

function renderIndex(url: URL): string {
  const rows = ROOMS.map(
    (room) => `<li><a href="${roomHref(room, url)}">${room.title}</a><p>${room.line}</p></li>`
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
