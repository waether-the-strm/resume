// The tester path (#291, ADR 0015): /t/ is the full home page, served only to a request that
// carries a known invitation key (`?k=`). Anything else is sent to `/#closed`: the cover in
// production, the home page on previews, and a fragment the cover reads as "forget what you
// remembered" (components/WayBack.astro), so a refused key does not loop.
//
// The decision (`checkTesterPath`) is apart from serving (`handleTesterPath`), so the local
// preview server asks the same question. The gate is a sensible one, not a strong one: it keeps
// the public out and registers the testers; the page's other assets are not gated.

import { readKey } from "../lib/invite-key.ts"
import { d1Invites, type InviteDb, type InviteStore } from "./invites.ts"
import { handle, type Env as NotFoundEnv } from "./not-found.ts"

/** Where a refused request goes. The fragment is the signal for the way back. */
export const CLOSED = "/#closed"

export interface TesterPathEnv extends NotFoundEnv {
  TELEMETRY_DB?: unknown
}

export interface TesterPathOptions {
  /** The invitations. Defaults to D1 (`TELEMETRY_DB`); tests pass `memoryInvites()`. */
  invites?: InviteStore
  /** Keeps the "seen" write alive after the response. The Worker passes `ctx.waitUntil`. */
  waitUntil?: (promise: Promise<unknown>) => void
}

/** True for `/t` and everything under it. */
export function isTesterPath(pathname: string): boolean {
  return pathname === "/t" || pathname.startsWith("/t/")
}

export function refusal(): Response {
  return new Response(null, {
    status: 302,
    headers: { location: CLOSED, "cache-control": "private, no-store" },
  })
}

/**
 * The key to serve under, or the refusal. A store that throws refuses too (fail closed) and
 * logs; no store at all (no database binding) refuses.
 */
export async function checkTesterPath(
  request: Request,
  store: InviteStore | undefined
): Promise<{ key: string } | { refuse: Response }> {
  const key = readKey(new URL(request.url).searchParams.get("k"))
  if (key === "" || !store) return { refuse: refusal() }
  try {
    const invite = await store.find(key)
    if (invite && invite.revokedAt === null) return { key }
  } catch {
    console.log(JSON.stringify({ error: "invite_lookup_failed" }))
  }
  return { refuse: refusal() }
}

export async function handleTesterPath(
  request: Request,
  env: TesterPathEnv,
  options: TesterPathOptions = {}
): Promise<Response> {
  const store =
    options.invites ?? (env.TELEMETRY_DB ? d1Invites(env.TELEMETRY_DB as InviteDb) : undefined)
  const checked = await checkTesterPath(request, store)
  if ("refuse" in checked) return checked.refuse
  const served = await handle(request, env)
  if (request.method === "GET" && store) {
    const noted = store.seen(checked.key).catch(() => {
      console.log(JSON.stringify({ error: "invite_seen_failed" }))
    })
    options.waitUntil?.(noted)
  }
  const headers = new Headers(served.headers)
  headers.set("x-robots-tag", "noindex")
  headers.set("cache-control", "private, no-store")
  // The key is in the address: keep it out of a Referer sent to another site.
  headers.set("referrer-policy", "same-origin")
  return new Response(request.method === "HEAD" ? null : served.body, {
    status: served.status,
    statusText: served.statusText,
    headers,
  })
}
