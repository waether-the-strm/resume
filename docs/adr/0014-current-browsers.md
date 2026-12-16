# 0014. Current browsers only

Status: accepted, 16 Dec 2026, by Jan.

## Context

On 16 Dec 2026 Jan opened the site in Firefox 109, from January 2023. The page lost all of its
colours: light text on the browser's own grey, no accent, the blob and the keys without a surface.
The cause was `light-dark()`, in which every colour token is written once for both themes
(`packages/strm-ui/src/tokens/semantic.css`). It needs Firefox 120, Safari 17.5 and Chrome 123. In
an older browser the custom properties are invalid when they are used, so the browser falls back to
its defaults. After an update to Firefox 162, desktop Firefox, Chrome and Safari were all correct.
CI runs Playwright in Chromium only, so nothing in the pipeline would have caught this.

## Decision

- The site targets **current browsers**: the market's evergreen standard, the last versions of
  Chrome, Edge, Firefox and Safari (desktop and iOS). The readers it is for are people who keep
  their software up to date.
- **No fallback** for older engines. Modern CSS (`light-dark()`, `:has()`, `color-mix()`, nesting,
  `@property`) is used freely where it does the job.
- The device check before a release (#46) is done in current versions.
- If real traffic says otherwise, this is revisited with data. The source would be Jan's own
  analytics (GA4), and not before the premiere.

## Options rejected

- **A light-theme fallback in `@supports not (color: light-dark(#000, #fff))`.** It costs a few
  dozen bytes, and an old browser would get a readable light page without the dark theme. Rejected:
  the audience does not need it, and it is one more path that nobody tests.
- **Full support for older engines** (a build step that compiles `light-dark()` and the rest away).
  Rejected: it adds weight and tooling for almost no readers.
