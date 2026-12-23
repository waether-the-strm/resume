# The feedback panel's visual language: the spec

The review panel (`/_feedback-review`) is built against this folder (ADR 0020, #338). It is a
read-only copy of the last round of a prototype made on 18 Dec 2026: Jan chose every look in it on
renders. When the prototype and this README disagree, the README wins; when the README is silent,
the prototype is the answer.

| Path                     | What                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `prototype/ceiling.html` | the panel with the fixture's 20 notes and 14 invitations, redrawn; open it from disk                       |
| `prototype/samples.html` | the same with the four sample sessions                                                                     |
| `prototype/layer.mjs`    | the source of the layer: `STYLE` holds every value, `SCRIPT` every behaviour. For reading, not for running |
| `renders/`               | 49 stills, numbered by section: `NN-name-1440-light`, `-390-light`, and `-1440-dark` for nine of them      |

The prototype is a style and a script laid over the panel as it rendered after #349; the script
rewrites the page in the browser. **The build renders the same on the server**, and uses script only
where the page has to react. In `layer.mjs` a later rule wins over an earlier one: rounds are marked
in comments ("round 5 ·", "round 9 ·"), and the last word on a part is the lowest one in the file.

Address parameters of the prototype: `?top` (do not jump to the variants), `all=1` (every card
open), `quotes=open`, `many=1` (18 quotes per card), `inv=open`, `light=now` (the light theme before
it was softened). The dark bar at the bottom belongs to the prototype, not to the design.

## What the prototype fakes, and the build must do properly

- **Flags per variant** are tallied from the quotes shown. Count them from the notes, in the report.
- **Creating invitations** is simulated: every "Auto" row gets the same variant. Call the existing
  `POST /api/invites` once per row, in order, so the server balances.
- **A failed creation** is a switch in the prototype's bar. Report the server's own reason.
- **The Invitations tile** is not refreshed after a creation. Refresh it, with the filter's counts.
- **The key's popover** is placed by script. Use the `popover` attribute and place it with CSS.
- **Everything is drawn by script.** Without JavaScript the built page must still show every fact:
  tiles, cards (all open), rows, invitations.
- **The New tile** only knows "first visit here". It has to show the count since the last visit,
  from the time the page already keeps (`fr-seen`).
- **On a phone the tiles fill the first screen.** They must not: see #359.
- Not drawn: an empty database, a variant with no ratings, a name long enough to break a row.

## The codes

| Kind                   | Code                                                                                   | Where                                                                              |
| ---------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| a score, 1 to 5        | a bar, tone 26 / 40 / 56 / 76 / 100 % of the scale                                     | histograms, a note's three bars, the scales of an open note                        |
| the variant that leads | the accent                                                                             | its favourite bar, its bar and letter in the Variants tile                         |
| a flag                 | a badge with the short form, full name and rule in the title                           | tiles, variant cards (with name and count), quotes, rows, an open note (with name) |
| a variant              | a letter: `Def`, `A`, `B`, …; the full name where there is room                        | rows, invitation cards, the one-by-one head, tiles                                 |
| a device               | an icon (phone, tablet, desktop), the environment in the tooltip                       | rows, the Devices tile, the quiet lists                                            |
| a date                 | `11 Dec, 00:54`; day and month alone on an invitation card; the full date in the title | everywhere but the page's own "Read …" line                                        |
| an invitation's state  | a swatch: answered 100 %, opened 56 %, not opened 26 % of the scale; revoked hatched   | cards, the filter, the Invitations tile                                            |
| "this person"          | the steel colour                                                                       | the bars of a quote's author while the quote is hovered                            |
| success                | the moss colour                                                                        | "3 invitations created.", a new card's outline                                     |
| danger                 | a red of its own, loud or quiet                                                        | Delete, Delete session, Revoke, the confirming button, a failure                   |

Short forms of the flags: `UnC` Understands but not convinced, `FJ` Feels junior, `QS` Quick scan.
The badges have one width, so the names after them line up.

## The colours

Local to the panel until #351 lifts them into strm-ui. One block, each written once as
`light-dark(light, dark)`. Contrast is measured against a card: white in the light theme,
`--p-coal-800` in the dark one.

| Role                      | Light                | Dark                 | Contrast, light / dark |
| ------------------------- | -------------------- | -------------------- | ---------------------- |
| scale, the strong end     | `#4d443a`            | `var(--ink)`         | 9.5 / the ink's        |
| scale, the weak end       | `#d6cfc3`            | `transparent`        | a mark, not text       |
| a plain bar               | `#8f8678`            | `var(--ink-mute)`    | 3.6, a mark            |
| warning, the fill         | `#f6cf47`            | `#3a3020`            |                        |
| warning, text on the fill | `#3d2c00`            | `#e6c376`            | 8.9 / 7.7              |
| warning, text on a card   | `#7a5400`            | `#e6c376`            | 6.8 / 10.0             |
| danger, the fill          | `#d90429`            | `#d90429`            |                        |
| danger, text on the fill  | `#ffffff`            | `#ffffff`            | 5.3 / 5.3              |
| danger, text on a card    | `#c8102e`            | `#ff4d5e`            | 5.9 / 5.2              |
| "this person"             | `var(--p-steel-600)` | `var(--p-steel-300)` | 5.3 / 7.4              |
| success                   | `var(--p-moss-600)`  | `var(--p-moss-300)`  | 5.4 / 8.4              |

A tone of the scale is `color-mix(in oklab, <strong end> <tone>, <weak end>)`. The loud danger fill
is the same in both themes: it does not turn into a pale tint in the dark one. Quiet danger at hover
is the danger text colour, a border of it at 55 % and a fill of it at 9 %.

## The sections

Each section names its renders; the issue that builds it is in brackets.

### Shared (#358)

Renders `20-confirm-delete`, `14-invitation-hover-revoke`. The colour block; the badge, the letter,
the icon, the date; danger in two volumes; a fade at `--motion-micro` with `--ease-out` on every
hover and every dimming; a theme switch in the head, beside the exports, a round quiet button with a
sun or a moon; a hovered note row keeps its card (a mix of the paper and the raised paper, not the
page's colour).

### Status (#359)

Render `01-status`. Five tiles in a row, two in a row when narrow. **New:** a figure and "since …",
or "first visit here". **Variants:** the leader's letter in the accent, "5 of 20 votes", one small
bar per variant, "1 of 5 with five ratings". **Flags:** how many notes carry one, then each badge
with its count. **Devices:** how many environments, the flagged ones as badge, icon and name, then
how many sessions recorded none. **Invitations:** the count, one stacked bar in the states' tones,
the four states with their swatches. A tile's label links to its section. The folded sections' heads
do not repeat the sentence a tile says.

### Variants (#360)

Renders `02-variants`, `03-variants-all`. The rail is 12.5rem in the build (9.75rem in the
prototype, whose scale ends were short: the real ones are a line each and wrap inside the rail;
5.25rem on a phone, without the scale ends) and sticks to the left; a card is 13.5rem (11rem on a
phone). In a card, top to bottom: the name and "N rated", with a control that folds it; the
favourite bar and figure, with its words under it; three histograms, five bars each, on a baseline,
the average to the right when there are five ratings; the flags as badge, name and count; the
quotes' count. A folded card is an upright strip: the name, the favourite figure, an upright bar,
the number of flags in the warning colour, a control that opens it. Three are open by default; "Show
all N" above the row opens every one.

### Quotes and the key (#361)

Renders `04-quotes`, `05-quotes-many`, `06-quote-lights-ratings`, `07-key`. A bubble is a quiet
panel with the quote, clamped at five lines; under it the author as a link to the note, the persona,
the short badges. Flagged quotes come first; three show; "+N more" opens the rest in a box of 22rem
that scrolls inside the card. Hovering or focusing a quote gives the bubble a steel edge at its
start (an inset line of 2px) and turns the author's bar in each of the three histograms steel. The
key opens from "Key" at the top of the rail.

### Notes (#362)

Renders `08-notes`, `09-note-hover`, `10-note-open`, `11-one-by-one`, `12-quiet-lists`. A row is
44px: the chevron, the letter, the name, three small bars, the friction in one line, the badges, the
device icon. On hover or focus the three numbers, the persona and the date come in at the right; the
row does not change height. On a phone the row has two lines and the friction is the second. Open,
the head keeps the letter, the name and the date; the body has the quote, each flag as badge and
name, "Persona", "Favourite", the three scales with a figure and no "/5", the follow-up, the
context, and a quiet "Delete session". One by one, the head is the letter, quiet, then the name
large, the date at the right. The two quiet lists use the row's grid; their Delete shows on hover.

### Invitations (#363)

Renders `13-invitations`, `14-invitation-hover-revoke`, `15-invitations-filter-dims`,
`16-invitations-hide-dimmed`. Four cards in a row at 1440, one on a phone. A card: the letter,
quiet, and the name large; the note; the state and the last date. On hover or focus the state row
gives way to "Copy link" and a quiet-danger "Revoke". The toolbar: the filter (All and the four
states, each with its swatch and count), "Hide dimmed" while something is dimmed, "Create
invitations" at the right.

### Create invitations (#364)

Renders `17-dialog`, `18-dialog-created`, `19-dialog-failed`. The head has the title and the
balance: a bar per variant, rated over open, the next one marked. The table: Name, Note (optional),
Variant, a control that removes the row. Under it the result line, the three keyboard hints, then
Cancel and "Create N invitations". After success the line is in the success colour, the dialog
closes after about a second, and the new cards stand first in the grid with a success outline. After
a failure the rows that failed stay, the name field is outlined in the danger colour and the line
says which were created and which were not.

## Measured in the prototype

At 1440: three cards, two strips and the rail are 976px wide, with no sideways scroll and no
overflow of the page. A note row is 44px (122px before) and a list of 20 is 956px. On hover the
facts of a row reach 228px on a desktop and are absent on a phone. Not checked: Safari, a touch
device.
