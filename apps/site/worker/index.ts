// The Worker entry. Pages are files on the asset binding, served before this runs
// (ADR 0002, no Astro adapter). Three kinds of request reach it: the paths wrangler.jsonc lists
// in `run_worker_first` (/api/*; /_ and /_/*, the private part behind its gate, ADR 0025; the
// old /_feedback-review, which redirects there; and /t and /t/*, the tester path behind its
// invitation key, ADR 0015), and misses, which get the 404 page.

import { handle, type Env as NotFoundEnv } from "../src/worker/not-found.ts"
import type { FeedbackEnv } from "../src/worker/feedback.ts"
import { handleTesterPath, isTesterPath, type TesterPathEnv } from "../src/worker/tester-path.ts"
import { handleTelemetry, type TelemetryEnv } from "../src/worker/telemetry.ts"
import { handleBoard, isBoardPath, type BoardEnv } from "../src/worker/board.ts"
import { handleUsage, USAGE_PATH, type UsageEnv } from "../src/worker/usage.ts"
import { handleTraffic, TRAFFIC_PATH, type TrafficEnv } from "../src/worker/traffic.ts"
import { handlePrivate, isPrivatePath } from "../src/worker/private.ts"

type Env = TelemetryEnv &
  NotFoundEnv &
  FeedbackEnv &
  TesterPathEnv &
  BoardEnv &
  UsageEnv &
  TrafficEnv

interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void
}

export default {
  async fetch(request: Request, env: Env, ctx: WorkerContext): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === "/api/telemetry") {
      return handleTelemetry(request, env, { waitUntil: (promise) => ctx.waitUntil(promise) })
    }
    // What the cover and the game report about their own use (ADR 0022).
    if (url.pathname === USAGE_PATH) {
      return handleUsage(request, env, { waitUntil: (promise) => ctx.waitUntil(promise) })
    }
    // A page view or a named event, forwarded to Umami from production only (#528).
    if (url.pathname === TRAFFIC_PATH) {
      return handleTraffic(request, env, { waitUntil: (promise) => ctx.waitUntil(promise) })
    }
    // The game's shared board (#317, ADR 0021).
    if (isBoardPath(url.pathname)) return handleBoard(request, env)
    // Everything private, behind one gate, with the same headers on every answer (ADR 0025).
    if (isPrivatePath(url.pathname)) return handlePrivate(request, env)
    if (isTesterPath(url.pathname)) {
      return handleTesterPath(request, env, { waitUntil: (promise) => ctx.waitUntil(promise) })
    }
    return handle(request, env)
  },
}
