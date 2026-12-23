# strm.dev

The site of Jan Mirecki, design engineer.

- `main` is the released line: v1 until `v1.2.0`, v2 since `v2.0.0`. A `v*.*.*` tag on `main`
  deploys to production.
- `rebuild` is v2 and the default branch: a home page that builds itself as you scroll, on its own
  design system, in English and Polish.

The repository documents itself: [`docs/NOW.md`](docs/NOW.md) for the current state,
[`docs/log/`](docs/log) for the working log, [`docs/adr/`](docs/adr) for the decisions.

```
apps/site/            Astro: pages, layouts, content collections, i18n routing
packages/strm-ui/     the design system: tokens, themes, primitives
packages/narrative/   the scroll engine: pure TypeScript, no framework
tests/                Playwright: scenarios, rest measurements, accessibility
```

Node 24, pnpm. `pnpm install`, then `pnpm dev`, `pnpm check`, `pnpm build`.
