// The one gate in front of the private part of the site, /_/ (#174, ADR 0025). Where Cloudflare
// Access is configured (production, strm.dev), only a valid Access token for Jan's GitHub login
// opens it (access.ts) and the password is not accepted. Elsewhere (previews on workers.dev,
// which Access does not cover) it is HTTP Basic auth against the Worker secret
// FEEDBACK_PASSWORD. The routes call nothing else.
//
// Where the secret goes. Production: `wrangler secret put FEEDBACK_PASSWORD`. A preview does not
// inherit it (the base-config secret did not reach an existing preview); it is set per preview:
// `wrangler preview secret put FEEDBACK_PASSWORD --name <preview>` (for example `pr-189`).

import { accessConfigured, verifyAccess, type AccessEnv, type AccessOptions } from "./access.ts"
import { allow, type TelemetryLimiter } from "./telemetry.ts"

export interface FeedbackAuthEnv extends AccessEnv {
  FEEDBACK_PASSWORD?: string
  /** "1" opens the panel on localhost only, for `astro dev` and `wrangler dev`. */
  FEEDBACK_DEV?: string
  /** Counts credentialed requests per address; falls back to TELEMETRY_LIMIT. */
  FEEDBACK_LIMIT?: TelemetryLimiter
  TELEMETRY_LIMIT?: TelemetryLimiter
}

export interface AuthOptions {
  access?: AccessOptions
  /**
   * The request already passed this gate once (the wrapper of /_/ in private.ts asks first), so
   * it is not counted against the limit a second time.
   */
  passed?: boolean
  now?: () => number
  hits?: Map<string, number[]>
  /** Credentialed requests allowed per address and window when only the in-memory map exists. */
  limit?: number
  windowMs?: number
}

const sharedHits = new Map<string, number[]>()

/** Credentialed requests a minute per address without the binding; in step with
 *  FEEDBACK_LIMIT in wrangler.jsonc. */
export const FEEDBACK_LIMIT_LOCAL = 120

/** The body of a 429: the browser shows it as the page. */
export const TOO_MANY = "Too many requests in a minute. Wait a moment and reload."

/** `null` lets the request through; a Response is the answer to send instead. */
export async function authorize(
  request: Request,
  env: FeedbackAuthEnv,
  options: AuthOptions = {}
): Promise<Response | null> {
  if (options.passed) return null
  if (env.FEEDBACK_DEV === "1" && isLocalhost(new URL(request.url).hostname)) return null

  if (accessConfigured(env)) {
    if (await verifyAccess(request, env, options.access ?? {})) return null
    // No challenge: the sign-in is Access's, at the edge. A request without a valid token did
    // not come through it.
    return new Response("Forbidden", { status: 403, headers: { "content-type": "text/plain" } })
  }

  const secret = env.FEEDBACK_PASSWORD
  // Fail closed: with no secret nothing can match, so nobody gets in.
  if (!secret) return challenge(401)

  const presented = readPassword(request.headers.get("authorization"))
  // A request with no credentials is the browser asking for them. It is not counted.
  if (presented === null) return challenge(401)

  // Counted before the comparison, so an address that is over the limit never learns
  // whether a guess was right.
  const ip = request.headers.get("cf-connecting-ip") ?? "local"
  const limiter = env.FEEDBACK_LIMIT ?? env.TELEMETRY_LIMIT
  const within = limiter
    ? (await limiter.limit({ key: `feedback:${ip}` })).success
    : allow(
        options.hits ?? sharedHits,
        `feedback:${ip}`,
        options.limit ?? FEEDBACK_LIMIT_LOCAL,
        (options.now ?? Date.now)(),
        options.windowMs ?? 60_000
      )
  if (!within) {
    return new Response(TOO_MANY, {
      status: 429,
      headers: { "retry-after": "60", "content-type": "text/plain; charset=utf-8" },
    })
  }

  if (await sameSecret(presented, secret)) return null
  return challenge(401)
}

function challenge(status: number): Response {
  return new Response(null, {
    status,
    headers: { "www-authenticate": 'Basic realm="feedback", charset="UTF-8"' },
  })
}

function isLocalhost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]"
}

/** The password of a Basic header (the user name is ignored), or null when there is none. */
function readPassword(header: string | null): string | null {
  if (!header) return null
  const match = /^Basic\s+([A-Za-z0-9+/=]+)\s*$/i.exec(header)
  if (!match?.[1]) return ""
  let decoded: string
  try {
    decoded = new TextDecoder().decode(Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0)))
  } catch {
    return ""
  }
  const colon = decoded.indexOf(":")
  return colon === -1 ? decoded : decoded.slice(colon + 1)
}

/** Compares digests, not the strings, so the time taken does not depend on where they differ. */
async function sameSecret(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder()
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ])
  const x = new Uint8Array(left)
  const y = new Uint8Array(right)
  let difference = 0
  for (let i = 0; i < x.length; i += 1) difference |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return difference === 0
}
