// Cloudflare Access in front of the private part of the site, /_/ (ADR 0025). Access signs in
// with GitHub at the edge, before the request reaches the Worker, and adds a signed token to
// what it lets through (the header `Cf-Access-Jwt-Assertion`). The Worker checks that token
// again here: a request that reaches it some other way (a misconfigured application, a path
// Access does not cover) has no valid token and is refused.
//
// The three values are secrets, so they stay out of this public repository and survive deploys
// (`wrangler secret put <NAME>`, from apps/site):
//   ACCESS_TEAM_DOMAIN  the team's domain, for example `strm.cloudflareaccess.com`
//   ACCESS_AUD          the Application Audience (AUD) tag of the Access application
//   ACCESS_EMAIL        the one address let in, the email GitHub gives Access for Jan
// With none of them set, the gate falls back to the panel's password (feedback-auth.ts): that is
// how previews on workers.dev, which Access does not cover, keep working.
//
// https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/

export interface AccessEnv {
  ACCESS_TEAM_DOMAIN?: string
  ACCESS_AUD?: string
  ACCESS_EMAIL?: string
}

export const ACCESS_HEADER = "cf-access-jwt-assertion"

/** True when the Worker should demand an Access token instead of the password. */
export function accessConfigured(env: AccessEnv): boolean {
  return Boolean(env.ACCESS_TEAM_DOMAIN || env.ACCESS_AUD || env.ACCESS_EMAIL)
}

interface Jwk extends JsonWebKey {
  kid?: string
}

export interface AccessOptions {
  /** Fetches the team's public keys; tests pass their own. */
  fetchKeys?: (url: string) => Promise<Jwk[]>
  /** Where the keys are held; tests pass their own so they do not share the Worker's. */
  cache?: KeyCache
  now?: () => number
}

export interface AccessIdentity {
  email: string
}

/**
 * The identity in a valid token, or `null`. Fails closed: if one of the three values is missing,
 * nobody gets in (a half-done setup is not an open door).
 */
export async function verifyAccess(
  request: Request,
  env: AccessEnv,
  options: AccessOptions = {}
): Promise<AccessIdentity | null> {
  // Lower-cased: a capital letter typed into the secret must not look like a wrong token.
  const team = env.ACCESS_TEAM_DOMAIN?.trim()
    .toLowerCase()
    .replace(/^https:\/\//, "")
    .replace(/\/+$/, "")
  const aud = env.ACCESS_AUD?.trim()
  const allowed = env.ACCESS_EMAIL?.trim().toLowerCase()
  if (!team || !aud || !allowed) return null

  const token = request.headers.get(ACCESS_HEADER)
  if (!token) return null
  const parts = token.split(".")
  if (parts.length !== 3) return null
  const [rawHeader, rawPayload, rawSignature] = parts as [string, string, string]

  const header = decodeJson(rawHeader)
  const payload = decodeJson(rawPayload)
  const signature = decodeBase64Url(rawSignature)
  if (!header || !payload || !signature) return null
  if (header.alg !== "RS256" || typeof header.kid !== "string") return null

  let keys = await keysFor(team, options, false).catch(() => null)
  let jwk = keys?.find((k) => k.kid === header.kid)
  if (!jwk) {
    keys = await keysFor(team, options, true).catch(() => null)
    jwk = keys?.find((k) => k.kid === header.kid)
  }
  if (!jwk) return null

  let valid = false
  try {
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    )
    valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      signature,
      new TextEncoder().encode(`${rawHeader}.${rawPayload}`)
    )
  } catch {
    return null
  }
  if (!valid) return null

  const now = Math.floor((options.now ?? Date.now)() / 1000)
  if (payload.iss !== `https://${team}`) return null
  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
  if (!audiences.includes(aud)) return null
  if (typeof payload.exp !== "number" || payload.exp <= now) return null
  if (typeof payload.nbf === "number" && payload.nbf > now + 60) return null
  if (typeof payload.email !== "string" || payload.email.toLowerCase() !== allowed) return null
  return { email: payload.email }
}

// The team's keys rotate every few weeks. They are held for an hour; a token with an unknown `kid`
// refetches them, at most once a minute, so forged tokens cannot make every request fetch. When a
// fetch fails, the keys already held stay in use: a short outage of the certs address must not
// lock Jan out while his token can still be checked.
export type KeyCache = Map<string, { keys: Jwk[]; at: number; tried: number }>
const sharedCache: KeyCache = new Map()
export const KEYS_TTL_MS = 60 * 60 * 1000
export const REFETCH_GAP_MS = 60 * 1000

async function keysFor(team: string, options: AccessOptions, fresh: boolean): Promise<Jwk[]> {
  const url = `https://${team}/cdn-cgi/access/certs`
  const fetchKeys = options.fetchKeys ?? defaultFetchKeys
  const cache = options.cache ?? sharedCache
  const now = (options.now ?? Date.now)()
  const hit = cache.get(url)
  if (hit) {
    if (!fresh && now - hit.at < KEYS_TTL_MS) return hit.keys
    if (now - hit.tried < REFETCH_GAP_MS) return hit.keys
  }
  try {
    const keys = await fetchKeys(url)
    cache.set(url, { keys, at: now, tried: now })
    return keys
  } catch (error) {
    if (!hit) throw error
    hit.tried = now
    return hit.keys
  }
}

async function defaultFetchKeys(url: string): Promise<Jwk[]> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`certs ${response.status}`)
  const body = (await response.json()) as { keys?: Jwk[] }
  return Array.isArray(body.keys) ? body.keys : []
}

function decodeBase64Url(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9_-]*$/.test(value)) return null
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/")
  try {
    return Uint8Array.from(atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4)), (c) =>
      c.charCodeAt(0)
    )
  } catch {
    return null
  }
}

function decodeJson(value: string): Record<string, unknown> | null {
  const bytes = decodeBase64Url(value)
  if (!bytes) return null
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}
