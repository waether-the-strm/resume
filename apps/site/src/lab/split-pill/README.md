# The pill that splits

A lab. The cover's one filled pill, "Read the CV", does not go anywhere when pressed: it stretches
like gum, thins where it is pulled, tears with a ploop, and lands as two buttons, the filled one and
a quiet one beside it. Jan's idea, 16 Dec 2026; he has seen it run and it is going into the site
(decision record: `docs/adr/0016-the-pill-that-splits.md`).

It is on `rebuild` (ADR 0017), in the lab, which previews and local builds show and production does
not. Bringing it onto the cover is #305.

## Run it

`pnpm dev`, then `/lab/split-pill/` (listed on `/lab/`). The bench is
`apps/site/src/pages/lab/split-pill.astro`.

- **Stage**, left: the pill. A press that lasts, or focus and Space, splits. Enter follows the link
  to the CV (ADR 0018). Escape merges the pair back. (The two pills at rest that stood under it are
  gone: not needed, and in the way on a phone.)
- **Panel**, right: Split / Merge, Replay, speed down to 0.1×, a scrubber over the whole motion, one
  frame back and on, Hold at snap, loop, replay on change, sound, motion, light / dark. Then every
  setting as a slider, each with a tooltip that says **When** in the motion to watch ("When · Pull")
  and what a change does. The panel edits the record of the layout in effect (the Layout toggle, or
  a screen of 760 px or less). Switching layout shows that layout's values. At the bottom both
  records as JSON, `{ "row": {…}, "column": {…} }`: Copy JSON hands both over. Pasting that shape
  loads both; pasting a single record applies it to the layout in effect. Settings are kept in
  `localStorage` under `strm-lab-split-pill` (both records; an old stored single record loads as the
  row, and the column starts from its shipped defaults).
- **The stage bar**, over the scrubber, drawn from `stagesOf(timeline, params)` in `knobs.ts` on the
  scrubber's own scale (the thumb has a fixed width, so a moment sits at the thumb's centre for that
  time). Spans (wind-up, pull, after the snap) are accent segments with gaps between them; moments
  (each strand letting go, the snap, pressable, rest) are ticks. One more segment, after a gap to
  the right of the clock, is the merge: the split played backwards. Hover or focus thickens a stage
  and names it with its time. It is redrawn when the timeline changes and absent when the pair has
  no gum.
- **Filter by stage.** Click or tap a segment or tick and the panel shows only the settings of that
  stage (groups open while it is on and go back after); the chosen stage stays pressed and the rest
  dim. Click it again, or press "Settings of: <stage> · Show all" at the top of the panel. Nothing
  is remembered across reloads.
- **Only what applies.** A setting whose `shows` in `knobs.ts` says it does nothing now is hidden
  (Row hides the column's settings and the reverse; no squeeze hides the wind-up's time; one strand
  hides the order of letting go). The layout in effect is the Column toggle or a screen of 760 px or
  less. Hidden settings keep their values in that layout's JSON.

A setting that is only on or off (`options` in `knobs.ts`) is a two-half toggle. The transport row's
Light | Dark and Row | Column are too, so the state is always readable.

Tuning: hold a moment with the scrubber, then move a slider; the held frame is redrawn live.

## The files

What ships is in `apps/site/src/scripts/split-pill/`, so the bench and the cover run the same code.
Only the panel and this README are in the lab's folder.

| File                               | What                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `scripts/split-pill/params.ts`     | every setting: the row's record (`DEFAULTS`) and the column's (`COLUMN`)   |
| `scripts/split-pill/knobs.ts`      | each setting's slider, stage and explanation (the panel reads it)          |
| `scripts/split-pill/sim.ts`        | the motion, worked out ahead of time: geometry and settings in, frames out |
| `scripts/split-pill/shape.ts`      | a frame as SVG path data                                                   |
| `scripts/split-pill/ploop.ts`      | the sound, synthesised                                                     |
| `scripts/split-pill/split-pill.ts` | the controller: measures, plays, hands over to the real buttons, keyboard  |
| `scripts/split-pill/sim.test.ts`   | unit tests of `sim`, `shape` and the settings (`pnpm test`)                |
| `lab/split-pill/lab.ts`            | the panel                                                                  |

