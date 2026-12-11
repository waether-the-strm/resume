# 0013. The stage of a build: production, preview or local

Status: accepted, 11 Dec 2026, by Jan. Follows Jan's decisions of 11 Dec 2026 in #47. The first
slice of the feature flags in #159.

## Context

Jan decided that production is English only until he approves the Polish copy (#12), with `/pl/*`
redirected to `/`, while previews keep Polish so he can read it. Until now the only switches were
the list `launched` in `i18n/locales.ts`, edited by hand before a release, and `STRM_PRODUCTION`, a
boolean that only decided indexing. Jan asked for a system-level notion of the environment instead:
which languages are launched is decided by where the build goes, not by an edit before each release.

The constraints from #159 hold: the page is static and its HTML is the product, so a switch must
change the rendered HTML, not hide something with a script; no flag service for one site.

## Decision

- **One variable, three values.** `STRM_STAGE` is `production`, `preview` or `local`. The deploy
  workflow sets `production`, the preview workflow `preview`; unset is `local` (a laptop, CI). Any
  other value stops the build. It replaces `STRM_PRODUCTION`.
- **Read in one place.** `apps/site/src/lib/stage.ts` parses it; `astro.config.mjs` reads it once
  and hands the value to every bundle (`vite.define`), so pages and browser scripts see the same
  stage.
- **Pages ask questions, not stage names.** `stage.ts` answers them: `launchedLocales(stage)`
  (production `en`; preview and local `en`, `pl`) and `mayBeIndexed(stage)` (production only).
  `launched` in `locales.ts` is derived from it, and everything that followed the list still follows
  it: the prefixed pages (`pages/[locale]`, built only for launched languages), `hreflang` and
  `og:locale:alternate`, the sitemap, the blob's language control, the no-script language links, the
  404 page's language links and the share images.
- **What is off is not built.** A production build has no `/pl/` pages and no Polish share image.
  After the build, `lib/stage-files.ts` writes a `_redirects` file that sends the prefix of every
  language not launched in that stage to `/` with a 301 (`/pl`, `/pl/*` in production).

## How a flag is removed

A flag is a function in `stage.ts`. When a feature is released everywhere, delete the function and
let the type checker list every place that asked it; each becomes the released behaviour. For the
Polish pages: `launchedLocales` returns `["en", "pl"]` for every stage, and production stops
redirecting `/pl` on its own, because the redirects are derived from what is launched.

## Rejected

**Edit `launched` before each release.** The smallest change, but it is the manual step Jan asked to
remove, and production and previews could not differ.

**A runtime flag (address or storage).** One build would show both, which is what a preview for Jan
and experiments may need later (#159, #50). For languages it would ship Polish HTML to production
and hide it, against the rule that HTML is the product.

**Keep `STRM_PRODUCTION` and add a second variable for previews.** Two booleans allow a fourth,
meaningless state and two places to read.

## Consequences

- A build without `STRM_STAGE` is `local`, with Polish and `noindex`. CI tests that build; the
  Playwright suite also builds production once and checks what it leaves out (`seo.spec.ts`).
- The next flags of #159 (the still page's note, the phone hint, the AI restyle) are a function each
  in `stage.ts`. A runtime layer for Jan's eyes on previews is still open there.
