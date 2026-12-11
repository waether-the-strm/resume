// The Worker entry. Pages are files on the asset binding, served before this runs
// (ADR 0002, no Astro adapter). Two kinds of request reach it: /api/telemetry, because
// wrangler.jsonc lists /api/* in `run_worker_first`, and misses, which get the 404 page.

import { handle, type Env as NotFoundEnv } from "../src/worker/not-found.ts"
import { handleTelemetry, type TelemetryEnv } from "../src/worker/telemetry.ts"

interface Env extends TelemetryEnv, NotFoundEnv {}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === "/api/telemetry") return handleTelemetry(request, env)
    return handle(request, env)
  },
}
