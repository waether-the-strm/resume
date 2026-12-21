// Files a stage writes next to the pages, after the build (astro.config.mjs, ADR 0013).
//
// A language that is not launched in this stage is not built, so its old addresses would
// end on the 404 page. They go to the home page instead: production sends `/pl` and
// `/pl/*` to `/` (#47). The share image of a language that is not launched is not shipped.

import { defaultLocale, launched, locales, type Locale } from "../i18n/locales.ts"

/** Languages in the structure that this build does not launch. */
export function unlaunched(built: readonly Locale[] = launched): Locale[] {
  return locales.filter((l) => l !== defaultLocale && !built.includes(l))
}

/**
 * The `_redirects` file of the assets router, or `undefined` when there is nothing to
 * redirect. https://developers.cloudflare.com/workers/static-assets/redirects/
 */
export function redirectsFile(built: readonly Locale[] = launched): string | undefined {
  const lines = unlaunched(built).flatMap((l) => [`/${l} / 301`, `/${l}/* / 301`])
  if (lines.length === 0) return undefined
  return [
    "# Written by the build (lib/stage-files.ts): languages not launched here.",
    ...lines,
    "",
  ].join("\n")
}

/** Share images that would be shipped for a language this build does not launch. */
export function unlaunchedShareImages(built: readonly Locale[] = launched): string[] {
  return unlaunched(built).map((l) => `share/${l}.png`)
}

/**
 * Directories of the build that exist only to show the cover (#291) somewhere other than `/`.
 * When the cover is the home page (production), `/cover/` would be a second copy of it: not
 * shipped.
 */
export function removedWhenCoverIsHome(coverIsHome: boolean): string[] {
  return coverIsHome ? ["cover"] : []
}

/**
 * The directories of the build that are Jan's private pages (ADR 0025): the lab, the design
 * system's catalogue and the work. A production build moves each from `<dir>/` to `_/<dir>/`
 * (`privatePrefix`), so the public path is gone and the private one is served by the Worker behind
 * its gate (`run_worker_first` covers `/_/*`). Astro does not build pages from a folder whose name
 * starts with an underscore, hence the move after the build.
 */
export const PRIVATE_SECTIONS = ["lab", "ui", "work"] as const

/** `[from, to]` pairs of directories to move after the build; none where the prefix is empty. */
export function movedUnderPrivate(prefix: "" | "/_"): Array<[string, string]> {
  if (prefix === "") return []
  return PRIVATE_SECTIONS.map((dir) => [dir, `${prefix.slice(1)}/${dir}`])
}
