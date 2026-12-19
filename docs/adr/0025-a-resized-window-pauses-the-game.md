# 0025. A resized window pauses the game

Status: accepted, 19 Dec 2026, by Jan, for `v2.0.4`. The behaviour is his; the words of the notice
are the lead session's draft for him.

## Context

The game's board is the window. A resize during play rescaled the board to the new window: the
bricks, the ball and the paddle took a new shape mid-game. Since narrow and wide screens race on
boards of their own (ADR 0024), a time has to belong to one board size, and a game that changes
shape under the player is neither fair nor pleasant.

## Decision

- Until the play starts (the flood and the fall), the board follows the window, as before.
- Once it starts, the board keeps its size and shape. A resized window draws it whole, scaled to fit
  and centred, on a quiet backdrop that shows as two bars, at the sides or above and below.
- A small change, at most 15% on each side (a browser's bar sliding in or out), is only fitted: the
  play goes on (Jan). A larger one, or any one across the 760 px line between narrow and wide,
  pauses, so small steps never walk a desktop onto the narrow side unnoticed (Jan). The rule is
  `asksOnResize` in `lib/board-screen.ts`.
- When it pauses, a notice asks: **Start over** (a new game that fills the window) or **Play on**
  (between the bars). Escape plays on; returning to the board's own size takes the bars and the
  notice away. The pointer still steers over the bars.
- On the end card a resize only fits the board; there is no play to pause.
- The time keeps the board's size it was played at (ADR 0024), so the "narrowest width" rule there
  is no longer needed during play.

## Options rejected

- **Rescale on the fly** (as before): the game changes under the player, and a time could be set on
  one board and saved as another's.
- **Always restart on a resize**: punishes an accidental resize, a rotated tablet, a browser bar
  sliding in.
- **Play on without asking**: the player would not know why the board shrank.

## Consequences

- Pausing makes the wall clock longer than the play clock, which the shared board already allows.
- The notice's words are drafts (`i18n/cover.ts`, `game.resized`); Polish falls back to English.
