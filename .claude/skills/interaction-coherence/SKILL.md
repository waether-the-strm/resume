---
name: interaction-coherence
description:
  How interactive UI on strm.dev must hang together - panels, bars, modals, forms, tools laid over
  the page, and any view that shows many things of one kind (summaries, cards, lists, tables). A
  checklist for designing and reviewing them, from Jan's reviews of 11 and 18 Dec 2026. Use before
  building or reviewing any UI that is not the page's content: overlays, floating controls, forms,
  dashboards, tools for testers or for Jan.
---

# Interaction coherence

Anything Jan puts on his site is read as a sample of his UX work. A tool for testers is not an
exception: **a feedback tool is a showcase of UX, not a bag of content.** The first testing layer
(PR #170) worked but failed this bar; Jan's notes on it are the source of the rules below.

## One world, one object

- A modal, a bar and a panel that belong together are **one object in different states**, and the
  reader must see that. Moving between states is a visible transformation (the modal becomes the
  bar; the panel folds into the bar), not one thing vanishing and another appearing.
- Never describe UI the reader has not seen yet ("this bar can be folded…"). Show it, then name it.
- Copy that points at a place must be true: if it says "in the corner", it is in the corner, on
  every viewport. Check every sentence that names a place, a control or an action against the
  render.

## Every change of state moves

Anything that opens, closes, expands, folds, appears or turns into something else gets a transition
that shows where it came from and where it goes (rules and patterns: the Motion section of
`.claude/skills/strm-ui/SKILL.md`). A state change that jumps is a defect, not a style. Subtle,
smooth, and off under reduced motion through the tokens.

## Information, typography, moments

Readability is part of the product (Jan, 11 Dec 2026). A modal is not a wall of text:

- **Light section labels** title each part (small, quiet, a hairline after them); they label, they
  do not dominate. One idea per section.
- **Use structure deliberately:** numbering for steps, bullets for parallel items, **tiles side by
  side for alternatives** (e.g. two ways to test). Do not add structure where a sentence is enough.
- **Spread information over the moments it is needed.** The first screen says only what prepares the
  reader; the rest comes when it applies (a toast at the moment something unlocks, an "about" view
  under `?` for reference). Never explain in advance what the reader will see later.
- **The same thing looks the same everywhere** (one lock icon in the welcome and in the toast; its
  state matches the moment: closed before, open after).
- **Delight is earned and short:** a playful moment (confetti, an opening lock) runs once, one thing
  at a time, in one colour, slow enough to read, and not at all under reduced motion.

## One code for one kind of information

Jan reads shapes and colours before words (18 Dec 2026, the feedback panel, #338). A view that says
the same thing in three ways, or everything in sentences, is noise to him even when every fact is
right.

- **One kind of information, one code.** A code is a shape, a colour and a place. Once a score is a
  graded bar, a marker a small badge and a state a tone, they are that in the summary, the card, the
  list, the detail and the key. Before adding an element, list the kinds of information it shows and
  reuse their codes. A new code is made only for a new kind, and then applied everywhere that kind
  appears. Plain facts count too: a date, a device and a name each have one form on the view, with
  the longer form in a tooltip.
- **One colour, one meaning.** Count the meanings in a view and give each its colour: the one thing
  that leads, a warning, "this person", success. If two meanings share a colour, or one meaning has
  two, the reader has to read the words again. New colours are tokens (the `strm-ui` skill).
- **A shape before a sentence.** A summary is a figure with a small chart or a few badges, not a
  line of prose. A sentence is for what a shape cannot say, and it is short.
- **Say it once.** Labels, scale ends and rules that repeat in every card move to one place shared
  by all of them (a rail of labels beside the row, a heading above the column). What explains the
  code is a key opened on demand next to what it explains, not a standing block of text.
- **Things of one kind share one grid.** The same fact sits at the same place in every card or row,
  so comparing is one glance along a line. Marks that start a line get one width, so the words after
  them line up.
- **The form follows the function, the code stays.** The same content may be a bubble in a small
  summary card and a full block in its own view. Shrink or grow the form to the job of the place; do
  not change the code.
- **Folded is one line.** A folded item shows what identifies it and what makes it differ from its
  neighbours. Secondary facts come in on hover or focus with a transition and **without changing the
  item's size**, so the list does not jump under the pointer. On touch they are in the open state. A
  long name gets a short form (a badge of two or three letters) wherever space is tight; the full
  name is in its tooltip, in the key and where there is room.
- **Show few, keep all.** When items compete, a few are open and the rest fold to a narrow strip
  that keeps the name and the one figure that matters. The rule that picks them is stated, and one
  control opens everything.
- **Design for many.** Draw the view with a handful of items and with dozens. The important ones
  come first, a few show, the rest sit behind a count in a box that scrolls inside its container.
- **A filter shows the set it cut from.** What does not match dims far down and comes back a little
  on hover; it does not vanish. A switch beside the filter takes the dimmed items out, so the
  matching ones close ranks.
- **Entering many of a thing is a table.** One row to start; Enter gives the next row, Cmd or Ctrl
  with Enter commits all, an empty row is removed from the keyboard. The surface stays open while
  the person works, reports the result, then closes; what failed stays with its reason. The new
  items appear in the list, marked.
- **Sweep the whole view.** When a module gets a new code, look for the same information in the old
  form everywhere else on the view, and on the site. The work is not done while two languages are on
  one screen.

## Positions

A surface the reader moved (a draggable button, a panel) opens where they left it next time,
remembered in the browser and clamped to the viewport. On a phone a small control may be dragged by
its grip; a modal or a sheet may not.

## Close is not close

- Closing a working surface folds it to its smaller state (panel → bar). Only the smallest state can
  be hidden, and hiding says how to bring it back.
- Escape does what the folding control does. Focus lands on the thing that remains.

## Controls

- Window-like surfaces get a quiet title bar that is also the drag handle, with icon buttons in a
  consistent order (minimise, then hide). Icons, not words ("Zamknij"), each with an accessible name
  and a tooltip.
- A drag affordance looks like one (a grip, the cursor changes over the handle), never an arrow
  glyph like `←→`. Draggable things can also be moved from the keyboard.
- Secondary switches (language of the form, settings) are subtle: a small segmented control, not two
  loose words at the same weight as the title.
- One control per meaning. If the page and the tool both have a language, say which is which, or
  show only one.
- **Danger has its own colour and two volumes** (Jan, 18 Dec 2026). It is never the accent: a
  destructive button in the accent's colour reads as the primary action. **Loud**, a saturated red
  fill, is the click that destroys: the confirming button of a dialog. It is loud at rest, there is
  one on a surface at most, and focus opens on the safe button. **Quiet** is a button that only
  opens that confirmation, or a destructive action in a list: calm at rest, the danger tone on hover
  or focus with a `--motion-micro` fade, and at once on touch, where there is no hover. A failed
  action is reported in the danger colour as well. The loud fill stays saturated in the dark theme;
  it does not flip to a pale tint. The tokens are not in strm-ui yet (#351).
- Every hover and every dimming fades at `--motion-micro`. Nothing switches colour or opacity in one
  frame.

## Forms

- Each question is one unit: label, the control and its scale ends sit together, aligned to the
  control's width, not to the panel's edges.
- One heading level per question. Do not stack a mono label over a sans question over a hint; pick
  one, put the rest in a quieter line.
- Mono type is for meta and numbers, not for labels the reader has to read.
- Do not ask what the session already knows (the tester's name, which variants they saw). Prefill
  it, and show a question only when it applies (a "which version" question only if more than one
  version was seen).
- Internal state words ("Tekst · Domyślna") never reach the reader as-is. If a state matters to the
  reader, say it in a sentence; otherwise leave it out.
- Required fields are the exception. Make clear what is optional; the send button is reachable
  without scrolling past everything.
- Inclusive Polish without slashes ("Oglądałem/am"): rephrase neutrally.

## Space and balance

- Spacing follows the `--space-*` roles with a visible rhythm: more space between questions than
  inside one. Check it at 390 and 1280, in both themes, with real copy in both languages.
- Overlays never cover the site's own navigation (blob, rail) and never cover the content being
  rated more than they must: on a wide screen a side sheet beats a centred column.
- **Exception: a modal sheet on a phone** may span the full width and cover the rail (Jan, 11 Dec
  2026). While it is open the rail does not matter, the page behind is inert, and the sheet can
  always be folded. The blob stays visible or the sheet sits above it.
- Phones: nothing drags (a modal or sheet stays where it is), and tooltips are not the only place a
  meaning lives: on touch there is no hover, so labels are visible or the icon is unambiguous.

## Review checklist (run it on a render, not on the code)

1. Walk every state in order: first visit → modal → bar → panel → sent → hidden → restored.
   Screenshot each at 390 and 1280. Does each transition show it is the same object?
2. Read every sentence of the copy against the screen. Is each claim about place and behaviour true?
3. For each control: is its meaning clear without a word of explanation? Is there a second control
   doing the same thing?
4. For each question: do label, control and scale read as one unit? Would a tester know what to do?
5. Close, Escape, drag, keyboard move, focus after each: all consistent?
6. Does anything overlap the blob, the rail or the content being rated?
7. Does every change of state have a transition that explains it? Is it subtle, smooth (no dropped
   frames), and gone under reduced motion?

8. For each kind of information on the view: is it drawn one way everywhere, and does each colour
   carry one meaning? Is anything said in a sentence that a figure, a bar or a badge would show?
9. Is anything said twice on one screen: in a summary and again under it, in the head of an open
   item and again in its body?
10. Are things of one kind on one grid, with the same fact at the same place? Does anything change
    size on hover? Was the view drawn with many items, not only a few?

Put the screenshots of step 1 in the pull request. Jan reviews the states, not the diff.