`sim`, `shape` and `ploop` are pure: no DOM, no clock, no randomness in the motion. Only
`split-pill.ts` touches the page.

In strm-ui: `.ui-pill.is-quiet` (`components/pill.css`, accepted by Jan, shown at `/ui/primitives`)
and `ui-split` (`components/split.css`), with their tokens in `tokens/component.css`.

## How it works

**HTML first.** The server renders one pill, a plain link, and the pair hidden beside it
(`split-pill.ts` shows the markup). Without the script it is that link. With motion off the pair
takes the pill's place at once. Below 760 px, or with `is-column`, the pair stands in a column and
the pill splits up and down (below, "The column"). When the pair is neither one row nor one column,
there is no gum.

**Measured, not assumed.** Both ends of the motion are real elements styled by strm-ui. The
controller measures the one pill and the two it becomes, and the gum is drawn between those boxes.
Copy, language, font and tokens can change without touching the code. It measures again on resize
and when the font arrives.

**Worked out ahead of time.** `simulate(geometry, params)` runs damped springs at 120 frames a
second and returns the whole motion as a list of frames, with the index of the snap. So the same
settings always give the same motion, the snap's moment is known before anything moves, any frame
can be shown alone (the scrubber, the film tool), and merging is the same frames played backwards.
Playback blends between frames, except across a tear.

**The model.** Two bodies (capsules) joined by a neck. In order:

1. _Wind-up._ The ends press in and the pill fattens.
2. _Pull._ Both bodies leave for a place past where they will rest. The neck thins as it lengthens
   (`neckShare`), the bodies squash and their edges bow (`swellPull`).
3. _Strand by strand_ (several strands only). The neck is a sheet of strands with holes between
   them. Each strand thins on its own and lets go at its own share of the pull; what is left of it
   is two stubs that draw back, and the body's end caves in behind them.
4. _Snap._ The last thread lets go. The ploop. The swell is kicked, a wave starts at the tear.
5. _After the snap._ The bodies spring back to where the buttons rest (recoil). Their height, their
   swell and their torn ends spring back to a capsule on a looser spring (jelly). The wave runs out
   along both bodies and dies. The right half drains from filled to its line. The two labels arrive.
6. _Rest._ The last frame is exactly two capsules, and the real buttons take over.

**Drawing.** `shape.ts` builds contours (lines and cubics) and traces them. At rest it writes the
cubics as they are. While the bodies swell or the wave runs it walks each contour in small steps and
bends every point by one field, a function of position, so straight edges bow too and all the pieces
of a shape bend together. With several strands a path is many contours laid over each other, all
wound the same way, filled as their union.

**The SVG exists only while it moves.** At rest the buttons are plain DOM with their strm-ui paint.
During the motion they keep their words and lose their paint, and the gum is drawn behind them. The
labels ride their bodies (they move and squash with them). The quiet pill is three layers: its line,
its ground, and the fill that drains away over both.

**Sound.** `ploop.ts`: a burst of filtered noise (the tear), a sine whose pitch falls (the body), a
second sine whose pitch rises (the bubble). A strand that lets go before the snap pops higher and
quieter. Sound follows the reader's preference (`lib/prefs.ts`); the audio context is created in the
click.

