// Whether a built page tells crawlers not to index it.
//
// Only a production build may be indexed: `mayBeIndexed` in lib/stage.ts, from STRM_STAGE.
// Local builds and previews keep the noindex meta. Previews also send X-Robots-Tag: noindex.
//
// /ui stays noindex even on a production build. Whether that catalogue is indexed is
// the owner's call (ADR 0005). The sitemap leaves out every path `staysUnindexed`
// marks, so it lists only what a production build may index.
//
// The 404 documents stay noindex. They are real URLs (/404, /pl/404) and are not results.
// The sitemap integration already skips status pages; the filter skips them too.

/** True when this page emits `<meta name="robots" content="noindex">`. */
export function emitsNoindex(pathname: string, production: boolean): boolean {
  if (staysUnindexed(pathname)) return true
  return !production
}

/** Paths that stay out of the index on every build, including production. */
export function staysUnindexed(pathname: string): boolean {
  const path = stripTrailingSlash(pathname)
  if (path === "/ui" || path.startsWith("/ui/")) return true
  // The lab (ADR 0017): experiments to play with, not pages to be found.
  if (path === "/lab" || path.startsWith("/lab/")) return true
  // Where the cover's filled pill goes with no JavaScript and under reduced motion (#305, #317).
  if (path === "/play") return true
  // The cover's own address: previews and local builds show it there; production has it at /.
  if (path === "/cover") return true
  // The tester path (#291): the full home page behind an invitation key, for invited testers only.
  if (path === "/t" || path.startsWith("/t/")) return true
  if (path === "/404" || path.endsWith("/404")) return true
  return false
}

function stripTrailingSlash(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.slice(0, -1)
  return pathname
}
