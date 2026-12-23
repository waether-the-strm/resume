---
name: private-dashboard
description:
  How the private part of strm.dev (/_/) is built - the room model, the frame that draws every
  room's head, the one column, the panel's visual language, the two renderers (Worker pages and
  built pages), the stage's prefix, and the specs that measure it. Use before adding a room, a tile,
  a count or a page under /_/, before changing the frame or the feedback panel's layout, and before
  delegating such work.
---

# The private dashboard

Jan's private part of the site: one frame, many rooms. Decisions behind it: `docs/adr/0025` (one
prefix `/_/`, one gate), `docs/adr/0026` (rooms in one frame), `0019` and `0020` (the feedback
panel, the model for the look), `0022` (what the site measures). Read `docs/adr/0026` before
changing anything here: it holds the options that were rejected.

## The parts

| What                                         | Where                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| The rooms, as data                           | `apps/site/src/lib/private-rooms.ts` (`ROOMS`, `GROUPS`, `FOOT`)          |
| The shell's markup, as pure strings          | `apps/site/src/lib/private-shell.ts` (rail, bar, sheet, crumbs, scripts)  |
| A Worker page's document                     | `apps/site/src/worker/private-frame.ts` (`renderFrame`)                   |
| A built page's frame                         | `apps/site/src/layouts/Private.astro`, `components/PrivateFrame.astro`    |
| The frame's layout and the shared page rules | `apps/site/src/styles/private-frame.css`                                  |
| What only built pages need                   | `apps/site/src/styles/private-page.css`                                   |
| Routing behind the gate                      | `apps/site/src/worker/private.ts` (`handlePrivate`, `renderRoom`)         |
| What the badges count                        | `apps/site/src/worker/private-fresh.ts` (`freshOf`, `freshAttr`)          |
| What the rail and the tiles read             | `apps/site/src/worker/private-overview.ts` (`loadOverview`)               |
| The app layer of strm-ui                     | `packages/strm-ui/src/components/{nav,count,tag,stat,switch}.css`         |
| The measuring specs                          | `tests/specs/private-shell.spec.ts`, `private-pages.spec.ts`, `private-*` |

`private-rooms.ts` and `private-shell.ts` import neither the Worker nor Astro. Keep it so: both
renderers draw one markup from them.

## The contract of a room's page

Every room, whoever draws it, meets these. The specs measure them; a new room joins the specs.

1. **The head is the frame's.** Crumbs, the title, the room's actions at the end of the title's row,
   one line under the title. A Worker room passes `title`, `tools`, `meta` (HTML strings it has
   escaped) to `renderFrame`; a built page passes `title` or `heading`, `meta`, `tabs` to `Private`.
   No room draws a title, a kicker, a "read at" header, a back link or a theme switch of its own.
