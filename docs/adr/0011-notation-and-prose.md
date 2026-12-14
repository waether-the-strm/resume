# 0011. Notation is the same in every language; prose is written

Status: accepted, 21 Nov 2026. Decided by Jan, in conversation and on a rendered page (#110).
Amended 13 Dec 2026 (#237): the questions first stand as sentences, the guide says `how 0.`, and
every number of the guide ends in a dot. See "Amendment, 13 Dec 2026" at the end. Amended again 14
Dec 2026 (#246, rounds 3 and 4): the answers' copy, no seed, the entrance rhythm, the frozen first
stop.

## Context

The page speaks in two voices. Sentences: the message, the answers, the guide. And signs: `+`, `=`,
the four questions, the names of components and tokens, `tldr`. In Polish the questions had been
translated (`co?`, `po co?`, `dla kogo?`, `jak?`) and Jan did not like how they read. At the same
time the blob and the rail needed a number beside each title, and a number for "the chapter before
the first" kept looking invented: chapter 0, with its mark half-way down its own stops.

## Decision

**Two layers of language.**

- **Notation** is set in the monospace voice, mostly in the accent, and is the same in every
  language: `+`, `=`, `what?`, `why?`, `who?`, `how?`, `how` in the guide's corner, the title of the
  first stop, component and token names, `tldr`, the marks. It lives in one file
  (`content/notation/main.yaml`), never one per locale, and a locale that tries to name a stop that
  notation names fails the build. On the page it is marked `lang="en"`.
- **Prose** is written per language: the answers, the guide's sentences, the message, the card, the
  names of scenes and stops. An answer answers the English question, so in Polish `who?` takes a
  nominative.

The four English words are short and understood by nearly every reader of this page, and keeping
them keeps a small joke: what, why and who are www.

**The first stop is `w+w+w`.** No spaces, no question mark. It is the web, and it is the three terms
the equation is about to add; each of the next three stops opens one of them.

**The mark of a stop says what the stop is in the story**, and it follows from the track; nobody
writes it (`lib/stop-mark.ts`).

| Mark           | Stops                                                         | Reads as                               |
| -------------- | ------------------------------------------------------------- | -------------------------------------- |
| `0`            | the first stop                                                | nothing yet, and where an index starts |
| `+`            | `what?`, `why?`, `who?`                                       | a term of the equation                 |
| `=`            | the equation, and the answer alone                            | the result                             |
| `1.1`, `1.2`   | the words' title card, the words                              | step 1, and the place in it            |
| `2.1` to `2.4` | the structure's title card, the structure, components, tokens | step 2, and the place in it            |
| `3.1` to `3.3` | the look's title card, the tiles, the look                    | step 3                                 |

A scene of one stop would be marked with the bare number (`1`); no scene has one any more, because
each of the three scenes opens with a title card of its own (#207, ADR 0009). That added a stop to
each scene, so the tokens, which were `2.3`, are `2.4`, the words are `1.2` and the look `3.3`.

The numbers are the guide's: `how 1`, `how 2`, `how 3`. The question has no number. This closes the
point ADR 0010 left open.

**The mark is a badge to the left of the title**, in the blob and beside the rail's labels: the sign
in the page's colour on a ground half dissolved into the page (`ui-badge`). It is decoration and
deliberately faint, chosen by Jan from five rendered variants. The rail's ticks and dots carry
nothing. Because it is decoration it is painted, not written: it is not in the accessibility tree
and adds nothing to a button's name. What a stop is called is its title.

**A chapter tick on the rail leads to the scene's title card**, the first stop of the scene (`1.1`,
`2.1`, `3.1`), not to its content stop. A title and its content are one scene, and the card is where
the scene begins. The tick stays the current one through the whole scene, because the rail's current
chapter is the stage, not the stop. The equation has no title card, so its tick stays on the
equation. Decided by Jan on #212 (#229, #231).

## Rejected

**Translating the questions.** They stop being a sign and become the start of a sentence, they are
longer, and the joke is gone. Polish needed a wider column for `dla kogo?`.

**The equation as chapter 0, counted `0.1` to `0.6`.** A number for something that is not a step.
The guide never says `how 0`.

**The equation as chapter 1**, the scenes 2 to 4. The blob would say `3.x` while the guide says
`how 2`.

**`www?`, `w-w-w`, `w + w + w`.** A question mark belongs to the four questions. A hyphen reads as
subtraction beside an equation. With spaces it is a sum to work out and no longer the web.

**"nothing yet", "from emptiness", "zero" as the first title.** The first frame already shows
nothing but a seed; saying so is the sentence the page would rather not write. `0` as the mark
carries it.

**A badge the weight of the title** (a full circle), **an outline**, **the bare sign**. Seen side by
side; the faint ground was the one that reads as a badge and stays behind the title.

## Consequences

- A translator cannot change the questions; the schema has no field for them per locale.
- Screen readers get English pronunciation for the notation on a Polish page, and never hear the
  marks.
- The rail on a Polish page mixes `what?` with `równanie`. Accepted: those three stops show exactly
  that word on the screen. Whether scene and stop names should be English too is left open by Jan.
- The contrast of the mark is far below what text needs, in both themes, on purpose. If a mark ever
  has to carry information the title does not, this decision has to be revisited.

## Amendment, 13 Dec 2026 (#237)

Decided by Jan, on the lab render (`lab/intro`) and in the issue.

**The questions are sentences first.** Scene 0 opens with a title card, `how 0.` "Before I start, I
like to ask myself a few questions:", and the three questions are then written out: "what do I want
to make?", "why do I want to make it?", "who is it for?", each in the accent with its answer under
it. At the equation they fold into the signs `what?` `why?` `who?` (a View Transition: each sentence
shrinks to its sign, the rest of its words collapse), the answers melt out and come back beside the
signs, and `= how?` stands under the line. The page never shows three levels of text at once. Sign
and sentence are one question in two shapes, so the sentences are **notation** like the signs: one
file (`content/notation/main.yaml`), English on every page, marked `lang="en"`. In Polish the
sentences stay English and the folding happens as in English; what is per language is the answers.
The answers of the sentences are prose and sit with the other answers (`content/equation`); a
language without them shows its one answer through both states, which is the case for Polish until
Jan writes them.

**The finished page is still the signs.** The sentences are the opening state of the tour and
nothing else: without JavaScript, under reduced motion and on the card, the page is what it was (the
signs and their answers). The sentences are in the document, hidden, so a language and a screen
reader meet one question in either shape.

**The guide says `how 0.`** This reverses one line of the first decision: "The guide never says
`how 0`" held while scene 0 had no title of its own. Now it has one, through the same engine as the
other three (#207, #212): it arrives centred and alone, then goes to the corner and stays through
the questions and the equation, and `how 1.` replaces it at the words. What is still rejected is
counting the equation's stops as a chapter (`0.1` to `0.6`): the terms stay `+` and the result `=`.
The title card itself is the one stop of scene 0 that is numbered, `0.1`, like the title cards of
the scenes after it (`1.1`, `2.1`, `3.1`); the first stop stays `0`.

**A dot after every number of the guide**: `how 0.`, `how 1.`, `how 2.`, `how 3.` (in the middle and
in the corner). The marks in the blob and on the rail (`1.1`, `2.3`) are not the guide's numbers and
are unchanged.

**The rail's first tick leads to the title card** like the other three: the equation now has one, so
"The equation has no title card, so its tick stays on the equation" no longer holds. The tick is
still labelled `equation` (the scene), and is the current one through the whole scene.

| Mark  | Stops                                |
| ----- | ------------------------------------ |
| `0`   | the first stop                       |
| `0.1` | the questions' title card (`how 0.`) |
| `+`   | `what?`, `why?`, `who?`              |
| `=`   | the equation, and the answer alone   |

## Amendment, 14 Dec 2026 (#246, rounds 3 and 4)

Decided by Jan, on the acceptance of the intro and the equation.

**The answers of the sentences, as they stand.** what: "Maybe a page that assembles itself as you
scroll…" (a typographic ellipsis: it trails off, it is not yet a claim). why: "I want to show what
layout does when it does its job." who: "For whoever has an idea they'd hate to see done halfway."
They replace the drafts quoted above ("Maybe a page that assembles itself as you scroll." with a
full stop; "Founders and teams wondering whether we should build together."). Two alternatives for
`who` stay in `content/equation/en.yaml` as a comment, for later testing. Polish still has no
sentence answers.

**No seed.** The first decision said the first frame "shows nothing but a seed" (the rejected titles
above); the seed (a short pulsing line) is gone from the markup, the styles and the script. Title 0
stands alone on the page, with nothing beside it and the line closed. The line grows from the centre
only once the title has gone to its corner and the questions begin. Its ends are round at rest (half
its thickness).

**The rhythm of the entrance is question, then answer.** Going forward, a question comes in with its
line and the answer waits (600 ms: the question's own 300 ms fade, then 300 ms to read it) before it
melts in. Going back, landing on a state and a frozen moment have no wait: everything leaves
together. Under reduced motion the wait is 0 and the tour does not run. The answers stand in under
their question, indented (`--equation-indent`), each pair set off from the next (`--equation-gap`).

**Stepping back from title 0 lands on the intro**, landed (the question, the sky, the keys), not on
an empty page: the intro is what the engine puts before title 0, and there is nothing else before
it.

**A frozen first stop shows title 0.** `?stage=0&t=0`, the first stop of the track, is empty by
design (nothing is on the page at `start`), and a frozen moment has no intro, which lives in a lazy
module and needs the page to start at the top. So a frozen scene 0 resolves to no earlier than title
0 (`t` 0.01), the first thing there is to see. Tests and screenshots that name that address now get
title 0, not a blank. The resolution is made in the guide's lazy module (the track's schema keeps
`start` the first stop at `t` 0 and title 0 above 0.001, and the home script has no bytes to spare).
