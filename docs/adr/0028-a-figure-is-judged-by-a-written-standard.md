# 0028. A figure is judged by a written standard: good, look at this, or nothing

Status: accepted, 22 Dec 2026. Decided by Jan on a local render of production's rows (#415, #535):
he asked for the counts in sections he can move between, for a colour code in which what is good
leans green and what is not leans red, and for marks of rises and falls; he saw the sample and said
to go on. The thresholds below are the lead session's starting values, his to change in use.

## Context

"Every count", the room's second view (ADR 0027), was ten sections in one scroll, every number in
the same ink. Jan reads shapes and colours before words (ADR 0020). He wanted to see at a glance
which numbers need him, and he named the condition himself: it needs a standard.

## Decision

1. **Four tabs, one on screen:** Path, Cover, Game, Audience and health. The tab is in the address
   beside the period and the device.
2. **The standard is one file** (`apps/site/src/worker/usage-standard.ts`). A judged measure has a
   direction (more is better, or less is better) and two thresholds on its share of its base. A
   value is good, bad, or between. Under eight visits in the base it is not judged at all.
3. **Starting values.** A step of the path, as the share of the step before that went on: good from
   80%, bad under 50%. A friction (the pair closed by itself, a second press, a press on nothing, a
   game never launched or never moved, left during play, slow to come up, drawn without the stones):
   good up to 10%, bad from 30%. Games ending under 30 frames a second: good up to 5%, bad from 20%.
   Script errors: good at none, bad from the first.
4. **What has no better or worse is not judged:** countries, devices, which control, fun or CV.
5. **Two colours and no colour.** Green for good, red for "look at this", nothing between: a colour
   then points only at what was decided to matter. Green is quiet (a tick), red is loud (a mark and
   the bar), because the page is read for what needs attention.
6. **Never colour alone.** Good carries a tick and bad carries "!", each with a word for a screen
   reader.
7. **Change is an arrow and a number of points** against the period before, shown only when the move
   is at least the findings' margin and there is something to compare with. Its colour follows the
   measure's direction, not the arrow's: a fall in friction is green. The first screen's words
   "better" and "worse" take the same two colours.
8. **The standard is on the page.** Each tab ends with "How this is judged", the table of the
   measures it uses, drawn from the file.

## Options rejected

- **An accordion.** Several sections open at once is the long page again; a tab has an address.
- **A scale of colours,** or a yellow between green and red. Every row would carry a colour, and the
  eye would have nowhere to go first; the panel's yellow already means a flag (ADR 0020).
- **Green bars for good rows.** Tried: the Path tab became a wall of green.
- **Judging the change only.** With no period before, nothing would be marked for the first week.
- **The accent for "bad".** The accent is orange and is not a warning; danger has its own red.

## Consequences

- The thresholds are opinions written down. They will be wrong somewhere ("saved" is judged as a
  step, and saving a time may simply be optional); changing one is a line in one file with a test.
- The red is the panel's danger red in its quiet volume and the green is new; both live in one named
  block in the room, a debt to the design system (#351).
- A measure added to the room is either given a line in the standard or left without colour on
  purpose.
- The model of #517 can quote the same judgement the page draws, since it is data and not styling.
