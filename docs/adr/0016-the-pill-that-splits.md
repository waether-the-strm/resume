# 0016. The pill that splits: a motion worked out ahead of time, with no animation library

Status: accepted by Jan, 19 Dec 2026 (proposed on 16 Dec). Jan asked for the interaction, saw it run
in the lab and said it is going into the site; the same evening he answered the open questions
(below, "Jan's answers"). The points marked _default_ were settled by the lead session while
building the lab; he accepted the record with them. With the acceptance he sent the hint back for
more work; its section below records the second build (#401), which he has not yet seen in motion.
What changed since 16 Dec is in "The strain (18 Dec 2026)", "The release (19 Dec 2026)" and "The
hint (19 Dec 2026)". Code and how to run it: `apps/site/src/lab/split-pill/README.md`. Bringing it
in: #305.

## Context

Jan wanted the cover's one filled pill, "Read the CV", to be a showpiece of the design system: when
pressed it does not navigate, it stretches both ways like gum, thinner where it is pulled, and tears
into two buttons of similar size, the filled one and a new quiet one (the accent as line and ink on
the page's ground). A ploop goes with the tear. After the first run he added three things: the
bodies' straight edges should swell or thin in motion, a wave should run through the outline from
the tear, and the tear should pull like cheese between two slices of pizza, with holes that lengthen
and strands that let go one by one. He suggested SVG and "GSAP or something like it", and asked for
a control panel so that he could tune it and hand back the settings as JSON.

The rules that bind the answer: the rendered HTML is the product, and no JavaScript and reduced
motion get the finished page (ADR 0009); `strm-ui` and `narrative` depend on nothing; a dependency
is not added from memory; colour and look are Jan's decisions, shown at `/ui`.

## Decision

**The motion is a pure function, worked out before anything moves** (_default_).
`simulate(geometry, params)` runs damped springs and returns every frame of the motion and the index
of the snap. Playback picks frames by time. This is what makes the rest possible: the same settings
always give the same motion; the sound is scheduled from a moment known in advance; any frame can be
held, which is how the lab's scrubber and the film tool work and how the motion can be unit tested;
merging is the same frames backwards.

**No animation library** (_default_). The shape is a model, not a morph: two bodies, a neck whose
thickness is a function of its length, strands that tear at their own moments. Springs and a path
builder are a few hundred lines of TypeScript with no dependency.

**Both ends are real buttons; the SVG exists only in between** (_default_). The server renders the
one pill as a link and the pair hidden beside it. The controller measures those elements and draws
the gum between their boxes, so copy, language, font and tokens can change without touching it. At
rest there is no SVG: the last frame is exactly two capsules and the DOM takes over. The pill and
the pair share one grid cell, so nothing around them moves.

**One outline, bent by one field** (_default_). The outline is built from lines and cubics and, at
rest, written as they are. While it moves it is walked in small steps and every point is bent by a
function of its position: the swell and the wave. With several strands a shape is several contours
filled as their union. A field of position bends them all alike, so they cannot come apart.

**The sound is synthesised** (_default_), as the stop clicks are: filtered noise, a falling sine, a
rising sine. No file. It follows the reader's sound preference.

**The quiet pill** is `.ui-pill.is-quiet`: the same box as the filled pill, its line an inset shadow
so that both measure the same. Accepted by Jan, 16 Dec 2026; shown at `/ui/primitives`.

**The pair can be pressed as soon as it stands** (Jan). The simulation names the frame (`ready`)
from which the pair's words are in and every edge of both bodies stays within `readyPx` of its
button to the end; the wave and the jelly may still run. It is worked out from the motion, not typed
in, so it follows the settings. At Jan's settings: snap 542 ms, pressable 842 ms, still 2550 ms (on
the test's 122 by 40 px pill; the cover's pill is wider, and its own times are not measured).

**The settings are Jan's** (Jan): the set he tuned in the lab's panel is `DEFAULTS`
(`scripts/split-pill/params.ts`). A new set from the panel replaces it as it is.

**The pair, in Jan's words**: the filled button, "Boring, gimme some fun!", opens a micro game; the
quiet one, "noo, I really want to see your CV!", goes to the CV.

**Behind a flag until the game exists** (Jan). `splitsPill(stage)` (ADR 0013): production's cover
keeps the one link to the CV and loads none of the pill's code; previews and local builds have the
split, the left button going to a stand-in, `/play/`. **Ended on 19 Dec 2026**: the game exists, the
flag is deleted and production gets the split ("The release", below).

**The column** (#315; Jan's answer 7, the rest _default_). Where the pair stands one above the
other, the pill splits along the vertical axis, by the same model with its axis turned: the bodies
stay horizontal capsules and the neck is a sheet between their long flat edges. The column is made
by CSS below 760 px (the site's narrow layout), not by wrapping, with both pills as wide as the
wider. The one pill stays centred in the box, so it tears both ways, up and down. It has its own
pull, `columnPull`, shorter than the row's. Below that width the pair is always a column, even where
a row would fit.

Where the column tears from is a setting, so Jan can choose it by eye (17 Dec, his request; the
default was the middle then; since #329 the column plays Jan's set, in which it hangs). `columnHang`
1 hangs the pill from the top: it rests where the upper pill does (`is-hanging`, strm-ui), tears
across its middle, the upper half stays and the lower one drops away. `columnBalance` shifts the
upper half's own pull, as a share of the pull, in either mode: below 0 the lower half drags it down
before the snap and goes as much further itself, so the neck stretches as far; above 0 the upper
half tears away upward on energy of its own, and the snap comes sooner. Jan asked for one slider for
both directions, "the balance of the masses"; it is not strictly a mass, since the stretch is kept
on the drag side and added to on the other, which is what each of his two pictures describes. A row
ignores both.

**A lab is a page of the site** (_default_, then ADR 0017): real tokens, real components, the
settings as one flat record with a slider, a phase and an explanation each, and JSON out and in. The
method is the `motion-lab` skill. Labs live on `rebuild`, behind `showsLab(stage)`.

## Options rejected

- **GSAP (with MorphSVG).** It tweens between shapes that exist. It does not know that a neck thins
  because it lengthens, or when a strand lets go; that model would still have to be written, and
  then the library is only a clock. It would be the site's first runtime animation dependency, on
  the cover, for that.
- **The goo filter** (blur and a colour matrix over a few shapes). Cheap and blobby, but it softens
  every edge, it cannot carry a crisp 1.5 px line for the quiet pill, text inside it smears, and the
  last frame cannot equal a real button.
- **CSS only** (`clip-path`, `border-radius`, transitions). No neck, no strands, no tear.
- **Physics at run time** (springs stepped in the animation frame). Simpler to start, but the motion
  then depends on the frame rate, cannot be scrubbed or tested frame by frame, and the snap is not
  known in advance.
- **A stand-alone HTML sketch**, as the earlier labs were. It would copy the tokens and the font,
  drift from them, and leave nothing to bring into the site.

## Consequences

- The cover gains the pill's script: 7.6 KB gzip (17.5 KB raw) when this record was written, about
  11.7 KB gzip (30.7 KB raw) with the merge, the column and the strain. Until 19 Dec production
  loaded none of it. Its cost on a mid-range phone is not measured yet.
- The pair cannot be pressed until it stands (`ready`), about 0.84 s at Jan's settings.
- The tear is drawn along one row or one column. A row that wraps, above 760 px, has no gum.
- Tuning is by eye and by ear. Nobody but Jan has heard the sound.

## Jan's answers, 16 Dec 2026

To the questions this record left open, the same evening:

1. **Where the modules live**: perhaps a package of special effects. Pros and cons to be weighed
   before deciding; until then `apps/site/src/scripts/split-pill/`, from where a move is a move of
   files (`sim`, `shape` and `ploop` depend on nothing).
2. **The second button**: see "The pair, in Jan's words" above.
3. **The settings**: his set, see above. Phones: he will test there first.
4. **Presses sooner**: yes, as soon as the pair stands; see above.
5. **Merging**: not the split played backwards. The left pill falls down and out of view; the right
   one turns back into the one pill, with the same mechanics and some of the same settings, and goes
   back to its place, ready to split again. Merging happens by itself after a set time, or never
   when that time is 0. **Amended by Jan, 17 Dec 2026**, after testing it in the lab: the split
   played backwards looks right at about 3.6× (`mergeRate`), so the merge stays the split backwards,
   for now. With it, optionally, the matching sound, perhaps the ploop reversed. The pair merges by
   itself after a few seconds without input from the reader: long enough to press one of the two,
   not much longer. The falling pill is not built.
6. **The lab page**: `/lab` is a place for his experiments (ADR 0017).
7. **Phones**: the pair stands in a column there, so the split should run along the vertical axis.
   Much more code, worth it for the effect.

## The strain (18 Dec 2026)

Jan's idea, 18 Dec 2026 (#382): while the mouse button is held on "Read the CV", the pill moves as
if it were trying to tear in half and does not, creaking like stretched rubber: a hint that there is
more behind the button. His decision the same day: **letting go on the pill tears it**, from where
the gum had got to.

**Decision.** Holding the mouse or a pen on the pill for longer than `strainDelay` (150 ms) strains
it; letting go on the pill plays the split on from there; letting go anywhere else (the pointer
leaves the pill, the press is cancelled, Escape) eases the gum back to the one pill and nothing
happens, and the click that still arrives is swallowed. The strain is a playhead on the split's own
frames, a pure function of the time held (`strain.ts`): through the wind-up, a rise towards a share
of the way to the first strand letting go (`strainReach`), then stick and slip in uneven jerks with
a tremble. Its ceiling is a few frames before the first strand lets go, so no torn strand is on
screen while it is held, at any setting; a reach of 0 turns it off. There is no second shape model,
and the tear has nothing to match: the frame after the release is the frame before it, moved on. The
creak is synthesised (`creak.ts`, as the ploop is), follows the gum's speed and tension, and follows
the reader's sound preference. The pill's words, which the split fades in 120 ms from the click,
stay through the wind-up for a split that began as a strain, so a held pill is not an empty blob.
Every setting is in the lab's panel under the stage "Strain", with a Hold toggle that keeps it going
without a mouse.

**Option rejected: letting go springs back, and only a short click splits.** The hold would then be
only a tease: a long press would never pay off, the reader who held it to the end would be sent back
to where they started, and the click that ends a press would have to be silenced, which is the event
a pointer user expects to do something. With the decision above, holding is a slow way of the same
action, and a quick click is unchanged.

**Not changed.** The split's own motion and defaults, the merge, the keyboard (Space and Enter stay
as ADR 0018 has them), a reader's synthesized press (shorter than 10 ms, it follows the link; that
rule went the next day, ADR 0018 as amended), and reduced motion (no strain, no creak).

**Cost.** The cover's script grows by 2.3 KB gzip (6.7 KB raw).

**Answered by Jan, 19 Dec 2026**, after trying it on the preview:

- **The look and the creak**: accepted as they are, the sounds too. They were set from stills and by
  synthesis; he may polish them in the lab later.
- **Production**: the strain goes out with the split ("The release", below).

**A finger strains it too** (Jan, 19 Dec 2026, after `v2.0.1` was out and his phone showed "pssst…"
with no "hold me!"). Until then a touch press did not strain, because a long press on a phone opens
the system's menu on a link, and the question was left open for him. His answer: the strain on touch
as well, with the system's menu blocked, because "this button opens nothing, it is only a control of
the interface". So:

- a touch press strains like a mouse's or a pen's: held past `strainDelay`, let go on the pill to
  tear it, slid off it or cancelled (a scroll that starts under the finger) to ease back;
- on the pill the script has taken over, a finger that stays opens no menu and no sheet for the
  link, selects no words and does not lift the link to drag it: `contextmenu` is cancelled for a
  touch, and strm-ui's `ui-split` sets `-webkit-touch-callout: none` and `user-select: none` once
  the script has written `data-state`. A mouse's right click and the menu key keep the menu of a
  link, and without the script the pill is a plain link with everything a link has;
- the hint says "hold me!" wherever the strain is on, a phone included.

What it costs: on a phone the pill's link can no longer be opened in a new tab or copied from the
pill. It was the way to the CV only for a reader with no script, who keeps it.

**Options rejected:** other words on a phone ("tap me!"), which would name a lesser thing than the
pill does; leaving the round at "pssst…", which promises something and shows no way to it.

Not checked on a device when this was written: the block of the system's sheet on iOS Safari is a
CSS property that only that browser reads, and no test here runs it. A trusted touch in Chromium's
phone emulation strains, tears on letting go, eases back when it slides off, and a tap still splits.

## The release (19 Dec 2026)

The game the filled button opens is built (#317: the game, its shared board by ADR 0021, its menu;
on `rebuild` since 19 Dec). Jan's decisions that day:

- **The flag goes.** `splitsPill` and `removedWhenPillIsWhole` are deleted: production's cover has
  the pill that splits, its strain and the game. `/play/` ships as the place the filled button's
  link goes with no JavaScript and under reduced motion; it is not indexed.
- **It goes out as `v2.0.1`**, on Jan's signal. `v2.1.0` stays the premiere's.
- **The words stand for now**: "Boring, gimme some fun!", "noo, I really want to see your CV!" and
  the game's words. If he changes them, later.
- **Other browsers and devices are checked after the release, not before.** His reason: the site is
  in development and the campaign has not started, so a quick release is worth more than a perfect
  check. Not checked when it went out: iOS Safari, Android, Firefox, a pen, a screen reader during
  the game.

**In the lab** (#387, the same day): the panel shows the split and the strain as two motions with a
line each, has a show mode without the panel, and the stage has a switch for each animation. None of
it changes the motion or what the cover loads beyond two optional callbacks of the controller.

## The hint (19 Dec 2026)

Jan, before `v2.0.1`: after a moment of inactivity the pill may, once in a while, move by itself, to
suggest that something hides under it, with the sound. After a while it says "pssst…", after another
"hold me!" is added to it; the words come onto the pill by the cover's rise, in place of the words
about the CV; a few seconds later those come back, and so on, round and round.

Built twice the same day. The first build (#397, issue #394) played the strain's first 300 ms as the
twitch and kept the pill's box as it was. Jan saw it and sent it back: the pill should stretch a
little like rubber, one way and the other, which is a new animation and not the strain's beginning;
and a change in the length of the words should stretch or shrink the pill too, in a jelly, rubber
way; no settings for that motion in the lab's panel for now. The second build (#401, issue #399) is
what this section records, with two changes he asked for the same day after seeing it on the
preview: the waits 40% shorter (#404), and no waiting for the visitor to be idle (below).

**Decision.**

- **A round is a pure function of the time since its count began** (`hint.ts`; `hinter.ts` keeps the
  clock): the wait, the twitches, "pssst…", "hold me!", back.
- **The pill is rubber** (`rubber.ts`). A twitch is a kick to a damped spring: the pill goes wider,
  back through narrower, and settles (on the cover's 146.5 px pill about +12.5, -6.8, +3.2 px, in
  under a second). A change of the words is a step of the same kind: the pill shrinks to "pssst…"
  (89.7 px), grows to "pssst… hold me!" (167.3 px) and returns to its own width, each time past the
  mark by about a fifth and back. The widths are measured from the words and the pill's own room at
  its ends. The height answers only while the width is on its way: the pill has its own height at
  every settled width. Linear springs in closed form, so the shape needs no moment before it.
- **Drawn, not laid out.** The pill's box and the root's box do not move or resize: the gum draws a
  real pill of the width and height of the moment, with round ends, and the real pill takes over at
  rest, the same pixels as before the round. "pssst…" moves aside for "hold me!" as far as the pill
  has grown, so the words stand centred in the pill as it is drawn.
- **Beside the state, not in it.** The root says `data-hint` (`twitch`, `pssst`, `hold`, `back`)
  while a round shows something; `data-state` stays `whole`. A press at any moment of the hint is a
  press at rest: the hint stops at once, the pill's own shape and words are back with no animation,
  and only then is anything measured.
- **It does not wait for the visitor** (Jan, 19 Dec 2026, replacing "after a moment of inactivity"
  above: the hint matters, so everyone gets it, whatever they are doing). The count to the first
  twitch starts when the page is rendered, and again when the pair has merged back into the pill. A
  move of the mouse, a key, a scroll or a touch elsewhere changes neither the count nor a round that
  is running; only a press on the pill ends one. Rejected with it: the first build's rule, where any
  input started the wait again and cut a round short, because a visitor who reads with the mouse in
  hand never saw the hint.
- **The link keeps its name** (ADR 0018). The hint's words stand over the pill's in a box of their
  own, beside the link and hidden from readers; the link's text stays "Read the CV".
- **Not at all** with motion off, with no JavaScript, while the pair is open or moving, while the
  game runs, while the document is hidden.
- **The words are Jan's**: "pssst…" and "hold me!" (`i18n/cover.ts`).

**Set by the lead, for Jan to tune or correct.**

- The times, each a setting of the lab's third motion, `Hint`: the first twitch 3.6 s after the page
  is rendered, two twitches 1.8 s apart, "pssst…" 1.2 s after the last, "hold me!" 1.2 s later, the
  words stay 4 s, the next round 3.6 s after they are back. The waits were 6, 3, 2, 2 and 6 s until
  Jan asked for them 40% shorter (#404); how long the words stay was left, as the time to read them.
- The spring's numbers, named constants in `rubber.ts` and not settings, as Jan asked: a twitch of
  about a tenth of the width with a damping of 0.2 (each swing about half the one before); the steps
  with a damping of 0.42; 280 ms a swing; the height answering by a third.
- **Where the strain cannot happen the pill does not say "hold me!"**: with the strain off or its
  reach at 0 the round is the twitches and "pssst…". Until 19 Dec 2026 that was also every device
  with no fine pointer that hovers; since a finger strains the pill too ("A finger strains it too",
  above), a phone's round ends with "hold me!" like any other.
- **The creak of the twitch sounds only through an audio context that already runs**: a browser
  gives one only inside a gesture, so before the visitor's first press the twitch is silent. At 0.6
  of the strain's volume.

**Options rejected.**

- _The strain's beginning as the twitch_ (the first build). It is the motion of tearing; Jan wanted
  the material. At 450 ms it also showed the first strands.
- _A `scale` on the real pill._ Its round ends become ellipses once the width changes by more than a
  little.
- _One damping for the twitch and the steps._ At 0.42 a twitch's second swing was 3 px: it went one
  way only.
- _The height answering the width's distance from the pill's own width._ A pill with shorter words
  then stood taller for as long as it said them.
- _A new value of `data-state` for the hint._ Every handler and spec reads `whole` as the pill at
  rest; the hint would have had to be let through each of them.
- _The hint's words inside the link, hidden with `aria-hidden`._ The link's text became "Read the
  CVpssst…hold me!" for anything that reads text content.
- _Making an audio context for the twitch._ Not allowed without a gesture; and a page that sounds by
  itself is not this one.

**Cost.** The cover's script grows by 2.7 KB gzip in the two builds, to about 14.5 KB gzip.

**Open.**

1. Everything Jan has not seen in motion: the second build was reviewed on stills and numbers.
2. The hint runs under a pointer that is on the pill, moving or not: only a press ends it.
3. What a phone should say after "pssst…", where holding does nothing. Closed on 19 Dec: a finger
   strains too ("The release", above), so a phone says "hold me!" as well.
4. Settings for the spring in the lab, when Jan wants them.

## Open

1. **The merge** (answer 5, as amended): built (#322): `mergeRate` 3.6, the ploop turned round whose
   tear meets the join, the merge after `mergeAfter` (3.5 s; 12 s since 22 Dec 2026) without input,
   not while a button of the pair has keyboard focus (_default_), nor, since 22 Dec, under a resting
   mouse or on a hidden page. Jan tunes the sound and the delay (#324).
2. **The vertical split** (answer 7): built (#323), to be tuned by Jan on a phone. Open with it:
   whether the pill tears both ways or hangs from the top and only the lower half drops (now a
   setting, `columnHang`, with `columnBalance`, to choose in the lab); whether the column starts at
   760 px; equal widths or each pill its own (#324).
3. **A package of effects** or the site's scripts (answer 1): a record of its own.
4. **The game** the left button opens: in, and `splitsPill` is gone ("The release", above). Closed.
5. **After the premiere** (11 January 2027) the cover gives way to the story: where the pill lives
   then is Jan's call.
6. **The pill as a link for screen readers** (ADR 0018, #334): Enter follows the link; a tap and
   Space split.

## Amended, 22 Dec 2026: with reduced motion, two buttons and the game

Decided by Jan (#520). Until now a visitor with reduced motion who chose the game was sent to
`/play/`, whose words still said there was no game. That was written before the game existed.

- **Two buttons from the start**, in the pill's place: "Read the CV", filled, and "Let's have some
  fun!", quiet. The pill, its strain and its hint are not there: without the motion they say
  nothing.
- **The game starts for whoever asks for it.** A game needs motion, and pressing its button is
  asking for it; leaving it out would shut people out. Its shakes start off with reduced motion, and
  the game's menu turns them on. A choice the player made before wins.
- **`/play/` offers the game** (`?play` on the cover) instead of saying there is none. It is where
  the buttons lead with a failed load, a modified click or no JavaScript.
- Without JavaScript only the CV is offered: the game needs the script.

CSS chooses between the pill and the two buttons, by the same two conditions that zero the motion
tokens, so the right one is painted first and a change of the setting moves nothing.

**Rejected:** a calmer game of its own (two games to keep, and a visitor told they got the lesser
one); keeping the pill and only opening the game from it (it hides both ways on behind a press whose
point is the motion).
