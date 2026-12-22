---
name: motion-lab
description:
  How to build an interactive motion experiment on strm.dev - a lab page on the real tokens with a
  control panel, tooltips, a scrubber and settings as JSON - and how to bring its result into the
  site. Use when Jan wants to try an animated or physical interaction (a control that stretches,
  morphs, tears, bounces), asks for a panel to tune something, or says "lab".
---

# Motion lab

A lab answers "how should this move?" with something Jan can tune himself. The first one is the pill
that splits (`apps/site/src/lab/split-pill/`, ADR 0016): read its `README.md` before starting
another, and copy its structure.

Jan's words for it (16 Dec 2026): it is a lab, but it is built in line with the site and the design
system from the start, as good code that is easy to bring in, or to park.

## Before building

- **Ask little.** Jan invites questions; the answer is one that changes the build, at most, and a
  short list of what you are assuming. Ask the rest beside the working lab.
- **Propose variants; build only what Jan picks** (Jan, 17 Dec 2026). He is open to options, also
  ones he had not thought of, if they could add something, and likes to read about them in the talk
  before building. He then says clearly which to go for and which not. So: name the variants you see
  (what each looks like, what it costs, which you would pick), then wait for his choice. Do not
  build every variant you come up with. Where the choice is between two motions he wants to see, the
  one he picks becomes a setting in the lab, so he can compare them there. Built on a default and
  only described in an issue, the other way is a question he has to ask (the column's direction, 17
  Dec).
- **Brief in four lines:** where it lives, what drives the motion, what happens without JavaScript
  and with reduced motion, what you are not doing.
- **Check for a running dev server** before starting one (`astro dev` refuses a second one and
  prints the address of the first). Use Jan's; do not stop it.

## Where it lives

Labs are on `rebuild`, behind `showsLab(stage)` (ADR 0017): previews and local builds have them,
production does not, and `/lab` is never indexed.

- A branch per experiment, cut from `rebuild`, merged by small pull requests like any work. A
  throw-away experiment may stay on a `lab/<name>` branch; once it is kept, it moves to `rebuild`.
- The bench at `apps/site/src/pages/lab/<name>.astro`, on `Base.astro`, so tokens, fonts and themes
  are the real ones; a row for it on `/lab/` (`pages/lab/index.astro`).
- The panel in `apps/site/src/lab/<name>/`. What ships (the motion, the controller, the settings) in
  `apps/site/src/scripts/<name>/` from the start, so the bench and the site run the same code.
- A new look (a variant, a colour) goes into `packages/strm-ui` as a draft, by the `strm-ui` skill,
  and is said to be a draft.
- A `README.md` in the lab's folder from the first day: what it is, how to run it, the files, the
  model, what is checked and what is not, what is open for Jan, how it comes into the site.

## The shape of the code

Keep what ships apart from the bench:

| Module         | Holds                                                                                                        | Pure |
| -------------- | ------------------------------------------------------------------------------------------------------------ | ---- |
| `params.ts`    | one flat record of numbers and its defaults                                                                  | yes  |
| `knobs.ts`     | each setting's slider, stage, explanation and when it applies; the stages on the clock; read by the lab only | yes  |
| `sim.ts`       | the motion: geometry and settings in, a list of frames out                                                   | yes  |
| `shape.ts`     | a frame as path data, or whatever the page draws                                                             | yes  |
| the controller | measures the DOM, plays frames, hands over, keyboard and focus                                               | no   |
| `lab.ts`       | the panel. Never imported by the controller                                                                  | no   |
| `<name>.css`   | written as a strm-ui component: `ui-` classes, tier 2 and 3 tokens                                           |      |

Rules that paid for themselves:

- **Work the motion out ahead of time.** A deterministic `simulate()` that returns frames makes the
  motion scrubbable, testable, reversible, and independent of the frame rate, and tells you when its
  events happen before they do (sound).
- **Every frame field is a number.** Then two frames blend, and a slow-motion replay is smooth. Do
  not blend across a change of shape; show the earlier frame.
- **The last frame is the rest state exactly**, and at rest the real element takes over. Measure the
  hand-over: hold the last frame, screenshot, let it land, screenshot, compare.
- **Measure the ends from the DOM**, relative to the component's own box. Never hard-code a width
  that the copy, the font or a token decides. Measure again on resize and on `document.fonts.ready`.
- **Pieces of one shape must bend alike.** Deform by a function of position, not along each
  outline's own normal, or overlapping pieces drift apart. Overlap pieces that are filled as a union
  by about a pixel, or their shared edge shows as a hairline.
- **A hover offset is part of the start.** If the control moves on hover, move the whole component,
  so the motion starts where the control was pressed.
- **HTML first.** The server renders the finished, working control. The script only takes over.
  Motion off means the end state at once, through `prefs.motionAllowed()`.
- **Sound is synthesised**, follows `prefs.sound()`, and its context is created inside the gesture.

## The panel

Jan tunes by eye and hands back JSON. The panel exists to make that fast:

- **Sliders from a schema.** One `GROUPS` list in `knobs.ts`, in the order the motion happens;
  `lab.ts` builds the rows from it. Adding a setting is one entry.
