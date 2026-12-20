# 0021. The game's shared board

Status: accepted, 18 Dec 2026, by Jan. After playing round 2 of the cover's game (#317, PR #378) on
his phone and laptop he asked for the scores in the cloud now, and picked the recommended option of
each of three questions: cheap thresholds against cheating, names shown at once with a Hide in the
panel, and its own pull request on top of #378.

Amended 20 Dec 2026, by Jan: the page that saved a time can remove it (below).

## Context

The MVP kept its board in the player's browser (`localBoard`), behind a `Board` interface made for a
shared one. The Worker already has a D1 database (`strm-telemetry`), a rate-limit binding per use,
and a private panel behind a password. Previews share production's database.

The time is measured in the browser, so a request can claim any time. A full check (the browser
sends its seed and every input, the server replays `sim.ts`) would also have to trust the bricks the
browser measured from its own screen and font, and is several times the work.

## Decision

- **One board per stage, the ten fastest, of all time.** Every row carries the stage of the host it
  came from (`production` on strm.dev, `preview`, `local`), so previews never mix with production.
  Table `board` and `board_runs`, migration 0004.
- **Cheap thresholds against fakes:**
  - a game asks the server for a run on its first launch (`POST /api/board/runs`); a time is saved
    only with an unused run of the same stage, once;
  - the game sends the score and its play clock (the score is the clock plus 5 s for each lost ball,
    less 2 s for each crumb caught, so it may run past the wall clock); the clock can be no longer
    than what the server saw pass since the run, plus 2 s, and neither is shorter than 8 s (a
    perfect bot takes about 21 s on the cover). The run is spent only once the time passes (amended
    after review, 18 Dec 2026);
  - a rate limit per address (`BOARD_LIMIT`, 20 a minute), same-origin writes only.
  - A bot's time (`?play=bot`) goes to the shared board only on a local server, for the tests.
- **Names are shown at once.** They are cleaned (16 characters, one space) and checked against a
  short list of stems in English and Polish; a refused name leaves the run unused, so the player can
  try another. The panel lists every time (at most 50 per stage, production first) with **Hide**
  (`DELETE /api/board/<id>`, behind the panel's password); a hidden row stays on record.
- **The browser's board is the fallback.** When the shared board cannot be reached, or refuses a
  time, the game ends on this browser's board and says so.

## Amended 20 Dec 2026: the page that saved a time can remove it

Jan, on the end card of #453: a clear word that the time was saved, and a way to take one's own
entry back while the session lasts (#466).

- **The key is the run.** The page already holds the run's id in memory and the board's row already
  keeps it (`board.run_id`), so nothing new is stored and nothing is kept in the browser.
  `DELETE /api/board` with `{ run }`, same origin, under the save's rate limit, deletes the row of
  that run and stage. It is a real delete, not the panel's Hide: the visitor asked for it to be
  gone.
- **The run is freed**, so the same time can be saved again, under the same name or another.
  Removing is how a misspelt name is put right.
- **Only while the page is open.** The id lives in the page's memory; a reload, another game or
  another device cannot remove the time. After that, Hide in the panel is the way, on request.
- The run's id is never in an answer, in the panel or in the export.
- **A time outside the ten shows its real place** (Jan, the same day), counted over every time on
  that board: the read for the end card carries the player's time and the answer its place. The ten
  stay cached at the edge; the place is counted apart. This browser's board knows no such place and
  shows a dash.

Rejected: a key kept in the browser's storage (it would outlive the visit and mark the browser); a
new column with a removal token (the run is already that); Hide instead of a delete (the name would
stay on record after its owner took it back).

## Options rejected

- **A full replay on the server**: much more work for a game with no prize; revisit if the board is
  gamed in earnest.
- **Names held until Jan accepts them**: safe, but the player would not see themselves on the board.
- **No names**: no risk, little fun.
- **In #378**: that PR would grow and wait on the migration; this one can be reviewed apart.

## Consequences

- Jan applies migration 0004 to the remote database before the board works on a preview:
  `pnpm --filter @strm/site exec wrangler d1 migrations apply strm-telemetry --remote`. Until then
  the game ends on the browser's board, and the panel says the board could not be read.
- A determined player can still wait out a run and claim a time a little under what passed. Hide is
  the answer to that; a replay check is the next step if it happens.
- The cover's words for the board are drafts for Jan (`i18n/cover.ts`).
- Accepted limits, from the review of 19 Dec: the score is not tied to the clock (a claim of 8 s
  with a clock of 8 s passes 6 s after a run starts); a hidden time can show for up to 20 s more (10
  s cached at the edge, 10 s in the browser); the panel's 50 rows per stage count hidden ones.
- Only a failed save hands the visit to the browser's board (Jan, 2026-12-19). A read that fails or
  takes over 5 s shows the browser's board for that read alone, says so, and the save that follows
  still goes to the server.