2. **One column, one left edge.** `--pf-column` (62rem, the panel's measure) is the widest a head or
   a body gets, and it starts at the rail. No room centres itself or brings outer padding. What must
   bleed to the column's edges reads `--pf-gutter`; what is sticky or scrolled to under the phone's
   bar reads `--pf-bar` (the bar's whole height).
3. **The same place in every room.** At 1280x800 the crumbs' top is y=48, the left edge x=280, the
   title's top y=79. At 390x844 the bar is 69px, the padding 16px, the title's top y=132, and
   nothing overflows sideways. A compact page (a full-screen lab) has only the bar.
4. **A room that is one thing has no fold round its content and no heading repeating its title.** A
   count that would sit in such a heading goes into the head's line.
5. **The look follows the feedback panel.** Section headings are `pf-h2` (the panel's `.fr-h2`),
   quiet lines `pf-meta`, the first paragraph `pf-lead`, tiles `ui-stat` in `pf-tiles` (raised
   paper, no border, a label row, the figure, a line), rows `pf-rooms`. Tier-2 tokens only. A room's
   own rules carry a short prefix of its own (`us-` for Usage, `ph-` for placeholders, `fr-` for the
   panel) and are passed as `style`; they never restyle a `pf-` or `ui-` class.
6. **The rail is the same in every room**: the same items, one stored theme (the site's key,
   `strm-theme`), Sign out where Access is the gate.
7. **Layout that depends on width uses a container query on the main column**, not a media query:
   from 761px the rail takes 15.5rem of the window. Dialogs may size against the viewport.
8. HTML is the product: the page is complete without JavaScript and under reduced motion.

## A badge counts only what is new

Jan's rule (22 Dec 2026, #545). A number in the rail is news, never a total: the entries, events and
status changes of a room that this browser has not seen yet. Totals grow and say little there; they
belong on the Overview's tiles.

1. **One state, two marks.** The rows a badge counts are marked in the room in the badge's colour
   (`.pf-fresh`, Jan 22 Dec): a soft wash, a light frame drawn inside the edge (the row's size never
   changes), and the row's arrow, or an icon on its left (`data-fresh-icon`), in `--count-ground`.
   No dots, no bar. A folded list with a new row inside colours its own arrow. The badge and the
   marks are the same rows and go together.
2. **What is news.** What comes from outside: a note, a session without a note, a tester opening a
   link or answering, a time on the board. Jan's own steps (make, revoke, restore, delete, hide) are
   not news to him.
3. **"Seen" is per room and per browser** (`strm-private-seen` in localStorage; phone and computer
   count apart). Opening a room's whole view starts a visit (`strm-private-visit` in
   sessionStorage). In it a row clears where it is seen: a row with an arrow when it is opened, any
   other row after 2.5 s fully on screen. Its mark fades in place (motion roles, so at once under
   reduced motion) and the badge drops by one; a reload keeps what was cleared. Going to another
   page of the panel ends the visit and clears the rest with the badge. A room is seen up to the
   time its data was read. A filtered view (a persona, one invitation, the revoked list) marks what
   it shows and leaves the room unseen. A room never opened here counts from the panel's old
   `fr-seen`, else the last 7 days.
4. **How a room joins.** `fresh: true` in `ROOMS`; its times in `freshOf`
   (`worker/private-fresh.ts`), from what the page already read; each row carries `freshAttr(...)`
   (`data-fresh-at`, `data-fresh-key`); an arrow is a direct `.ui-expand__trigger` child. The
   frame's script (`lib/private-shell.ts`) does the rest; a room never writes its own "seen".
5. **The same data in every room (#508).** A page that does not show a room's rows builds only what
   its badge needs (`loadOverview`: `loadRailNotes`, the invitations, `BoardStore.recent`), not the
   whole report: fewer rows returned and parsed, though D1 still scans the events table to find
   them. The board's badge, and the marks in its room, are the request's stage only
   (`stageOf(url)`); the notes and the invitations have no stage yet (#441). A built page (the Lab,
   the Design system) has no data of its own: its frame asks `/_/api/fresh.json` once per page view
   (`FRESH_PATH`), behind the gate. The endpoint carries the times only, never the rows' keys (an
   invitation's key is the secret in a tester's link); only a gated Worker page's `#pf-fresh`
   carries keys, for the room it is. A refusal there carries no password challenge (a preview's
   built pages are outside the gate), and a failure draws no badge. A built page never marks a room
   seen.
6. Badges need JavaScript, so without it the rail has none; the Overview's totals stay readable.

## Adding a room

1. **The model first.** A new entry in `ROOMS`: `id`, `path`, `title`, `group`, `status`, one
   `line`, and `ref` (the issue or ADR). A room not built yet is `soon` (dimmed in the rail) or
   `planned` (hidden until "Show planned"), with `will` and `sketch`: facts from its issue or the
   roadmap only, and a sketch never carries a number.
2. **When it is built**, set `status: "live"`, drop `will` and `sketch`, and give it a route. A
   Worker room joins `WORKER_ROOMS` in `private.ts` and a branch in `renderRoom`; a live room with
   no route falls through to the 404. A built page sets `page: true` and uses the `Private` layout.
3. **A Worker room is two files**: a pure function from rows to plain data, with unit tests
   (`usage-reading.ts`), and a renderer from that data to `{ body, style?, script?, meta?, tools? }`
   (`private-usage.ts`). The renderer never reads a database.
4. **Its numbers.** A read is for the request's stage (`stageOf(url)`), never for every stage. A
   read that fails renders "could not read", an empty one says so plainly; neither fails the page. A
   number for a tile is its own count query, not the length of a list read for another purpose
   (#508; the board's tile is `BoardStore.countSince`, a `COUNT(*)`). No name, no visit id, nothing
   that joins two visits (ADR 0022).
5. **Its specs.** Draw it from its renderer with a fixture and serve it with `page.route`, as the
   existing specs do: light and dark, 1280 and 390, axe, no overflow, the contract's numbers against
   the Overview. Real rows never enter the repository: fixtures only.

## The two renderers, and the stage's prefix

Worker pages exist only behind the Worker; built pages (the lab, `/ui`) are static. A production
build renders a built page at `/lab/…` or `/ui/…` and moves it under `/_/` afterwards
(`privatePrefix`, ADR 0025), while every link it draws already carries the prefix.

- Compare a link with the page's own address only through `pagePath` / `isSamePage`
  (`private-shell.ts`). A plain string comparison works on a preview and fails on production.
- The specs run on a build without the prefix. Before a release that touches a built page, build
  once with `STRM_STAGE=production pnpm build` and read `apps/site/dist/_/`: the pages are only
  under `/_/`, the rail's links carry the prefix, the current tab and room are marked, Sign out is
  drawn, and the home page links no frame CSS.
- The frame's CSS ships with the private pages only: the build writes strm-ui's app layer and
  `private-frame.css` to `dist/_/app.css` (`lib/app-css.ts`, `astro.config.mjs`). The Worker serves
  that one file before the gate: it holds nothing private, and behind the password gate it doubled
  the count of every page load (#559). The public CSS budget (`tests/perf-budget.ts`) must not grow;
  a private primitive never goes into the site's base.
- The site's `Base` layout brings the public styles onto a built page. A page's scoped rule (for
  example `p { margin: 0 }`) outweighs a `pf-` class: check computed styles against the Overview
  rather than assuming the class applies.

## Before changing the look

Render every room first, at 1280 and 390, and measure it (`getBoundingClientRect` of the crumbs, the
head, the title, the first block of the body, the bar). The placement faults of 21 Dec were found in
those numbers, not by reading CSS. Show Jan the before and after side by side, saved locally; he
judges the look on the preview.

## Delegating work here

Several agents can work at once when the frame's contract is merged first and each owns whole files:
the frame and the rooms it draws itself; the panel (`worker/feedback-page*`); the built pages. See
the `session` skill, "Several agents on one integration branch".
