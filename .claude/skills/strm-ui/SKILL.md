---
name: strm-ui
description:
  The rules of strm-ui, the design system of strm.dev - token tiers, signal and text colour pairs,
  the theme and motion axes, how to add a primitive and how to show it at /ui. Use before changing
  anything in packages/strm-ui or writing styles in apps/site.
---

# strm-ui

Plain CSS in `packages/strm-ui/src`. No build step, no framework, no dependency on the site.
Decisions behind it: `docs/adr/0003` (CSS is the token source), `0004` (what came from jan-ui),
`0005` (documented at `/ui`).

## The three tiers

| Tier         | File                    | Names                                                                        | May read                 |
| ------------ | ----------------------- | ---------------------------------------------------------------------------- | ------------------------ |
| 1 primitives | `tokens/primitives.css` | `--p-*`                                                                      | nothing: raw values only |
| 2 semantic   | `tokens/semantic.css`   | roles: `--paper`, `--ink`, `--accent`, `--space-*`, `--type-*`, `--motion-*` | tier 1                   |
| 3 component  | `tokens/component.css`  | `--pill-*`, `--tiles-*`, …                                                   | tier 2                   |

Components (`components/*.css`) and `base.css` read tiers 2 and 3. Never a `--p-*`, never a raw
colour. `pnpm test` enforces all of this, and that every `var()` used is defined.

A component token exists only for a value that is a decision of that component. Everything else the
component reads from tier 2 directly.

## Colour

- Colour only where it means something. Lines sit between things, never around them.
- One colour, one meaning, across a whole view: the rule and its neighbours are in
  `.claude/skills/interaction-coherence/SKILL.md`, "One code for one kind of information".
- **Signal and text pairs.** `--accent` is a signal: lines, marks, type of 24px and up (3:1). Small
  coloured text uses `--accent-text` (4.5:1). The same for the notes.
- **Fill and on.** A surface filled with the accent is `--accent-fill`; text on it is `--on-accent`.
- `--ink-soft` is for marks and deliberately faint words. It is not a text colour.
- The accent is orange to Jan, whatever its primitives are called (`--p-red-*`). It is not the
  colour of danger or of an error: those get their own hue (tokens pending, #351).
- Every colour is written once: `light-dark(light, dark)`. Do not add theme blocks.
- A new or changed colour is a look decision: propose it, show it at `/ui`, Jan decides. `/ui`
  measures the contrast from the CSS; "Every pair below passes" must stay true.

## Axes on `<html>`

- `data-theme="light|dark"`: switches `color-scheme` only. No attribute: the system decides.
- `data-motion="reduced|full"`: reduced sets every `--motion-*` duration to `0ms`. No attribute:
  `prefers-reduced-motion` decides.
- A new skin is a new set of tier 2 values under a new attribute. It touches no component.

## Motion

Time every transition with a `--motion-*` role and an `--ease-*` curve. Then the reduced profile
stops it without the component knowing. Animate `translate`, `scale`, `opacity`; not layout.

**Motion is a default, not a garnish** (Jan, 11 Dec 2026). Every element that changes state —
disclosure, accordion, expandable row, panel, drawer, sheet, modal, menu, tooltip, toast — gets a
transition that explains the change: it grows from where it was opened, fades, slides from its edge,
folds back into what opened it. Jan is a user of his own site; good motion is part of the
experience, and strm-ui must make it the easy path:

- **Choose the motion by meaning.** Expanding content grows in place (height via
  `grid-template-rows: 0fr → 1fr` or `interpolate-size: allow-keywords` where supported, plus a
  short fade of the content). Overlays enter from their anchor or edge (`scale` from the origin, or
  `translate` from the edge) and leave the way they came. A surface that turns into another (modal →
  bar) uses a view transition or FLIP, so the reader sees one object.
- **Durations:** `--motion-micro` for hover and press, `--motion-enter` for appear and expand,
  `--motion-move` for things that travel. Exits a little faster than entrances. Subtle: small
  distances (a few px of travel, `scale` from about 0.96), never bouncy on working UI.
- **Reduced motion is respected by construction**: durations come from the tokens, so
  `data-motion="reduced"` and `prefers-reduced-motion` turn them to `0ms`. Do not add separate
  reduced code paths; never animate with JS timers that ignore the tokens.
- **Smooth on a mid-range phone:** compositor properties only (`opacity`, `transform`, `translate`,
  `scale`; `clip-path` with care); no layout thrash in JS; `@starting-style` and
  `transition-behavior: allow-discrete` for `display`/`dialog`/`popover` entry and exit;
  `will-change` only while animating. Check in DevTools' performance panel that nothing drops
  frames.
- **Reusable, not per component:** the patterns live in strm-ui (a disclosure/expand utility and
  enter/exit utilities for overlays, with tokens), and components use them. A component that changes
  state with no transition needs a stated reason in its pull request.

**A motion that is a model, not a transition** (a control that stretches, tears, bounces) is worked
out in script, frame by frame, and cannot be timed by a token. It is the exception, it is built in a
lab first (the `motion-lab` skill, ADR 0016), and it keeps the same promise another way: it asks
`prefs.motionAllowed()` and, when motion is off, shows the end state at once. strm-ui holds only its
look and its states (`ui-split`, `components/split.css`); the motion is a script of the site.

## Radii and nesting

Jan, 11 Dec 2026 (the feedback button, `docs/design/testing-flow/`):

- **Concentric radii are computed, never typed.** A container's corner is the radius of the child at
  that edge plus the padding between them plus the border:
  `--R: calc(var(--r-child) + var(--pad) + var(--bw))`. Change the padding or the child and the
  corner follows. A child with a round background at an edge (an icon button) makes that end round;
  a rectangle at an edge makes a soft corner. Keep these as component tokens, not numbers in rules.
- **No pill inside a pill.** A control that sits in the middle of a bar is a soft rectangle (a small
  radius such as 6–8px), not a fully rounded pill nested in a rounded container. Icon buttons in a
  panel's title bar are soft squares, and the panel's corner is computed from them.
- **A choice of a few is `ui-segs`** (ADR 0030): soft-rectangle options, the frame computed from
  them, one row that scrolls, a sliding fill. Do not write another segmented control in a page.
- **Balance the space.** Equal insets where the eye compares them (an icon in a card: the same
  distance from the top and from the side; align it to the top when the text runs several lines).

## Adding a primitive

1. Check it is needed by a real page, in its finished state. Take the values from the prototype.
2. `components/<name>.css`: classes prefixed `ui-`, states as `is-*`, parts as `ui-name__part`.
   Start the file with a comment that says what it is for and shows the markup.
3. Its decisions go to `tokens/component.css`. Phone values are overrides of those tokens in the
   media query there, not new rules in the component.
4. Import it in `components/index.css` (public) or `app.css` (only the private pages).
5. Show it at `/ui` (ADR 0031): an entry in `apps/site/src/lib/ui-catalogue.ts` (page, classes,
   files, token prefixes) and a `<Specimen id="…">` on that page with the real thing on its stage,
   composed the way a page uses it, with real copy. Its lead is the first paragraph of the CSS
   file's header unless the entry says it better; its tokens are read from `component.css` by
   prefix, so neither is restated. Use the system's own primitives on these pages (segments, the
   rail, stats, folds) rather than drawing look-alikes.
6. `pnpm test && pnpm check && pnpm build`, then look at it: 1280 wide, 390 wide, light and dark.

The layout that arranges primitives on a page belongs to the page, not to strm-ui.

## Not yet

Rail, blob and hint (they need the engine, phase 6). Font subsetting. A print profile for `/cv`.
