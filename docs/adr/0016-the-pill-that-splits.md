# 0016. The pill that splits: a motion worked out ahead of time, with no animation library

Status: proposed, 16 Dec 2026. Jan asked for the interaction, saw it run in the lab and said it is
going into the site; the same evening he answered the open questions (below, "Jan's answers"). The
points marked _default_ were settled by the lead session while building the lab and are open to his
review; he will accept or correct this record. Code and how to run it:
`apps/site/src/lab/split-pill/README.md`. Bringing it in: #305.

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
in, so it follows the settings. At Jan's settings: snap 542 ms, pressable 842 ms, still 2550 ms.

**The settings are Jan's** (Jan): the set he tuned in the lab's panel is `DEFAULTS`
(`scripts/split-pill/params.ts`). A new set from the panel replaces it as it is.

**The pair, in Jan's words**: the filled button, "Boring, gimme some fun!", opens a micro game; the
quiet one, "noo, I really want to see your CV!", goes to the CV.

**Behind a flag until the game exists** (Jan). `splitsPill(stage)` (ADR 0013): production's cover
keeps the one link to the CV and loads none of the pill's code; previews and local builds have the
split, the left button going to a stand-in, `/play/`.

**The column** (#315; Jan's answer 7, the rest _default_). Where the pair stands one above the
other, the pill splits along the vertical axis, by the same model with its axis turned: the bodies
stay horizontal capsules and the neck is a sheet between their long flat edges. The column is made
by CSS below 760 px (the site's narrow layout), not by wrapping, with both pills as wide as the
wider. The one pill stays centred in the box, so it tears both ways, up and down. It has its own
pull, `columnPull`, shorter than the row's. Below that width the pair is always a column, even where
a row would fit.

Where the column tears from is a setting, so Jan can choose it by eye (17 Dec, his request; the
default is still the middle until he answers #324). `columnHang` 1 hangs the pill from the top: it
rests where the upper pill does (`is-hanging`, strm-ui), tears across its middle, the upper half
stays and the lower one drops away. `columnBalance` shifts the upper half's own pull, as a share of
the pull, in either mode: below 0 the lower half drags it down before the snap and goes as much
further itself, so the neck stretches as far; above 0 the upper half tears away upward on energy of
its own, and the snap comes sooner. Jan asked for one slider for both directions, "the balance of
the masses"; it is not strictly a mass, since the stretch is kept on the drag side and added to on
the other, which is what each of his two pictures describes. A row ignores both.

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

- Where the pill splits the cover gains a script of 7.6 KB gzip (17.5 KB raw); production, where it
  does not, loads none of it. Its cost on a mid-range phone is not measured yet.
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

## Open

1. **The merge** (answer 5, as amended): built (#322): `mergeRate` 3.6, the ploop turned round whose
   tear meets the join, the merge after `mergeAfter` (3.5 s) without input, not while a button of
   the pair has keyboard focus (_default_). Jan tunes the sound and the delay (#324).
2. **The vertical split** (answer 7): built (#323), to be tuned by Jan on a phone. Open with it:
   whether the pill tears both ways or hangs from the top and only the lower half drops (now a
   setting, `columnHang`, with `columnBalance`, to choose in the lab); whether the column starts at
   760 px; equal widths or each pill its own (#324).
3. **A package of effects** or the site's scripts (answer 1): a record of its own.
4. **The game** the left button opens; when it is in, `splitsPill` goes and production gets the
   split.
5. **After the premiere** (11 January 2027) the cover gives way to the story: where the pill lives
   then is Jan's call.
6. **The pill as a link for screen readers** (ADR 0018, #334): Enter follows the link; a tap and
   Space split.
