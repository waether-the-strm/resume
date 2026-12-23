# 0019. The feedback panel is one calm page

Status: accepted, 17 Dec 2026, by Jan. He chose the cheapest of three structures proposed for #338:
"for now I want the situation under control, so the cheapest, B, will serve best". The two larger
ones are parked (#346).

## Context

The review panel (`/_feedback-review`) grew one feature at a time and became one long page at one
weight. Measured on 17 Dec with the fixture (20 notes, 14 invitations): 10.3 screens on a desktop
and 15.8 on a phone; the first note 6.8 and 11.4 screens down; the first screen held the header and
the invitation form and nothing else. The page began with the rarest task (inviting) and ended with
the most frequent (reading what came in). The parts worked: an open note, "One by one", the
invitations. The measurements and the analysis are in the comment of 17 Dec on #338.

No real opinions are in yet. Jan wants the panel to support him now, and to grow into an analysis
tool only when there is something to analyse.

## Decision

- **One page, from the general to the particular:** the header, a status block, the persona filter,
  the variants, the notes, the invitations, the sessions without a note, the legacy notes.
- **A status block opens the page**: one short line for each question Jan comes with (what is new,
  the variants, the people, the devices, the invitations), each counted from what the panel already
  reads, each with a link to its section.
- **The variants and the invitations are folded** (`details` with `ui-expand`), each summary
  carrying its one-line answer. Nothing leaves the page: every piece of information and every action
  stays, at most one click away.
- **The notes stay open**, with their cards, "One by one" and the pager as they are. Lead,
  _default_, open to Jan: the wireframe folded them too; open, the most frequent task needs no click
  and its tested motion is untouched.
- **"New since the last visit"** is a marker the script adds from a time kept in `localStorage`.
  Nothing is recorded, and without JavaScript there is no marker.
- **Every section has one width**, and the panel keeps the strm-ui tokens and primitives.

## What this does not change

The data, the telemetry endpoint, `packages/feedback`, what is recorded, the exports, the addresses
of notes (`?note=`, `#note-…`), and reading without JavaScript: a folded section is a native
`details`, so it opens with a click and no script.

## Options rejected, for now

- **A, three views at their own addresses** (Overview, Notes, Invitations): answers more questions
  without a click and is short without JavaScript, at about twice the cost. Parked in #346; this
  page is its first step.
- **C, a list of people with a detail**: the cleanest model (an invitation, a visit and a note are
  three states of one person), and the largest rewrite. Parked in #346.
- **Three changes of content** proposed alongside (the variants in one table, a table of devices,
  each thing shown once): not decided, parked with them.
