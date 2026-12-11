// The Worker in front of the static assets (issue #57).
//
// The site is still static (ADR 0002): every page is a file in `dist`, served by the
// assets router before this script runs. This script is invoked only when no asset
// matches (`run_worker_first` is not set), so it answers misses and nothing else.
//
// Why it exists: `assets.not_found_handling: "404-page"` is honoured by `wrangler deploy`
// but not by Worker Previews. For an assets-only Worker, `wrangler preview` uploads
// Wrangler's no-op script, which answers every miss with a 9-byte `Not found`
// (cloudflare/workers-sdk#16047, #16534). With a script of our own, a miss gets the
// site's 404 page on a preview and in production alike.
//
// The page is the one in the language of the path: `/pl/nope` gets `/pl/404/` when that
// page was built, everything else gets `/404`. Both keep status 404.

import { defaultLocale, locales } from "./i18n/locales.ts"

/** The part of the `ASSETS` binding this script uses. */
export interface Assets {
  fetch(input: Request | string): Promise<Response>
}

export interface Env {
  ASSETS: Assets
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const response = await env.ASSETS.fetch(request)
  if (response.status !== 404) return response
  return notFound(request, env)
}

/** The 404 page for this address, with status 404. */
export async function notFound(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  for (const path of notFoundPages(url.pathname)) {
    const page = await env.ASSETS.fetch(new URL(path, url).href)
    if (page.ok) {
      const headers = new Headers(page.headers)
      // A miss can become a page later; do not let a cache keep the 404.
      headers.set("Cache-Control", "no-store")
      return new Response(request.method === "HEAD" ? null : page.body, { status: 404, headers })
    }
  }
  return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } })
}

/** The 404 pages to try for a path, nearest language first. */
export function notFoundPages(pathname: string): string[] {
  const first = pathname.split("/")[1] ?? ""
  const locale = locales.find((l) => l !== defaultLocale && l === first)
  return locale ? [`/${locale}/404/`, "/404"] : ["/404"]
}

export default {
  fetch: handle,
}
