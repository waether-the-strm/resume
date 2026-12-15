// The private review of testing notes (#174): GET /_feedback-review, GET /api/feedback-list,
// DELETE /api/feedback/<sessionId>. Everything goes through `authorize` first, and every
// answer, errors included, carries the private headers.

import type { FeedbackConfig } from "@strm/feedback"
import { authorize, type AuthOptions, type FeedbackAuthEnv } from "./feedback-auth.ts"
import { deleteSession, loadReport, type FeedbackDb } from "./feedback-data.ts"
import { renderPage } from "./feedback-page.ts"
import type { Assets } from "./not-found.ts"
import { feedbackConfig } from "../testing/config.ts"

export interface FeedbackEnv extends FeedbackAuthEnv {
  TELEMETRY_DB?: FeedbackDb
  ASSETS?: Assets
}

export const PAGE_PATH = "/_feedback-review"
export const LIST_PATH = "/api/feedback-list"
const DELETE_PREFIX = "/api/feedback/"

/** True for the addresses this module answers. Used by the Worker entry to route. */
export function isFeedbackPath(pathname: string): boolean {
  return pathname === PAGE_PATH || pathname === LIST_PATH || pathname.startsWith(DELETE_PREFIX)
}

export interface FeedbackOptions extends AuthOptions {
  /** The config the notes are read with. Tests pass one with personas and reasons. */
  config?: FeedbackConfig
}

export async function handleFeedback(
  request: Request,
  env: FeedbackEnv,
  options: FeedbackOptions = {}
): Promise<Response> {
  return priv(await route(request, env, options))
}

async function route(
  request: Request,
  env: FeedbackEnv,
  options: FeedbackOptions
): Promise<Response> {
  const denied = await authorize(request, env, options)
  if (denied) return denied

  const url = new URL(request.url)
  const db = env.TELEMETRY_DB
  if (!db) return json(503, { error: "no database" })

  if (url.pathname === PAGE_PATH) {
    if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "method" })
    // An unknown persona is no filter, so a stale link still shows the notes.
    const raw = url.searchParams.get("persona")
    const config: FeedbackConfig = options.config ?? feedbackConfig
    const persona = config.personas.find((p) => p.id === raw)?.id ?? null
    const report = await loadReport(db, new Date(), config)
    const html = renderPage(report, {
      persona,
      focus: url.searchParams.get("note"),
      config,
      stylesheet: await findStylesheet(request, env),
    })
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } })
  }

  if (url.pathname === LIST_PATH) {
    if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "method" })
    return json(200, await loadReport(db, new Date(), options.config ?? feedbackConfig))
  }

  if (url.pathname.startsWith(DELETE_PREFIX)) {
    if (request.method !== "DELETE") return json(405, { error: "method" })
    // A browser sends Origin on a cross-site DELETE; refuse it.
    const origin = request.headers.get("origin")
    if (origin !== null && origin !== url.origin) return json(403, { error: "origin" })
    let sessionId: string
    try {
      sessionId = decodeURIComponent(url.pathname.slice(DELETE_PREFIX.length))
    } catch {
      return json(400, { error: "invalid" })
    }
    if (!/^[A-Za-z0-9._:-]{8,80}$/.test(sessionId)) return json(400, { error: "invalid" })
    const deleted = await deleteSession(db, sessionId)
    return json(deleted > 0 ? 200 : 404, { deleted })
  }

  return json(404, { error: "not found" })
}

/** The built strm-ui stylesheet, found in the home page's `<link>` (its name has a hash). */
async function findStylesheet(request: Request, env: FeedbackEnv): Promise<string | null> {
  if (!env.ASSETS) return null
  try {
    const home = await env.ASSETS.fetch(new URL("/", request.url).href)
    if (!home.ok) return null
    const html = await home.text()
    const match = /<link[^>]*rel="stylesheet"[^>]*href="(\/_astro\/[^"]+\.css)"/.exec(html)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}

function priv(response: Response): Response {
  const headers = new Headers(response.headers)
  headers.set("x-robots-tag", "noindex")
  headers.set("cache-control", "no-store")
  headers.set("referrer-policy", "no-referrer")
  return new Response(response.body, { status: response.status, headers })
}
