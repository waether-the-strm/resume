// POST /api/page (#528): a page view or a named event, forwarded to Umami by the Worker.
//
// The page never talks to Umami and never loads its script: it posts a small report here
// (`lib/traffic.ts`), and the Worker decides whether anything leaves at all:
//   - only from production, and only when `UMAMI_WEBSITE` is set;
//   - not for a visitor who asks not to be tracked (Sec-GPC, DNT: the same gate as /api/usage);
//   - never for a path of the private part or the tester path;
//   - only the fields it knows, checked and bounded again; `website` and `hostname` are its own;
//   - the visitor's address shortened before it leaves (an IPv4 address without its last octet,
//     an IPv6 address to its first 48 bits), sent as the payload's `ip`: from a Worker, Umami
//     ignores X-Forwarded-For and would see Cloudflare's address (measured by the lead); and the
//     visitor's user agent, as a header, which Umami needs.
// The answer is 204 whether or not anything was forwarded, and it does not wait for Umami;
// Umami's answer (a token included) is read and thrown away. No cookie, no storage.

import { parseReport, TRAFFIC_PATH, type TrafficReport } from "../lib/traffic.ts"
import { stageOf } from "./board.ts"
import { allow, type TelemetryLimiter } from "./telemetry.ts"
import { asksNotToBeTracked, LOCAL_LIMIT } from "./usage.ts"

export { TRAFFIC_PATH }

/** Umami's collecting endpoint (the hosted plan). */
export const UMAMI_SEND = "https://gateway.umami.is/api/send"
/** The site's name in Umami: set here, never taken from the page. */
export const UMAMI_HOSTNAME = "strm.dev"
/** A report is a few hundred bytes. */
const BODY_MAX = 2_048

export interface TrafficEnv {
  /** Umami's website id. Not a secret (the standard snippet prints it); absent: nothing goes. */
  UMAMI_WEBSITE?: string
  /** The usage endpoint's limiter, shared under a key of its own. */
  USAGE_LIMIT?: TelemetryLimiter
}

export interface TrafficOptions {
  /** Defaults to the global fetch; tests pass a fake one. */
  fetch?: (input: string, init: RequestInit) => Promise<Response>
  /** Keeps the forward alive after the response. The Worker passes `ctx.waitUntil`. */
  waitUntil?: (promise: Promise<unknown>) => void
  now?: () => number
  hits?: Map<string, number[]>
}

const sharedHits = new Map<string, number[]>()
const empty = (status = 204): Response => new Response(null, { status })

/** Umami's payload for a report. */
export function umamiPayload(
  report: TrafficReport,
  website: string,
  address?: string
): Record<string, unknown> {
  return {
    type: "event",
    payload: {
      website,
      hostname: UMAMI_HOSTNAME,
      url: report.url,
      referrer: report.referrer ?? "",
      ...(report.title ? { title: report.title } : {}),
      ...(report.language ? { language: report.language } : {}),
      ...(report.screen ? { screen: report.screen } : {}),
      ...(report.name ? { name: report.name } : {}),
      ...(address ? { ip: address } : {}),
    },
  }
}

/**
 * The visitor's address as it may leave: an IPv4 address with its last octet zeroed, an IPv6
 * address cut to its first 48 bits. Null for anything that is not an address.
 */
export function shortenAddress(ip: string): string | null {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip)
  if (v4) {
    const parts = v4.slice(1, 4).map(Number)
    if (parts.some((p) => p > 255) || Number(v4[4]) > 255) return null
    return `${parts.join(".")}.0`
  }
  if (!ip.includes(":") || !/^[0-9a-f:.]+$/i.test(ip)) return null
  const [head = "", tail] = ip.split("::")
  if (ip.split("::").length > 2) return null
  const left = head ? head.split(":") : []
  const right = tail ? tail.split(":") : []
  // An IPv4 tail (::ffff:1.2.3.4) is beyond the first 48 bits: dropped either way.
  const missing = 8 - left.length - right.length
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, missing)).fill("0")]
  const first = groups.slice(0, 3)
  if (first.length < 3 || first.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null
  return `${first.map((g) => g.toLowerCase().replace(/^0+(?=.)/, "")).join(":")}::`
}

export async function handleTraffic(
  request: Request,
  env: TrafficEnv,
  options: TrafficOptions = {}
): Promise<Response> {
  if (request.method !== "POST") return empty(405)
  const url = new URL(request.url)
  // Same-origin posts only: another site cannot report through a visitor.
  const origin = request.headers.get("origin")
  if (origin !== null && origin !== url.origin) return empty(403)
  if (asksNotToBeTracked(request)) return empty()

  const now = options.now ?? Date.now
  const ip = request.headers.get("cf-connecting-ip") ?? "local"
  const within = env.USAGE_LIMIT
    ? (await env.USAGE_LIMIT.limit({ key: `page:${ip}` })).success
    : allow(options.hits ?? sharedHits, `page:${ip}`, LOCAL_LIMIT, now(), 60_000)
  if (!within) return empty(429)

  if (Number(request.headers.get("content-length") ?? 0) > BODY_MAX) return empty(413)
  const raw = await request.text()
  if (raw.length > BODY_MAX) return empty(413)
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    return empty(400)
  }
  const report = parseReport(body, url.origin)
  if (!report) return empty(400)

  // Checked, and still nothing leaves unless this is production with a website id.
  const website = env.UMAMI_WEBSITE?.trim()
  if (stageOf(url) !== "production" || !website) return empty()
  const agent = request.headers.get("user-agent")
  const address = shortenAddress(ip)
  // Umami drops a hit with no user agent, and needs an address to tell countries apart.
  if (!agent || !address) return empty()

  const send = options.fetch ?? ((input: string, init: RequestInit) => fetch(input, init))
  const forward = send(UMAMI_SEND, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": agent,
    },
    body: JSON.stringify(umamiPayload(report, website, address)),
  })
    // Umami's answer carries a token for its own session; it is read and dropped.
    .then((response) => response.body?.cancel())
    .catch(() => undefined)
  if (options.waitUntil) options.waitUntil(forward)
  else void forward
  return empty()
}
