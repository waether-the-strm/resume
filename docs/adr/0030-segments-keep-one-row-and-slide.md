# 0030. Segments keep one row, scroll sideways, and their fill slides

Status: accepted, 22 Dec 2026. Decided by Jan on PR #553, from a phone screenshot of the Invitations
filter, then on renders and the preview.

## Context

The state filter in Invitations and the "List / One by one" toggle in Notes were the same control,
written twice in the panel's own CSS (`.fr-mode`, `.fr-seg`): a pill frame with pill options. On a
phone the filter wrapped to two rows; the frame turned into a rounded rectangle and the pill-shaped
chosen option no longer fitted its corner.

## Decision

- **One primitive in strm-ui, `ui-segs`** (app layer, `components/segs.css`), with its behaviour in
  `@strm/ui/segs.js`. Both places use it; the panel keeps only its own spacing and counts.
- **Always one row.** When the column is narrower than the options, the track scrolls sideways
  inside the frame; the edge with more behind it fades, and the chosen option is scrolled into view.
- **Every option is a soft rectangle** (`--radius-control`), and the frame's corner is computed from
  it (option + padding + border), so the outer options sit concentric in the frame's corners. The
  same corner for every option: the chosen one looks the same wherever it is.
- **The chosen fill is one shape that slides** and resizes to a new choice (`--motion-move`), and
  each label is lit exactly where the fill covers it. No slide on load; under reduced motion it
  jumps; without JavaScript the chosen option fills itself.

## Consequences

The Notes toggle lost its pill shape with the filter. The private frame inlines the module's source
into its script (Worker pages have no bundler), so `segs.js` must stay self-contained; a unit test
runs its source alone. The tokens sit in the public token sheet with every other component's, within
the home page's CSS budget.

## Options rejected

- **Wrapping to more rows** (what it did): the frame's corner cannot match options on two rows.
- **Smaller corners on the outer options only**, pills inside: two shapes for one control, and a
  pill inside a pill (the strm-ui skill's rule against it).
- **A fill that fades from option to option**: it does not say where the choice went.
- **Label colour switched by a timed transition**: midway the labels sat in the wrong colour over
  the wrong ground; the split at the fill's edge is readable in every frame.
