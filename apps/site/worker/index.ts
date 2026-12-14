// The Worker entry. Pages are files on the asset binding, served before this runs
// (ADR 0002, no Astro adapter). Two kinds of request reach it: /api/telemetry, because
// wrangler.jsonc lists /api/* and /_feedback-review* in `run_worker_first`, and misses, which get the 404 page.

import { handle, type Env as NotFoundEnv } from "../src/worker/not-found.ts"
import { handleFeedback, isFeedbackPath, type FeedbackEnv } from "../src/worker/feedback.ts"
import { handleTelemetry, type TelemetryEnv } from "../src/worker/telemetry.ts"

type Env = TelemetryEnv & NotFoundEnv & FeedbackEnv

interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void
}

export default {
  async fetch(request: Request, env: Env, ctx: WorkerContext): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === "/api/telemetry") {
      return handleTelemetry(request, env, { waitUntil: (promise) => ctx.waitUntil(promise) })
    }
    if (isFeedbackPath(url.pathname)) return handleFeedback(request, env)
    return handle(request, env)
  },
}