**The merge** (#314). The split played backwards, at `mergeRate` (3.6×). Its sound is the ploop
turned round (`unploop`): the bubble falls, the body rises from where it landed to where it began on
a swelling envelope, and the tear closes it, at `mergeVolume` of the volume, played when the
backwards clock crosses the snap. Strand pops are not played on the way back. The pair also merges
by itself: an idle timer starts when the open has landed (state `split`) and merges it after
`mergeAfter` ms (0: never), so `mergeAfter` is how long the pair stands still, on a row and on a
column alike. The return never starts mid-flight. Any pointer, key, focus, wheel or touch input,
inside the pair or outside it, starts the count again. A frame held by the lab's scrubber is not
merged. Escape merges at once. On a row `mergeAfter` is 3500 ms and `mergeVolume` is 0.6. On a
column both come from `COLUMN`: 1500 ms of stillness (Jan's 2000 ms, then half a second off the
return) and 0.14. A phone tap drops focus once the pair can be pressed, so `:focus-visible` does not
hold that return off. A keyboard open keeps the focus.

**The column** (#315). On a phone the pair stands one above the other, so the pill splits along the
vertical axis. Not the row turned round: the bodies are still horizontal capsules, and the neck
joins their long flat edges, so it is a wide sheet of strands from the first frame, even with
`strands` 1. `simulate()` runs the same model with its axis turned (`Geometry.axis`): `l0`, `cl`,
`cr`, `r1` are y positions, and `h` and `h2` are half the width of the upper and the lower body,
which grow from the one pill's width to their own while they are pulled. `shape.ts` builds the
contours in a turned frame (x along the split, y across), so the strands and the holes are the same
code, and the trace turns them back. A column body has round ends and two flat edges; the corners at
the edge the sheet hangs from are square while the sheet is as wide as it, round off as the outer
strands let go, and are the capsule's after the snap. The swell bows the bodies' flat edges along
the axis, and the wave runs across them from the last strand. The pull is `columnPull`: there is
less room above and below the pill than beside it. The wind-up presses the pill flatter and wider.
The CSS makes the column on purpose (`split.css`), both pills as wide as the wider. In the lab, the
Row | Column toggle, or `?column` in the address.

Where it tears from is `columnHang`: the middle (0), where the pill rests between the two and both
halves leave it, or the top (1), where it rests where the upper pill does (the controller sets
`is-hanging`, and `split.css` puts the pill at the start of the box); it tears across its middle,
the upper half stays and the lower one drops. `columnBalance` shifts the upper half's pull, as a
share of `columnPull`, in either mode: below 0 the lower half drags it down before the snap and goes
as much further itself, so the neck still stretches as far; above 0 it tears away upward as well,
and the snap comes sooner. In the simulation the upper body's pull is
`columnPull × ((hangs ? 0 : 1) + columnBalance)` and the lower's `columnPull + max(0, −that share)`;
the neck snaps at the same length either way. A row ignores both. The shipped column hangs from the
top: `columnHang` 1, `columnBalance` −0.15, `columnPull` 67. The column plays `COLUMN`, a complete
record of its own; `paramsFor(column)` picks it, and the row plays `DEFAULTS`. A lab slider writes
the record of the layout in effect, so moving a shared key in Column does not change the row.

`?set=columnHang:1,columnBalance:-0.3` in the address lays those settings over the stored record of
the layout in effect: for the film tool, and to send one setting as a link.

**Pressable before it is still.** The simulation names the frame from which the pair can be pressed
(`ready`): its words are in and every edge of both bodies stays within `readyPx` of its button to
the end. The wave and the jelly may still run. At Jan's settings: snap 542 ms, pressable 842 ms,
still 2550 ms. The panel's readout says it and the stage bar has a tick there.

**Accessibility.** The pill stays the link the server rendered, "Read the CV", to the CV (ADR 0018).
The script does not turn it into a button and does not set `aria-expanded`. Enter follows the link.
A pointer press that lasts (tap, mouse) and Space split. A press shorter than 10 ms, decided on
`pointerup`, follows the link: a reader's synthesized `pointerdown`, `pointerup` and `click` arrive
in the same task. A click with no preceding pointer event follows the link. The pair and the SVG are
hidden from readers while the pill is whole (`visibility: hidden`, `inert`, `aria-hidden` on the
gum). Once the pair is open its two controls are real, focusable and named. The side that is not
there is `visibility: hidden` or `inert`. Focus follows the object: the pair's first control from
`ready`, the pill when it is one. A pointer open on a narrow screen or a coarse pointer drops that
focus at `ready` instead, so a tap does not leave `:focus-visible` holding the idle merge. Escape
merges, also in mid-flight. A modified click still opens the link.

## Checked

- `pnpm test`, `pnpm check`, `pnpm format:check` pass. Twelve tests here cover: the first and last
  frames, one snap, rest before the limit, a neck that only thins, strands letting go in order, the
  wave and the swell, every slider at both ends without a broken path, blending, pasted JSON, and
  that every setting has a slider with a stage and an explanation.
- In a headless browser, at the defaults: no errors; light and dark; 1280 and 390 wide; Enter to the
  CV, Space to split, Escape, Escape in mid-flight, focus; reduced motion; no JavaScript.
- The last frame against the real buttons: no visible step. About 0.6% of the pixels differ, in the
  anti-aliasing of the edges.

## Not checked, and known limits

- **Nobody but Jan has heard the sound.** The synthesis runs without errors; the defaults were set
  blind.
- **The motion was reviewed as stills**, not as playback, by the session that built it. Jan has
  watched it play.
- **Extreme settings** can give angular shapes. The tests only prove the paths are well formed.
- **The buttons cannot be pressed until the motion ends**, about 960 ms at the defaults, because the
  wave has to die away first. `waveDecay` shortens it.
- **No gum when the pair wraps** between 760 px and the width of the row: the swap is instant.
- **The column is not tuned.** Its defaults are the row's, with `columnPull` 36 px, and were set
  from stills. Jan tunes it on a phone, and chooses the middle or the top (#324).
- **Merging** is the split played backwards. It was not designed as a motion of its own.
- Transport buttons, toggles in the transport row, checkboxes and the Words fields have no tooltips.

## Jan's answers, 16 Dec 2026

1. **The settings**: the row's set is `DEFAULTS`, the column's is `COLUMN`. He will tune further. A
   new JSON of both layouts replaces them as they are: `row` becomes `DEFAULTS`, `column` becomes
   `COLUMN`. A single record replaces the layout it was tuned in.
2. **The pair**: left, filled, "Boring, gimme some fun!", opens a micro game (not built yet). Right,
   quiet, "noo, I really want to see your CV!", goes to the CV.
3. **The quiet pill**: accepted.
4. **Where the modules live**: maybe a package of special effects. To be weighed, pros and cons.
5. **Pressable sooner**: as soon as the pair stands, worked out, not typed in. Done (`ready`).
6. **Merging**: not the split backwards. The left pill falls down out of view; the right one turns
   back into the one pill, with the same mechanics and some of the same settings, and goes back to
   its place. Automatic after a set time, or never (0).
7. **Phones**: split along the vertical axis, where the pair stands in a column.
8. **The lab**: a place on the site for his experiments (ADR 0017).

## Bringing it into the site (#305)

One pull request each, into `rebuild`: the quiet pill, `ui-split`, the modules with Jan's settings,
`ready`, the lab on `rebuild`, then the cover behind `splitsPill(stage)` with Playwright specs and
the cover's script budget, then ADR 0016 brought up to date. After that, in the lab: the new merge
(answer 6), the vertical split (answer 7).

## Looking at a motion without watching it

`tests/lab-film.mjs` holds the motion at a list of moments and lays the stills out as one sheet:

```
node tests/lab-film.mjs http://127.0.0.1:4321/lab/split-pill/ --times 0,140,200,255,snap-6,snap+8,snap+60,max
node tests/lab-film.mjs http://127.0.0.1:4321/lab/split-pill/ --zoom --scheme light
```
