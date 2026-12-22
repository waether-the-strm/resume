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

- **Stage**, left: the pill. Holding the mouse on it strains it, and letting go on it tears it (the
  strain, below). A press that lasts, or focus and Space, splits. Enter follows the link to the CV
  (ADR 0018). Escape merges the pair back. (The two pills at rest that stood under it are gone: not
  needed, and in the way on a phone.) In its top corner three switches, **split**, **strain** and
  **hint**, each On | Off (all On), say how the pill answers a press and what it does when nobody is
  there; see "The stage's switches" below.
- **Panel**, right (#387). The top is three labelled rows: **motion** (Split | Strain | Hint, and
  Show), **play** and **view** (Light | Dark, Row | Column, sound, motion); then the line with its
  stage bar, scrubber and readout. Under it **more** (folded): one frame back and on, Hold at snap,
  loop, replay on change, and the words. Then the groups, **folded**, each with its name and how
  many settings it shows now, and at the bottom a **Settings as JSON** drawer, folded, with Copy
  JSON on its row (one press copies without opening it); Reset and the text are inside. Folded, the
  panel fits 900 px of height at 1440 wide, in each motion, and is 782 px (Split) and 563 px
  (Strain) tall on a phone. Which groups are open is not kept across reloads.
- **Three motions, a line each.** The switch at the top of the panel chooses whose play controls,
  stage bar, scrubber, readout and settings are shown. It is kept in the address, `?motion=strain`
  (not in storage); `?strain=<ms>` opens on Strain too, and `?motion=hint` and `?hint=<ms>` on Hint.
  - _Split_: Split / Merge, Replay, speed; its line is the split's clock, with the merge a segment
    off it. Its groups: Wind-up to Pressable in the order they happen, then Merge, then Ploop.
  - _Strain_: Hold (Off | Hold: the strain runs without a mouse), Tear (lets go on the pill: the
    split plays on from the playhead), speed. Its line is the time since the press, in milliseconds:
    the wait (`strainDelay`), the wind-up, the pull in (`strainRise`) and two seconds of hold,
    rounded up to a multiple of 500. Stages, from `strainStagesOf` in `knobs.ts`: **Wait**,
    **Wind-up** (the split's own, set there), **Pull in**, **Hold** with a tick for each jerk, and
    off the clock **Letting go**. Scrubbing holds the strain frozen at that moment (`strain(held)`,
    held = the line's time minus the delay; in the wait, the whole pill). While Hold runs, or a real
    mouse holds, the thumb and the readout follow `held()`; past the end the thumb waits at the end
    and the readout goes on counting. Its groups: Pull in, Hold, Letting go, Creak. A quiet line
    under the line says the wind-up and the gum's shape are set in Split.
  - Every setting belongs to one motion (a field on its group in `knobs.ts`) and to one stage of it;
    a test says so.
- **The stage bar**, over the scrubber, drawn from `stagesOf(timeline, params)` (Split) or
  `strainStagesOf` (Strain) in `knobs.ts` on the scrubber's own scale (the thumb has a fixed width,
  so a moment sits at the thumb's centre for that time). Spans are accent segments with gaps between
  them; moments (each strand letting go, the snap, pressable, rest; each jerk) are ticks. One more
  segment, after a gap to the right of the clock, is the merge (Split) or the letting go (Strain).
  Hover or focus thickens a stage and names it with its time. It is redrawn when the timeline
  changes and absent when the pair has no gum.
- **Filter by stage.** Tap a segment or tick and the panel shows only the settings of that stage and
  opens their groups; the chosen stage stays pressed and the rest dim. Tap it again, or press
  "Settings of: <stage> · Show all", and the groups fold back. Changing the motion clears it.
  - _Hint_ (#394): Play (runs one round now, without its wait), speed. Its line is the time since
    the round's count began: the wait (`hintWait`), each twitch, "pssst…", "hold me!" and the words'
    way back, in milliseconds. Stages, from `hintStagesOf` in `knobs.ts`: **Wait**, **Twitch**,
    **pssst…**, **hold me!**, **Back**. Scrubbing holds the round frozen at that moment
    (`hintSeek`); while a round runs by itself the thumb follows it. Its groups: Wait, Twitch,
    Words, Back and Creak. Where no mouse can hover the line has no "hold me!".
- **Show mode.** The Show button, or `?show` in the address (not in storage). The panel is put away
  and the pill has the page; a bar at the foot of the stage keeps the motion switch, the play
  controls, the speed, the line with its readout, and Panel to come back. They are the same
  controls, moved, not a second set. A stage names itself on hover and does not filter. Escape is
  not bound to it: it merges the pair.
- **The stage's switches.** `split`, `strain` and `hint`, On | Off, all On at first, kept in the
  address (`?off=split`, `?off=hint`, `?off=split,strain,hint`), through Show and the motion switch.
  They are switches of the bench like sound and motion, not settings in the JSON. They govern how
  the pill answers a press: strain Off, holding does not strain; split Off, a press does not tear (a
  click does nothing and does not follow the link; letting go on the pill after a strain eases back
  as letting go elsewhere does; Space does nothing; Enter still follows the link); both Off, a plain
  pill. The panel's own controls (Split, Replay, the scrubbers, Hold, Tear) keep working whatever
  they say; hint Off stops the pill hinting by itself, and Play still runs a round. In the
  controller they are the options `splits`, `strains` and `hints`, read at each press (`hints`,
  while it waits) and absent for the cover.
- **Only what applies.** A setting whose `shows` in `knobs.ts` says it does nothing now is hidden
  (Row hides the column's settings and the reverse; no squeeze hides the wind-up's time; one strand
  hides the order of letting go; a reach of 0 hides the strain's others). The layout in effect is
  the Column toggle or a screen of 760 px or less. Hidden settings keep their values in that
  layout's JSON. A group with none to show is hidden.
- **Settings** are kept in `localStorage` under `strm-lab-split-pill` (both records; an old stored
  single record loads as the row, and the column starts from its shipped defaults). The panel edits
  the record of the layout in effect. The JSON is `{ "row": {…}, "column": {…} }`; pasting that
  shape loads both, a single record applies to the layout in effect. `?set=key:value,key:value` lays
  settings over the stored ones.

A setting that is only on or off (`options` in `knobs.ts`) is a two-half toggle. So are Light |
Dark, Row | Column and Split | Strain, so the state is always readable.

Tuning: hold a moment with the scrubber, then move a slider; the held frame is redrawn live. To tune
the strain, choose Strain and switch Hold on: the strain runs without a mouse, and a slider moved
while it holds is in force on the next frame. Off lets go off the pill (the gum eases back); Tear,
or the real mouse, tears it. `?strain=800` in the address holds the strain as it is 800 ms into a
press, and `&after=60` the split 60 ms after letting go on the pill at that moment: for the film
tool, which reads the Split line's scrubber and readout (`lab__scrub`, `lab__readout`).

## The files

What ships is in `apps/site/src/scripts/split-pill/`, so the bench and the cover run the same code.
Only the panel and this README are in the lab's folder.

| File                                | What                                                                       |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `scripts/split-pill/params.ts`      | every setting: the row's record (`DEFAULTS`) and the column's (`COLUMN`)   |
| `scripts/split-pill/knobs.ts`       | each setting's slider, stage and explanation (the panel reads it)          |
| `scripts/split-pill/sim.ts`         | the motion, worked out ahead of time: geometry and settings in, frames out |
| `scripts/split-pill/shape.ts`       | a frame as SVG path data                                                   |
| `scripts/split-pill/ploop.ts`       | the sound, synthesised                                                     |
| `scripts/split-pill/strain.ts`      | the strain: a playhead on the split's frames, a function of the time held  |
| `scripts/split-pill/creak.ts`       | the creak: rubber stick and slip, synthesised, and its pure parameters     |
| `scripts/split-pill/hint.ts`        | the hint: what a moment of a round is, a function of the time since input  |
| `scripts/split-pill/hinter.ts`      | the hint's clock: when a round starts, runs and ends                       |
| `scripts/split-pill/split-pill.ts`  | the controller: measures, plays, hands over to the real buttons, keyboard  |
| `scripts/split-pill/sim.test.ts`    | unit tests of `sim`, `shape` and the settings (`pnpm test`)                |
| `scripts/split-pill/strain.test.ts` | unit tests of the strain, the creak's parameters and the new settings      |
| `scripts/split-pill/hint.test.ts`   | unit tests of the hint's round, its cut by an input and its settings       |
| `lab/split-pill/lab.ts`             | the panel                                                                  |

`sim`, `shape`, `strain` and `hint` are pure (`creak` has a pure part, `creakMoment`): no DOM, no
clock, no randomness in the motion. Only `split-pill.ts` touches the page.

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

**The strain** (#382). While the mouse, a pen or a finger is held on the pill, the pill strains as
if it were about to tear and does not, and creaks. Letting go on the pill tears it from where the
gum had got to. It is not a motion of its own: it is a playhead on the split's own frames, so there
is no second shape model and the tear that follows has nothing to match.

- _The playhead_ (`strain.ts`) is a pure function of the milliseconds held, with no clock and no
  randomness. Through the wind-up it runs with the clock, so the ends press in as in a split. It
  then rises towards a target on an ease-out (`strainRise`). The target is the end of the wind-up
  plus `strainReach` of the way to the ceiling, and the ceiling is `MARGIN_FRAMES` (3) before the
  first strand lets go, or before the snap when there is no strand to let go first: so no torn
  strand is ever on screen while it is held, at any setting. From there it jerks, in stick and slip:
  it creeps on, slips back by a share of the way pulled (`strainSlip`), and creeps again, at an
  uneven pace (`strainPace`; each jerk's length, slip and depth are a fixed sequence by its index),
  with a fine tremble on top (`strainTremble`). It never stands dead still. A reach of 0 turns the
  strain off.
- _The label._ The split fades the pill's words out in `labelOut` ms from the click, which for a
  pill held for a second would leave an empty blob. A split that began as a strain keeps the label
  through the wind-up and fades it at the same pace after (`labelAt`, of the time since the press,
  so it does not come back in a slip, and the tear carries on from it). A split that did not begin
  as a strain is unchanged.
- _Starting._ `pointerdown` with a mouse, a pen or a finger, the main button, no modifier key, the
  pill whole, motion allowed and a reach above 0. The strain begins `strainDelay` ms later if the
  press is still on; a press that ends sooner is a click as before. The audio context is created in
  the press (a finger's press does not let a browser start it, so it is woken again as the finger
  lets go). The link is not dragged while a press is on (`dragstart`), and a finger that stays opens
  no system menu on it (`contextmenu` for a touch, `-webkit-touch-callout` and `user-select` in
  `split.css`).
- _Letting go on the pill_ (`pointerup` within the pill's box): the split plays on from the
  playhead. No `show(0)`: the frame after the release is the frame before it, moved on.
- _Letting go elsewhere_ (the pointer leaves the box while held, `pointercancel`, Escape): the
  playhead eases back to 0 at `strainReturn` times its speed and the state lands on `whole`. Nothing
  splits and nothing follows the link; the click that still arrives is swallowed.
- _Not_ the keyboard, reduced motion: the controller is the cover's, and nothing new is loaded for
  it.
- _State._ `data-state="straining"`, with `data-moment` (ms) on the root, which the specs read. The
  idle merge does not run during a strain, and the pair is not open.

**The hint** (#394, #399). While the pill is whole it plays a round by itself, whatever the visitor
is doing, to suggest that something hides under it: it wobbles like rubber, then its words are
replaced by "pssst…", then "hold me!" is added, then its own words come back, round and round. The
pill stretches or shrinks to fit each set of words, on a spring.

- _The round_ (`hint.ts`) is a pure function of the milliseconds since its count began, of the
  settings and of the pill's measured size: `hintAt(time, params, { holdMe, cut, size })` says how
  far each set of words is in, 0 to 1, and the width and height the pill is drawn at. Defaults: wait
  3600 ms, two twitches (`hintTwitches`) 1800 ms apart (`hintGap`); "pssst…" 1200 ms after the last
  wobble has settled (`hintPssst`); "hold me!" 1200 ms after (`hintHold`); the words stay 4000 ms
  from the last coming in (`hintStay`); each change of words takes 800 ms (`hintRise`: the cover's
  own `cover-rise`, `--motion-scene` and `--ease-out`, as numbers, because the lab scrubs them); the
  next round 3600 ms after the words are back (`hintRest`); the wobble's creak 0.6 of the strain's
  (`hintVolume`). The outgoing words leave in the first half of a rise and the incoming ones start
  at its quarter, so two sets of words never stand on each other.
- _The rubber_ (`rubber.ts`) is damped linear springs, so each answer has a closed form in the time
  since it began and the answers add up: no integration, no state. Its constants are at the top of
  the module and are not in the panel (#399): the steps' damping 0.42 (an overshoot of about a
  fifth), the twitch's own 0.2 (each swing about half the one before: +13, -7, +3.6, -1.9 px at the
  cover's size, settled in 986 ms), one swing 280 ms, a twitch's first peak 9% of the pill's width.
  "pssst…", "hold me!" and the pill's own words each step the width to that of the words that stand
  there: the words as laid out (`measureHint`) plus the pill's own room at its ends. The height
  answers how far the width is from the width it is going to (thinner while wider, taller while
  narrower, by 0.3), so a settled pill has its own height at any width. "pssst…" moves aside for
  "hold me!" as far as the drawn width is between the two widths (`--hint-slide`), and "hold me!" is
  seen only once the pill has grown to take it. The pill is drawn, not laid out: the gum's body
  (`pillPath`, half-circle ends of half the height, so a pill at every width) about the middle of
  the pill's box, so the box and the root's box never change. The words are clipped to the pill as
  it is drawn, as a last guard.
- _It does not wait for the visitor_ (Jan, 19 Dec 2026: the hint matters, so everyone gets it,
  whatever they are doing). The count to the first twitch starts when the page is rendered, and
  again when the pair has merged back into the pill; a move of the mouse, a key, a scroll or a touch
  elsewhere changes neither the count nor a round that is running. The next round comes 3.6 s after
  the words are back.
- _A press on the pill_, however it comes (pointer, Space, Enter, a click), ends it at once and puts
  the pill's own words back with no animation, before the press is measured; then it is a press at
  rest. The same for the pair opening, motion switched off, a hidden document, the game.
- _The clock_ (`hinter.ts`) keeps the time, sleeps through the stretches where nothing moves and
  draws every frame only while a twitch, a rise or a spring runs. It starts on `setState("whole")`.
- _State._ `data-state` stays `whole`: the specs and a press read it as the pill at rest. The hint
  has an attribute of its own on the root, `data-hint`, with the moment: `twitch`, `pssst`, `hold`
  or `back`; absent between steps. The gum is out, drawing the pill, while it is set (strm-ui
  `split.css`).
- _The words_ are in `i18n/cover.ts`, written by the server on the root (`data-hint-pssst`,
  `data-hint-hold`); the script adds a box over the pill's words, `aria-hidden`, beside the link and
  not in it, that takes no room. The pill's own words are in a `.ui-split__label` box (arrow
  included) so they can rise out and back. The link's name is "Read the CV" all through.
- _Sound_: the wobble's creak (as loud as the pill moves) goes through `creak.ts` and
  `prefs.sound()`, but only through an audio context that is already running: the hint has no
  gesture to make one in. On a fresh load there is none, and the twitch is silent until a press on
  the pill has made one.
- _Where the strain cannot happen_ (`(hover: hover) and (pointer: fine)` does not match, or the
  reach is 0) the round says "pssst…" only.

**The creak** (`creak.ts`). Rubber creaks by stick and slip, so: a sawtooth pulse train, 26 Hz slack
to 62 Hz tight with a wandering rate, plus noise (the roughness, `creakRough`), rung through three
resonant band-passes at 1, 1.9 and 3.1 times `creakPitch` (to 4.2 kHz at most) that rise by up to
2.2 times as the gum tightens. Its loudness follows the playhead's speed (`creakMoment`, pure and
tested), so it creaks while the gum creeps and slips and is quiet where it holds. At each jerk a
short triangle squeak. It stops with a fade of 25 ms when the press ends; a tear plays the ploop at
the snap as before. It follows `prefs.sound()`, and `creakVolume` 0 is silence.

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
column alike. The return never starts mid-flight. Any pointer, key, focus, wheel, scroll or touch
input, inside the pair or outside it, and the page coming back into view start the count again. It
does not end while a mouse rests on a button of the pair, while a keyboard is on it, or while the
page is hidden. A frame held by the lab's scrubber is not merged. Escape merges at once. On a row
`mergeAfter` is 12000 ms and `mergeVolume` is 0.6. On a column both come from `COLUMN`: 12000 ms of
stillness, the row's, and 0.14. The history: 1500 ms on a column until 19 Dec, when the first
production rows showed the pair closing before a choice on phones; 3500 ms on both until 22 Dec,
when a visitor said it still closed too soon. A phone tap drops focus once the pair can be pressed,
so `:focus-visible` does not hold that return off. A keyboard open keeps the focus.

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
Every pointer press (tap, mouse, touchpad) and Space split, however short the press: until 19 Dec
2026 a press shorter than 10 ms followed the link, as a reader's synthesized press, and a touchpad's
tap was lost to that rule (ADR 0018, amended). A click with no preceding pointer event follows the
link. The pair and the SVG are hidden from readers while the pill is whole (`visibility: hidden`,
`inert`, `aria-hidden` on the gum). Once the pair is open its two controls are real, focusable and
named. The side that is not there is `visibility: hidden` or `inert`. Focus follows the object: the
pair's first control from `ready`, the pill when it is one. A pointer open on a narrow screen or a
coarse pointer drops that focus at `ready` instead, so a tap does not leave `:focus-visible` holding
the idle merge. Escape merges, also in mid-flight. A modified click still opens the link.

## Checked

- The strain (#382): unit tests sample the playhead every millisecond for ten seconds, in the row
  and the column, with one strand, two and the default number, at the defaults and at both ends of
  every strain slider, and it never reaches the first strand letting go or the snap; reach 0 keeps
  it at 0; the same input gives the same output; the tension is within 0 and 1; an old stored set
  loads. Playwright: a held mouse strains and the pair is not open, letting go on the pill tears it
  with no step back to 0, a quick click splits as before, leaving the pill (also coming back),
  Escape and the click after it, reduced motion, a touch press, a modified press, a reader's
  synthesized press, and the lab's Strain stage, Hold toggle and `?strain=`. Film sheets of the
  strain at held times and of the frames after letting go, row and column, light and dark, are in
  the pull request.
- `pnpm test`, `pnpm check`, `pnpm format:check` pass. Twelve tests here cover: the first and last
  frames, one snap, rest before the limit, a neck that only thins, strands letting go in order, the
  wave and the swell, every slider at both ends without a broken path, blending, pasted JSON, and
  that every setting has a slider with a stage and an explanation.
- In a headless browser, at the defaults: no errors; light and dark; 1280 and 390 wide; Enter to the
  CV, Space to split, Escape, Escape in mid-flight, focus; reduced motion; no JavaScript.
- The last frame against the real buttons: no visible step. About 0.6% of the pixels differ, in the
  anti-aliasing of the edges.

## Not checked, and known limits

- **Nobody has heard the creak, and nobody has watched the strain.** The synthesis runs without
  errors in a headless browser, which cannot hear it; the defaults were set from stills. The
  playhead is proven by numbers, the look by film sheets.
- **Touch** strains since 19 Dec 2026 (Jan; ADR 0016, "A finger strains it too"). Checked with a
  trusted touch in Chromium's phone emulation; the block of the system's sheet on iOS Safari is not
  run by any test here.
- **A cover with the mouse held for a long time** was run for a few seconds in specs, not for
  minutes.
- **Holes in the gum.** At the default reach the sheet of strands shows its holes open (they are
  there before any strand lets go): it reads as about to rip. A lower `strainReach` shows fewer.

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
`ready`, the lab on `rebuild`, then the cover (first behind a stage flag, `splitsPill`, deleted in
#317) with Playwright specs and the cover's script budget, then ADR 0016 brought up to date. After
that, in the lab: the new merge (answer 6), the vertical split (answer 7).

## Looking at a motion without watching it

For the hint: `--hint 6300,11900,13900,17900` holds the round at those moments (the lab at
`?hint=<ms>`); the moments of a round are on the lab's line.

`tests/lab-film.mjs` holds the motion at a list of moments and lays the stills out as one sheet:

```
node tests/lab-film.mjs http://127.0.0.1:4321/lab/split-pill/ --times 0,140,200,255,snap-6,snap+8,snap+60,max
node tests/lab-film.mjs http://127.0.0.1:4321/lab/split-pill/ --zoom --scheme light
```
