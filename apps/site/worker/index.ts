// The Worker entry. Pages are files on the asset binding, served before this runs
// (ADR 0002, no Astro adapter). What reaches this script is a miss.

import { handle, type Env } from "../src/worker/not-found.ts"

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env)
  },
}
