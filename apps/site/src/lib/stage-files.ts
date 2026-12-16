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

/** Directories of the build that hold the lab (ADR 0017): not shipped where it is not shown. */
export function removedWhenLabIsHidden(labShown: boolean): string[] {
  return labShown ? [] : ["lab"]
}

/** The stand-in for the game the split pill's left button opens: not shipped where the pill is
 *  one link (#305). */
export function removedWhenPillIsWhole(pillSplits: boolean): string[] {
  return pillSplits ? [] : ["play"]
}