- **Stages, not phases** (Jan's standard, 17 Dec 2026). The motion is cut into stages named so they
  read as moments of it: spans of time (the wind-up, the pull, after the snap) and moments (each
  strand letting go, the snap, the pair pressable, the pair at rest). A motion that is not on the
  clock (the merge, played backwards later) is a stage of its own. Every setting belongs to the one
  stage where a change shows; a sound belongs to the moment it sounds at.
  `stagesOf(timeline, params)` places them on the clock, in a pure function with a test.
- **A tooltip on every setting**: labelled **When**, the stage to watch; then in plain words what
  higher, lower and the end values do. A test keeps it true that every setting has a slider, a stage
  and an explanation, and starts inside its slider.
- **The stages on the scrubber.** Over the scrubber, aligned to its thumb: spans as accent segments
  with gaps between them, moments as ticks, the off-clock stage as a segment apart. Hover or focus
  thickens one and labels it with its name and time. A tap on one filters the panel to that stage's
  settings; a tap again, or Show all, clears it. A long panel is found by the motion, not by
  scrolling.
- **Only the settings that apply.** A setting that does nothing in the present context says so
  (`shows`: the other settings, the layout) and the panel hides it: a row hides the column's
  settings, no squeeze hides the wind-up's time, one strand hides the order they let go in. Hidden
  settings keep their values in the JSON. A test names the rules. A setting that is only on or off
  carries `options` (the names of 0 and 1) and the panel shows it as a toggle, not a slider; a
  two-state choice that must show its state is a toggle, never a button that flips.
- **Transport:** play / reverse, replay, speed down to 0.1×, a scrubber over the whole motion in
  milliseconds (class `lab__scrub`), one frame back and on, hold at the event that matters, loop,
  replay on change. A readout with the moment, the length and `snap <ms>` (class `lab__readout`).
  Moving a slider while a moment is held redraws that moment.
- **JSON out and in.** The whole set, copied with one button; pasting a set loads it. The address
  takes settings too, `?set=key:value,key:value`, laid over the stored set: the film tool needs it
  to film a setting, and Jan can be sent one as a link. `withDefaults()` takes the keys it knows,
  clamps them, and ignores the rest, so an old set still loads after a setting is added. Keep the
  set in `localStorage`.
- **The words, the theme, sound and motion** are switches on the bench, not settings in the JSON.
- **The bench shows the object alone**, no second render of its end state beside it: the scrubber
  shows any state, and on a phone the extra copy is in the way (Jan, 17 Dec 2026).
- The panel is in English, like the repository. Mono for names and numbers, sans for the
  explanations.

## Looking at it

You cannot watch the motion; Jan can. So:

- **Film it.** `node tests/lab-film.mjs <url> [--times …] [--zoom] [--scheme light]` holds a list of
  moments and lays the stills out as one sheet. To compare settings, film the same moments once per
  setting with `?set=` in the url, and read the sheets side by side. Read the sheet after every
  change of the model. Take a close-up where shapes change. A shape that is wrong for 20 ms is
  invisible in playback and obvious in a still, and Jan will find it with the scrubber.
- **When a still looks wrong, draw the parts.** Dump the frame's numbers and render each contour in
  its own colour before changing the model. Twice in the first lab the "bug" was a strand that had
  already let go.
- **Say what you did not check.** You have not heard the sound. You reviewed stills, not playback.
  Extreme settings are only proven not to break.
- Walk the states too: keyboard, Escape in mid-flight, focus after landing, reduced motion, no
  JavaScript, 390 wide, light and dark.

## Traps

- **Scoped styles stop at a component.** A class handed to an Astro component is not styled by the
  parent's scoped CSS. When a page needs to place or animate a lab's component, wrap it in an
  element of the page's own (the cover's `.cover__cv` around `SplitPill`).
- **Look at the start state too.** Stills of the motion and of the end hid a lost margin that the
  page at rest, before the press, showed at once. Render the page before, during and after.
- **A script that only some builds need** belongs to a component that renders it: Astro then loads
  nothing where the component is not rendered. A dynamic `import()` behind a flag still ships Vite's
  preload helper everywhere.
- **"Pressable" is a moment of the motion, not a number.** Work it out in `simulate()` (the pill's
  `ready`: every edge within `readyPx` of rest, to the end) and open the controls there; never wait
  for the whole motion, and never type a delay.

- **The font test.** `packages/strm-ui` checks that every character the pages use is in the subset
  font, and it reads lab files too. Keep panel text and tooltips to plain characters.
- **`astro check` is strict.** A narrowing of a `querySelector` result does not reach function
  declarations below it: find the elements in one function and pass them, non-null, to another.
- **Prettier rewrites files** you edited; a tool that needs the file as last read will refuse.
- **A blank page cannot load local images.** A contact sheet is an HTML file on disk.
- **Do not publish the lab as an online artifact.** Jan's tools and labs are local.

## Bringing a lab into the site

When Jan says it is going in:

1. An ADR: what was decided, the options rejected, what is still open. Proposed until Jan accepts.
2. His JSON replaces the defaults. A lab with more than one layout keeps a record per layout and
   copies them together (`{ "row": {...}, "column": {...} }`); each record replaces the defaults of
   its own layout, and a single pasted record goes to the layout in effect (the split pill, #335).
3. Small pull requests into `rebuild`, each with a render: the strm-ui pieces first (shown at `/ui/`
   (its page in the catalogue)), then the modules, then the page that uses them, then Playwright
   specs and the performance budget.
4. `docs/NOW.md` names the branch, where it stopped and the first step, as for any unfinished work.

To park one instead: the README says so, the branch stays, `docs/NOW.md` drops it.
