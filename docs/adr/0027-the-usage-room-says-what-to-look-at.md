# 0027. The Usage room says what to look at

Status: accepted, 22 Dec 2026. Decided by Jan on two local wireframes drawn from production's rows
(#415): he could not use the first, said the second holds, and added that it must not speak of
phones only. The page's details below (the thresholds, the catalogue) were set by the lead session
and are his to change after using it.

## Context

The first Usage room (ADR 0026, `v2.0.7`) drew ten sections of bars, one under another, ordered by
the questions of ADR 0022. Jan asked for a presentation that helps him understand, compare and
interpret, through one lens: friction, difficulty and unclarity, so that the design system and the
layouts get better.

The first wireframe answered with a full analytical page: a switch for four comparisons, a ranked
list, the journey moment by moment, single visits as timelines. Each part had been agreed in the
abstract. On the page, together, they were noise: he did not know where to start. He is a front-end
developer and a designer, not an analyst; he wants the page to hand him conclusions and a trend, and
he will do the deeper analysis in conversation with a model.

## Decision

1. **The room's first screen is at most three findings.** Each is a plain sentence with its count as
   "x of y", a small sketch of the screen with the spot marked, one dot per visit, and one word for
   the trend: better, worse, the same, too early to say. Nothing else is on a card.
2. **Findings come from a catalogue of frictions, by fixed rules** (`usage-findings.ts`): each
   friction names its screen, who could have met it and who did. They are ranked by visits affected,
   one per spot, never under a minimum. The page interprets nothing beyond the catalogue's sentence.
3. **A trend compares the period with the one before it**, and says "too early" when either side is
   small. The room opens on seven days.
4. **One strip shows the path** (arrived, pressed, chose, played, finished) and where most leave.
5. **One switch: all, phone, desktop.** The cover behaves differently under a finger and under a
   mouse, and nearly all visits so far are phones; without the switch the page describes phones and
   calls it everyone. A side with too few visits says so and shows only the path.
6. **"Copy for AI"** puts the aggregated reading and a starting question on the clipboard: the deep
   analysis happens in a conversation, not on the page. Aggregates only, as ADR 0022 has it: no
   rows, no visit's id, no name.
7. **The ten sections stay, one link away** ("All the numbers"), until the detailed view replaces
   them.

Agreed for later, not built now:

- **The detailed view is divided.** Sections stay closed until asked for (tabs, an accordion, or
  what the content needs), with a rich set of filters; the comparisons of the first wireframe become
  filters. Its state (section, filters, highlight) lives in the address.
- **A model built into the room (#517)** opens the right view and talks from what is on screen; it
  does not only write about the data. It gets a short structural description of each screen
  (elements, states, motion as numbers, which event each reports), generated from the code where it
  can be, and a tool that calls the reading, so numbers come from code.

## Options rejected

- **The analytical page of the first wireframe.** Complete and unusable for its one reader.
- **Three layouts to choose from, again.** The first round offered variants of the same density; the
  problem was the density, so the second round offered one page.
- **Percentages.** At tens of visits a share misleads; "x of y" and dots keep the size in view.
- **The browser's built-in model for the analysis.** Desktop Chrome only, heavy on the machine, and
  a small model reads small counts with confidence. It may suit #51.
- **Sending rows to a model.** The reading is aggregated before anything leaves.

## Consequences

- A new friction is a row in the catalogue with a test, not a new chart.
- The catalogue is an opinion about what counts as friction; a thing it does not name is not shown.
  "All the numbers" and the conversation with a model are the way to find what it misses.
- "A wish for all of it" is not a brief. When Jan cannot choose between parts, the next step is a
  smaller page, not a page with every part (the log of 22 Dec).
- Aggregates may go to an outside model's provider (Jan, 22 Dec: the figures are not secret). Rows
  still do not leave. The note to visitors (#152) says so when the built-in model is built (#517).
