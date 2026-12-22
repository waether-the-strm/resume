# 0031. The design system is a room of pages, drawn from a catalogue, built of its own primitives

Status: proposed, 22 Dec 2026. Asked for by Jan ("the design system page is becoming a big bag"), on
PR into `rebuild`; Jan reviews and polishes before it is accepted.

## Context

`/ui` had two pages: Tokens and Primitives. Primitives had grown to fifteen sections in one file of
1,361 lines, each with its own heading style, some with a lead and a spec, some without, and the
theme and motion switches drawn as a look-alike of segments. Jan wants the system to be shown by
using it, to make adding a primitive easy, and to be able to publish the system later.

## Decision

- **A room of six pages** under the Design system: Overview, Tokens, Controls, Surfaces, Navigation,
  Motion. The frame's tabs lead between them, in one row that scrolls on a phone.
- **A catalogue as data** (`apps/site/src/lib/ui-catalogue.ts`): every page and every primitive
  (name, classes, page, files, token prefixes, public or app layer). The tabs, the Overview's index
  and tiles, each section's head and each page's rail read it.
- **One anatomy per primitive** (`components/ui-docs/Specimen.astro`): the name, the classes, what
  it is for (the first paragraph of its CSS file's header unless the entry says it better), the real
  thing on the stage, a hand-written spec where rules need words, and a fold with the component
  tokens read from `component.css` and the files.
- **The system in use**: each page's sections are a `ui-rail` on the right (`ui-rail--beside`, app
  layer: labels on hover and focus only); the Overview's figures are `ui-stat` tiles; the specs fold
  in `ui-expand`; the index is `pf-rooms`.
- **No theme or motion controls in the pages' head** (Jan, 22 Dec): they repeated on every tab. They
  move to the panel's settings, with an auto state, and the head gets a shortcut that opens them (a
  separate task). Rejected: the same controls in the head's slot, as in Usage.
- **Code reads as the system does** (Jan, 22 Dec): a section's markup, taken from its CSS header,
  folds out as a `ui-code` sample. Shiki (the highlighter Astro ships) colours it at build time with
  `@strm/ui/code-theme.js`, whose roles are `--code-*` tokens on the structure scene's colours:
  elements steel, the system's class names in the accent, custom properties moss, keywords in
  weight, comments and punctuation quiet. No script, no borrowed editor theme. Rejected: a stock
  Shiki theme (its colours mean nothing here and ignore the theme switch), Shiki's dual themes (two
  palettes to keep in step with ours), a client-side highlighter.
- **Page styles are scoped with `@scope (.ui-page)`** in `styles/ui-docs.css`, so nothing there
  reaches the frame.

## Consequences

Adding a primitive is an entry and a `<Specimen>`; a test checks every entry has its section and
appears in the index. `/ui/primitives/` is gone (private, no inbound links outside the repo). The
home page's narrative rail with dots is no longer shown on `/ui`; the rail is shown in use, as
ticks. A later public catalogue can read the same data.

## Options rejected

- **Keep one long page with a table of contents**: still a bag; nothing makes sections alike.
- **Storybook or a docs generator** (rejected in ADR 0005 for its weight).
- **Leads only in the catalogue**: a second place for what the CSS header already says.
