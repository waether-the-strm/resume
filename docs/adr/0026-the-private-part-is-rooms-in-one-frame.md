# 0026. The private part is rooms in one frame

Status: accepted, 21 Dec 2026. Jan asked for a routing and a frame for the private part (#496), saw
the preview of #500 in the afternoon, asked the same evening for every room to become one thing, and
on its preview said to release it as built: he will use it and send remarks. Most choices below were
made by the lead session so the agents could build; his word accepts them as a whole, not one by
one. What he changes after using it amends this record.

## Context

The private part, `/_/` (ADR 0025), was a set of loose views: an index of three links, the feedback
panel as one long page with a look of its own, the lab and the design system's catalogue in the
site's layout, raw rows as JSON. No page led to another, none said where one was, and each placed
itself: one at the window's edge, one centred, two in columns of their own.

## Decision

- **Rooms are data.** One model (`lib/private-rooms.ts`) lists every room with its address, group,
  status and one line. `live` is the real thing; `soon` is dimmed and has a placeholder; `planned`
  is hidden until "Show planned" and has one too. A placeholder says only what its issue or the
  roadmap says, and its sketch carries no number.
- **One frame, two renderers.** The shell is pure strings (`lib/private-shell.ts`), drawn by the
  Worker's document for its pages and by an Astro component for the built pages (the lab, `/ui`). On
  a desktop a rail on the left, grouped (Testing, Game, Reading, Making, Shipping); on a phone a top
  bar with the room's name and a Menu that opens the same list as a sheet. Without JavaScript the
  rail is links below the content.
- **Each room is an address**: `/_/` the Overview, `/_/feedback/` Notes, `/_/feedback/invites/`
  Invitations, `/_/game/board/` Board, `/_/usage/` Usage, `/_/lab/`, `/_/ui/`. Invitations and the
  Board were sections of the panel's page and are rooms; old anchors are sent on.
- **The head belongs to the frame**: crumbs, the title, the room's actions at the end of the title's
  row, one line under it. A room does not draw its own.
- **One column**, 62rem (the panel's measure), starting at the rail. No room is centred. Every room
  has its crumbs, title and left edge at the same place.
- **A room that is one thing is not a fold** and has no heading repeating its title.
- **The feedback panel is the model for the look**: its section headings, quiet lines, raised
  surfaces and tiles. The Overview's tiles and the placeholders follow it.
- **One stored theme** for the whole private part, under the site's key: a choice made here is the
  site's in this browser.
- **The Usage room reads one table** (`usage_events`, this stage's rows) and was built before #441
  on Jan's word: that table already says which stage a row is from.

## Options rejected

- **Tabs across the top** in place of a rail: no room for groups and counts, and the panel is used
  on a laptop. It was the first of three questions put to Jan on #496 (the others: what the Overview
  shows, the rooms' names). He did not answer them one by one: the recommendations were built as
  defaults, and he released the result.
- **Each room keeps its own header and width.** It is what there was: three ways to place a page,
  and the title jumped from room to room.
- **A centred column.** With a rail on one side the content then sits off the title on wide screens
  and moves when the window grows; a column that starts at the rail does not.
- **The frame only on the Worker's pages**, the lab and `/ui` left in the site's layout: walking
  into them would lose the rail and the way back.
- **Folds kept in Invitations and Board.** A fold round a whole room is a second title and a click
  before the content.
- **A theme of its own for the private part** (the panel's `fr-theme` key): a choice made in Notes
  was lost in the Lab.

## Consequences

- A new room is an entry in the model, a route, and a body: the frame gives it the head, the column
  and the rail. The rules are the `private-dashboard` skill.
- The specs measure the contract (`private-shell`, `private-pages`, the panel's): a room that places
  itself fails them.
- A built page is rendered without the stage's prefix and served with it on production. What
  compares addresses goes through one function; a production build is read before a release that
  touches such a page (found on 21 Dec: the current tab was unmarked on production only).
- The rail's counts are not yet the same in every room (#508): the built pages have none, and the
  board's week is counted across stages.
- The words in the heads' lines ("N invitations", "N times shown"), the tab row's look and the Usage
  room's order are drafts until Jan has used them.
