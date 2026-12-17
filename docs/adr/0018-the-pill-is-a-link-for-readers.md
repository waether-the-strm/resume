# 0018. The pill is a link for screen readers

Status: accepted by Jan, 17 Dec 2026, in the review of #329. Issue: #334. Follows ADR 0016.

## Context

The cover's pill, "Read the CV", splits into two controls (ADR 0016). The left one will open a micro
game, which will not be accessible without sight. A screen reader gains nothing from the split. On a
phone, VoiceOver and TalkBack activate a control with a synthesized tap, so a reader who got the
pair would then lose it when `mergeAfter` ran (1.5 s on a column) with nothing holding it. A reader
cannot be detected, so the split has to sit behind inputs that readers do not use.

Until this record the script turned the link into a button with `aria-expanded`. Enter and a click
both split.

The rendered HTML is the product (ADR 0009). No JavaScript and `prefers-reduced-motion` keep the
page they have.

## Decision

**For assistive technology the pill stays what the server renders: one link, "Read the CV", to the
CV.** The enhancement does not turn it into a button and does not set `aria-expanded`. The link's
role and name stay.

**Enter follows the link.** That is a reader's activation, and a keyboard user's.

**A pointer press (tap, mouse) and Space split the pill.** A modified click still opens the link.

**A click with no preceding pointer event follows the link.** Some reader activations arrive as a
click alone.

**The pair and the SVG are hidden from readers while the pill is whole.** Once the pair is open
(from a tap or Space) its two controls are real, focusable and named. Escape and the idle merge
behave as in ADR 0016; after #329 the idle merge counts from rest.

What a VoiceOver double tap in iOS Safari, and a TalkBack double tap in Chrome on Android, put on
the page is recorded in the pull request for #334, from the engine sources, not from memory. A
real-device reader check stays Jan's.

## Options rejected

- **Keep the interaction exposed to readers and only stop the merge while focus is inside the
  pair.** The reader would still land on a pair whose left control opens a game they cannot use, and
  a synthesized tap would still be the way in.
- **Hide it from readers but keep Enter splitting.** A reader user pressing Enter would get a split
  they cannot hear.

## Consequences

- A keyboard user who wants the split presses Space. Enter goes to the CV, as the link always did
  without the script.
- Sighted pointer users still tap or click to split.
- Where a reader's activation synthesizes a pointer event before the click, that activation looks
  like a pointer press. The pull request for #334 says what the engines do. The phone check with
  VoiceOver and TalkBack is Jan's.
