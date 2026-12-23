import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import sitemap from "@astrojs/sitemap"
import { defineConfig } from "astro/config"
import { telemetryPreview } from "./preview-telemetry.mjs"
import { inlineImports } from "./src/lib/app-css.ts"
import { launched } from "./src/i18n/locales.ts"
import { staysUnindexed } from "./src/lib/indexing.ts"
import { buildStage, privatePrefix, showsCover } from "./src/lib/stage.ts"
import {
  redirectsFile,
  removedWhenCoverIsHome,
  movedUnderPrivate,
  unlaunchedShareImages,
} from "./src/lib/stage-files.ts"

// The stage of this build: production, preview or local (ADR 0013). Read here, once, from
// STRM_STAGE, and handed to every bundle as `__STRM_STAGE__` so the pages and the browser
// scripts see the same value. The deploy workflow sets production, the preview workflow
// preview; unset is local.
const stage = buildStage()

// What a stage leaves out is not built. After the build, write `_redirects` for languages
// this stage does not launch, and drop their share images. See src/lib/stage-files.ts.
function stageFiles() {
  return {
    name: "strm-stage-files",
    hooks: {
      "astro:build:done": ({ dir }) => {
        const redirects = redirectsFile()
        if (redirects) writeFileSync(new URL("_redirects", dir), redirects)
        for (const image of unlaunchedShareImages()) rmSync(new URL(image, dir), { force: true })
        // The cover is the home page here, so its own address is not shipped (#291).
        for (const path of removedWhenCoverIsHome(showsCover(stage)))
          rmSync(new URL(`${path}/`, dir), { recursive: true, force: true })
        // Jan's private pages go under /_/ here, behind the Worker's gate (ADR 0025); their own
        // paths are not shipped.
        for (const [from, to] of movedUnderPrivate(privatePrefix(stage))) {
          const source = new URL(`${from}/`, dir)
          if (!existsSync(source)) continue
          const target = new URL(`${to}/`, dir)
          mkdirSync(new URL("../", target), { recursive: true })
          renameSync(source, target)
        }
        // The app layer of strm-ui and then the frame's layout, for the Worker's private pages,
        // behind the gate (#496). The same two files are imported by components/PrivateFrame.astro.
        mkdirSync(new URL("_/", dir), { recursive: true })
        writeFileSync(
          new URL("_/app.css", dir),
          inlineImports(new URL(import.meta.resolve("@strm/ui/app.css"))) +
            "\n" +
            readFileSync(new URL("./src/styles/private-frame.css", import.meta.url), "utf8")
        )
      },
    },
  }
}

// One date for every URL: the commit this build was made from, not the clock
// at build time. A rebuild of the same commit does not pretend the pages
// changed. It is not per page. The route list has no map from a URL to the
// file that last changed it, and a second map would drift.
function commitLastModified() {
  const iso = execFileSync("git", ["log", "-1", "--format=%cI"], { encoding: "utf8" }).trim()
  return new Date(iso)
}

export default defineConfig({
  site: "https://strm.dev",
  output: "static",
  // Folder indexes. Cloudflare's default html_handling is auto-trailing-slash,
  // and this repo does not set it (wrangler.jsonc), so the host serves `/cv/`
  // and redirects `/cv` to it. See src/lib/address.ts.
  trailingSlash: "always",
  // Stylesheets. `build.inlineStylesheets` stays "auto" (the default): a stylesheet is
  // inlined into the document when it is smaller than `vite.build.assetsInlineLimit`
  // (default 4096 B), and emitted as a render-blocking file when it is not. The limit is
  // per stylesheet. The default sat between the home page's component sheet and itself:
  // 3199 B, then 4136 B once the blob joined, which turned a document-inlined sheet into a
  // third request and moved finished paint by one round trip (issue #111). 16384 B puts the
  // limit between the largest component sheet (Home, 12.6 KB) and the shared base sheet
  // (tokens and fonts, 21.6 KB), 4 to 5 KB from each. The home page then loads exactly one
  // stylesheet file, the base sheet, and component CSS can grow by that margin without
  // changing the number of requests. Not "always": with the base sheet in the document the
  // first paint no longer waits for the font and the page shifts when it arrives. Measured
  // in `tests/perf-budget.ts`. Check the home page's `<link rel="stylesheet">` count when a
  // sheet nears the limit.
  vite: {
    build: { assetsInlineLimit: 16384 },
    define: { __STRM_STAGE__: JSON.stringify(stage) },
    plugins: [telemetryPreview()],
  },
  // Internal links only: Astro skips anything on another origin. Hover also
  // prefetches on focus. Touch is the tap strategy, and a slow connection or
  // data saver falls back to tap. That check stays on. No client prerender.
  prefetch: {
    prefetchAll: true,
    defaultStrategy: "hover",
  },
  i18n: {
    locales: ["en", "pl", "no"],
    defaultLocale: "en",
    routing: { prefixDefaultLocale: false },
  },
  // Astro 7 does not write a sitemap. This integration lists built pages and adds
  // hreflang only for a path that exists in more than one locale. Only the
  // languages this stage launches are listed (production: English alone). Paths that stay unindexed (/ui,
  // the 404) are left out: the sitemap lists only what a production build may
  // index. lastmod is the commit above, the same value on every URL.
  integrations: [
    sitemap({
      filter: (page) => !staysUnindexed(new URL(page).pathname),
      lastmod: commitLastModified(),
      i18n: {
        defaultLocale: "en",
        locales: Object.fromEntries(launched.map((locale) => [locale, locale])),
      },
    }),
    stageFiles(),
  ],
})
