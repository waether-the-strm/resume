# 0024. A board for narrow screens and one for wide

Status: accepted, 19 Dec 2026, by Jan, for `v2.0.4`. Narrow and wide, by the board's width, not the
device, was the lead's recommendation and Jan agreed; the times saved before the split went on the
narrow board by his choice.

## Context

The game's shared board (ADR 0021) was one list for everyone. Jan saw that on a narrow screen good
times come much more easily: the bricks are the cover's words, and under 760 px the cover sets them
in more, shorter rows, while the ball and paddle scale with the board's area. A phone and a desktop
were racing on different games.

## Decision

- Two boards, **narrow** and **wide**, split at **760 px of the board's width**, the cover's own
  line (`Cover.astro` turns narrow at `@media (max-width: 759px)`). The board is the game's view, so
  a tablet held upright plays on the narrow board. The line lives in
  `apps/site/src/lib/board-screen.ts`, shared by the game and the Worker.
- Every time keeps the board's **exact size** (`w`, `h`) next to its board (migration 0006), so a
  third board or a fair conversion can come later, from real rows.
- If the window is resized during a game, the narrowest size it was played at counts. Superseded by
  ADR 0025: once the play starts the board keeps its size, so the time keeps it too.
- The times saved before the split (since `v2.0.1`) went on the **narrow** board, size unknown
  (Jan).
- The browser's own board, used when the shared one fails, is split the same way
  (`strm-play-board-narrow`, `strm-play-board-wide`); the times it kept before, under
  `strm-play-board`, are read as the narrow board's.
- The end card names its board ("Fastest on narrow screens", "Fastest on wide screens"); the in-game
  menu shows the board of the game being played.

## Options rejected

- **One board with a handicap** (a better bonus on a desktop, a worse one on a phone): fair only if
  the real gap is known, and it is not; any factor would be a guess and easy to dispute. The stored
  sizes are what would let it be measured.
- **Mobile, tablet and desktop**: a third line without data to place it. Possible later from `w`.
- **By device type** (user agent, pointer): the difficulty is the geometry, not the device.
- **Old times on neither board, or on the wide one**: Jan chose the narrow one.

## Consequences

- Migration 0006 must be applied to the remote database **before** the release that carries this:
  `pnpm --filter @strm/site exec wrangler d1 migrations apply strm-telemetry --remote`. It only adds
  columns, so the code before it keeps working. Without it the new code cannot read the board, and
  the game ends on the browser's board.
- The size is the browser's word, like the time. The panel shows it beside each time, so an odd one
  can be hidden.
- A page loaded before the release asks for the board without a screen and gets the wide one; its
  save, without a size, is refused and kept in that browser.
