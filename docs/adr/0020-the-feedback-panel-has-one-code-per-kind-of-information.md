# 0020. The feedback panel has one code for each kind of information

Status: accepted, 18 Dec 2026, by Jan ("go, buduj", #355). The decisions were made on renders, over
eleven rounds of a local prototype; the comments on #338 record each round.

## Context

The panel built as one calm page (ADR 0019, #349) put the parts in the right order. Jan's first look
found that it still read as noise: the variant cards, "one of the most important things for me",
were heavy side by side, the status sentences were invisible to him as text, and the same fact was
drawn differently from section to section. He reads shapes and colours before words.

## Decision

**One kind of information, one code**, the same in every section of the page:

- **A score** is a bar whose tone grows with the score, 1 to 5. In the light theme the scale runs
  from sand to umber, so no bar is black; in the dark theme it is the ink.
- **The variant that leads** (most favourite votes) is the accent.
- **A flag** is a short badge (`UnC`, `FJ`, `QS`) in the warning colour, a strong yellow in the
  light theme. Where there is room its name stands beside it, without a second background.
- **A variant** is a letter (`Def` for Default); **a device** is an icon with the environment in its
  tooltip; **a date** is day, month and time, with the year in its tooltip.
- **An invitation's state** is a tone of the same scale: answered, opened, not opened; revoked is
  hatched.
- **"This person"** is the steel colour: a quote under the pointer lights its author's ratings.
- **Danger** is its own red, never the accent, in two volumes. Loud, a filled red at rest, is the
  click that destroys: the confirming button of a dialog. Quiet is a button that opens that
  confirmation or sits in a list: calm at rest, the danger tone on hover or focus, at once where
  there is no hover.

**The layout:**

- The status is five tiles: New, Variants, Flags, Devices, Invitations.
- The variants are one row of cards on one level, in a container as wide as the screen, centred,
  scrolling sideways. Labels are said once, in a rail that stays at the left; a card holds data
  only. Three cards are open and the rest fold to upright strips; the rule that folds is fewest
  favourite votes, then fewest ratings, then the configured order.
- Quotes are message bubbles under a count: flagged first, three shown, the rest in a box that
  scrolls. The key is a popover drawn in the codes it explains.
- A note in the list is one line; its secondary facts come in on hover without changing its height.
  An open note says each thing once. Sessions without a note and the first form's notes are rows of
  the same grid.
- Invitations are a grid of small cards with their actions on hover. A filter by state dims what
  does not match (0.1, and 0.5 under the pointer); a switch takes the dimmed cards out of the grid.
- Invitations are created in a dialog with a table driven from the keyboard, which stays open while
  the person works, reports, then closes.
- Every hover and every dimming fades at `--motion-micro`. The head has a theme switch.

**Where the colours live.** In the panel, as one named block written with `light-dark()`. They are
lifted into strm-ui later (#351), as Jan asked on 18 Dec: the design system is updated from this
panel, afterwards. Until then they are not shown at `/ui`.

**The spec** is `docs/spec-panel/`: the last round of the prototype, its renders, and a README with
the values and with what the prototype fakes.

## Rejected on the way

- Labels repeated in every card ("columns"): Jan chose the rail.
- Flags grouped in one warning panel: they read better one by one.
- A badge on a coloured background of its own row: two backgrounds did not help.
- A standing "How to read" panel: it repeated the rail; the key became a popover.
- Bubbles for a person's own note: right in a small card, wrong where the note is the subject.
- A filter that removes cards: dimming shows the set the filter cut from.
- Danger in the accent's primitives, then a crimson that turned pale pink in the dark theme: both
  read as the accent, which is orange to Jan. One saturated red fill in both themes.
- A pale warning fill: too weak on the warm tones of the softer light theme.
- Score bars from grey to black: "too contrasty and a little gloomy" in the light theme.

## Left open, on purpose

- The accent means both "selected" (segmented controls) and "leads" (variants). Settled with #351.
- The variant letter is ink in a list row and quiet beside a large name.

## What this does not change

The data, the telemetry endpoint, the invitations API, `packages/feedback`, what is recorded, the
exports, the addresses of notes, and reading without JavaScript. The structure of ADR 0019 stands:
one page, from the general to the particular.

## Consequences

- The page's code is split by section first (#357), so each section is one small file.
- The shared codes are built once (#358), then the sections apply them (#359 to #364).
- The colours are a debt to the design system until #351, kept in one block so the lift is one move.
