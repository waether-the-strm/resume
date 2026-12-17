// POST /api/telemetry. Validates, rate-limits, and writes to D1 when the binding
// exists. A local run without the binding logs the validated event and still
// answers 200, so the tester's form is not punished for a missing database.

import { bodyWithinLimit, MAX_BODY, parseEvent, type FeedbackEvent } from "@strm/feedback"
import { feedbackConfig } from "../testing/config.ts"
import { environmentOf, placeOf, type RequestPlace } from "./environment.ts"
import { enqueueFeedbackMail, type MailEnv, type MailPost } from "./feedback-mail.ts"

export interface TelemetryDb {
  prepare(sql: string): {
    bind(...values: unknown[]): { run(): Promise<unknown> }
  }
}

/** Cloudflare's Workers rate-limiting binding (wrangler.jsonc, `ratelimits`). */
export interface TelemetryLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>
}

export interface TelemetryEnv extends MailEnv {
  TELEMETRY_DB?: TelemetryDb
  TELEMETRY_LIMIT?: TelemetryLimiter
}

export interface TelemetryOptions {
  now?: () => number
  log?: (line: string) => void
  hits?: Map<string, number[]>
  sessionLimit?: number
  ipLimit?: number
  windowMs?: number
  /** Keeps the mail alive after the response. The Worker passes `ctx.waitUntil`. */
  waitUntil?: (promise: Promise<unknown>) => void
  /** Replaces the Resend call in tests. */
  post?: MailPost
  /** Replaces Cloudflare's reading of the request (`request.cf`) in tests. */
  place?: RequestPlace
}

const INSERT = "INSERT INTO events (event, session_id, payload) VALUES (?, ?, ?)"
/** The tester turned the environment off: it goes from the session's start, and the start says so. */
const WITHDRAW =
  "UPDATE events SET payload = json_set(json_remove(payload, '$.environment', '$.device'), " +
  "'$.shareEnvironment', json('false')) WHERE session_id = ? AND event = 'session_start'"

const sharedHits = new Map<string, number[]>()

// Session ids are chosen by the client, so the rate-limit map is swept of
// expired keys once it grows past this, instead of growing for the isolate's life.
const MAX_KEYS = 5_000

export async function handleTelemetry(
  request: Request,
  env: TelemetryEnv,
  options: TelemetryOptions = {}
): Promise<Response> {
  if (request.method !== "POST") return text(405, "method")
  // The layer posts from the same origin. A browser on another site always sends
  // Origin on a cross-origin POST, so this keeps other pages from posting through
  // a visitor. It does not stop a script without a browser; the rate limit does.
  const origin = request.headers.get("origin")
  if (origin !== null && origin !== new URL(request.url).origin) return text(403, "origin")
  const declared = Number(request.headers.get("content-length") ?? "0")
  if (declared > MAX_BODY) return text(413, "size")
  const now = options.now ?? Date.now
  const hits = options.hits ?? sharedHits
  const windowMs = options.windowMs ?? 60_000
  const ipLimit = options.ipLimit ?? 1000
  const sessionLimit = options.sessionLimit ?? 48
  const log = options.log ?? ((line: string) => console.log(line))
  const ip = request.headers.get("cf-connecting-ip") ?? "local"

  // The binding counts across every isolate at a location; the in-memory map only
  // within one. Local runs and tests have no binding, so they keep the map.
  const limiter = env.TELEMETRY_LIMIT
  const ipAllowed = limiter
    ? (await limiter.limit({ key: `ip:${ip}` })).success
    : allow(hits, `ip:${ip}`, ipLimit, now(), windowMs)
  if (!ipAllowed) return text(429, "rate")

  const raw = await request.text()
  if (!bodyWithinLimit(raw)) return text(400, "invalid")
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return text(400, "invalid")
  }
  const parsedEvent = parseEvent(parsed, feedbackConfig)
  if (!parsedEvent) return text(400, "invalid")
  const event = parsedEvent.event
  // The environment (#330) is the server's to write, and only for a tester who shares it.
  if (event.type === "session_start" && "schemaVersion" in event) {
    delete event.environment
    if (event.shareEnvironment) {
      event.environment = environmentOf(request, event.device, options.place ?? placeOf(request))
    }
  }
  if (!allow(hits, `session:${event.sessionId}`, sessionLimit, now(), windowMs)) {
    return text(429, "rate")
  }

  const db = env.TELEMETRY_DB
  if (!db) {
    log(JSON.stringify({ telemetry: event }))
    return new Response(null, { status: 200 })
  }
  try {
    if (event.type === "environment_withdrawn") {
      await db.prepare(WITHDRAW).bind(event.sessionId).run()
    }
    await db.prepare(INSERT).bind(event.type, event.sessionId, JSON.stringify(event)).run()
  } catch {
    log(JSON.stringify({ telemetry: event, error: "store_failed" }))
    return text(500, "store")
  }
  const mail = enqueueFeedbackMail(event, request, env, db, {
    log,
    ...(options.post ? { post: options.post } : {}),
  })
  if (mail) {
    if (options.waitUntil) options.waitUntil(mail)
    else void mail
  }
  return new Response(null, { status: 200 })
}

export function allow(
  hits: Map<string, number[]>,
  key: string,
  limit: number,
  now: number,
  windowMs: number
): boolean {
  if (hits.size > MAX_KEYS) {
    for (const [stale, times] of hits) {
      if (times.every((at) => now - at >= windowMs)) hits.delete(stale)
    }
  }
  const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs)
  if (recent.length >= limit) {
    hits.set(key, recent)
    return false
  }
  recent.push(now)
  hits.set(key, recent)
  return true
}

function text(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "content-type": "application/json" },
  })
}

export type { FeedbackEvent }
