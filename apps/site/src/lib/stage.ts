// Where a build is going: the one build-time switch of the site (ADR 0013, the first slice of
// the feature flags in #159).
//
// The stage is read once, from the environment variable STRM_STAGE, when the build starts:
// the production workflow sets `production`, the preview workflow sets `preview`, and a build
// on a laptop or in CI leaves it unset, which is `local`. Any other value stops the build.
//
// Everything that differs between production and the previews is derived here, so a page
// asks a question ("is Polish launched?", "may this be indexed?") and never compares stage
// names itself. What is off is not built: the static HTML differs per stage, nothing is hidden
// by a script.
//
// A flag is removed by deleting its function here and letting the type checker show every
// place that asked it.

import type { Locale } from "../i18n/locales.ts"

export const stages = ["production", "preview", "local"] as const
export type Stage = (typeof stages)[number]

/** The environment variable that names the stage. Read only by `buildStage`. */
export const STAGE_ENV = "STRM_STAGE"

/** The stage named by a value of STRM_STAGE. Unset or empty is `local`. */
export function parseStage(value: string | undefined): Stage {
  if (value === undefined || value === "") return "local"
  const stage = stages.find((s) => s === value)
  if (!stage) {
    throw new Error(`${STAGE_ENV} must be one of ${stages.join(", ")}; got "${value}"`)
  }
  return stage
}

// astro.config.mjs reads the stage once and hands the result to every bundle, the
// pages and the browser scripts alike, as this constant (`vite.define`). Outside Vite
// (the config itself, unit tests) it is not defined and the environment is read.
declare const __STRM_STAGE__: string | undefined

/** The stage of this build. */
export function buildStage(): Stage {
  if (typeof __STRM_STAGE__ === "string") return parseStage(__STRM_STAGE__)
  return parseStage(globalThis.process?.env?.[STAGE_ENV])
}

/**
 * The languages a stage builds. Production is English until Jan approves the Polish copy
 * (#12, decided 11 Dec 2026 in #47); previews and local builds keep Polish so it can be read.
 * Norwegian is in the structure and launched nowhere yet.
 */
export function launchedLocales(stage: Stage): readonly Locale[] {
  return stage === "production" ? ["en"] : ["en", "pl"]
}

/** Only the production build may be indexed. Previews also send X-Robots-Tag: noindex. */
export function mayBeIndexed(stage: Stage): boolean {
  return stage === "production"
}

/**
 * The work of the site (#182): the "Selected work" section of the home page and the project
 * pages (`/work/<slug>`) it links to. Unfinished: production builds none of it (no section, no
 * page, no sitemap entry, no link from the CV), previews and local builds do, so it can be
 * designed there. Delete this function when the work is ready; the type checker lists the places
 * that asked.
 */
export function showsWork(stage: Stage): boolean {
  return stage !== "production"
}

/**
 * The cover (#291): until the premiere on Monday 11 January 2027, the production home page is
 * a single viewport (the intro's sky, a title, one line, the days to go, a link to the CV and a
 * slim blob) instead of the story. Previews and local builds keep the home page and show the
 * cover at /cover. Delete this function on the premiere day (#234): the type checker lists the
 * places that asked, and each becomes the home page.
 */
export function showsCover(stage: Stage): boolean {
  return stage === "production"
}

/**
 * Whether the testing layer needs an invitation key to open (#291, ADR 0015): production only.
 * Where it is true, an address that asks for the layer (`?test`, `?tester=`, `?fl=`) opens it
 * only with a key in the address (`k=`) or one remembered from the tester path; on previews and
 * local builds it opens as it always did, so Jan and the agents can work. It stays after the
 * premiere: it is what keeps `?test` on the public page from opening the layer.
 */
export function testingNeedsInvite(stage: Stage): boolean {
  return stage === "production"
}

/**
 * The lab (ADR 0017): Jan's experiments, at /lab/, each a bench on the real tokens with a panel to
 * tune it. Built everywhere but production until Jan opens it to everyone; even then it is not
 * indexed (lib/indexing.ts). Delete this function when it opens; the type checker lists the
 * places that asked.
 */
export function showsLab(stage: Stage): boolean {
  return stage !== "production"
}

/**
 * The pill that splits (ADR 0016, #305): the cover's "Read the CV" tears into two buttons, the
 * left one opening a micro game. Until the game exists, production keeps the one link to the CV;
 * previews and local builds have the split, the left button going to a stand-in page (/play/).
 * Delete this function when the game is in; the type checker lists the places that asked.
 */
export function splitsPill(stage: Stage): boolean {
  return stage !== "production"
}
